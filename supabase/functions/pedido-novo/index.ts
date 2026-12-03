import { createClient } from "npm:@supabase/supabase-js@2";
import { enviarPush, lerContaDeServico } from "../_shared/fcm.ts";
import { avisoPedidoNovo, lerPedidoNovo, montarEmailPedidoNovo } from "../_shared/pedidoNovo.ts";
import { mascararEmail } from "../_shared/stripeWebhookRegras.ts";

// Aviso na hora do pedido da Vitrine online (ONE-272, 02/12/2026). Chamada só
// pelo banco: o gatilho de catalogo_envios enfileira um net.http_post com o id
// da venda (disparar_pedido_novo, migrações 20261202120000 e 20261202120100).
// verify_jwt desligado: quem chama não tem sessão; o segredo mora no Vault e é
// conferido por RPC.
//
// O e-mail é o canal principal: push exige o app, e o envio sai mesmo sem conta
// de serviço do Firebase. O pedido é marcado em pedido_novo_envios antes de
// enviar, então repetir a chamada não manda em dobro, e envio que falha não
// insiste (como no entregas-amanha). Token recusado pelo Firebase sai da tabela.
//
// Quem recebe e o que vai no aviso é decidido no banco (alvo_pedido_novo): a
// função só aceita o id da venda, nunca e-mail ou texto vindos de fora.

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY") ?? "";
const conta = lerContaDeServico(Deno.env.get("FIREBASE_SERVICE_ACCOUNT_B64") ?? "");

const supabaseAdmin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

type Alvo = { user_id: string; email: string; tokens: string[]; pedido: unknown };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function autenticado(req: Request): Promise<boolean> {
  const recebido = req.headers.get("x-pedido-novo-secret") ?? "";
  if (!recebido) return false;
  const { data, error } = await supabaseAdmin.rpc("conferir_segredo_pedido_novo", {
    p_segredo: recebido,
  });
  if (error) {
    console.error("[pedido-novo] Falha ao conferir o segredo:", error.message);
    return false;
  }
  return data === true;
}

async function enviarEmail(
  para: string,
  conteudo: ReturnType<typeof montarEmailPedidoNovo>,
): Promise<string | null> {
  const resp = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: "Pólia <naoresponda@usepolia.com.br>",
      reply_to: "oi@usepolia.com.br",
      to: [para],
      subject: conteudo.assunto,
      text: conteudo.texto,
      html: conteudo.html,
    }),
  });
  return resp.ok ? null : `Resend HTTP ${resp.status}`;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("método não permitido", { status: 405 });
  if (!(await autenticado(req))) return new Response("não autorizado", { status: 401 });
  if (!RESEND_API_KEY) return new Response("sem resend", { status: 500 });
  if (!conta) console.error("[pedido-novo] Sem conta de serviço: só o e-mail vai sair");

  const corpo = (await req.json().catch(() => ({}))) as { venda_id?: unknown };
  const vendaId =
    typeof corpo.venda_id === "string" && UUID.test(corpo.venda_id) ? corpo.venda_id : null;
  if (!vendaId) return new Response("pedido inválido", { status: 400 });

  const { data, error } = await supabaseAdmin.rpc("alvo_pedido_novo", { p_venda_id: vendaId });
  if (error) {
    console.error("[pedido-novo] Falha ao ler o alvo:", error.message);
    return new Response("erro ao ler o alvo", { status: 500 });
  }
  // Sem linha: aviso desligado, e-mail não confirmado, pedido que não veio da
  // loja ou aviso que já saiu.
  const alvo = ((data ?? []) as Alvo[])[0];
  if (!alvo) return Response.json({ enviado: false, motivo: "sem_alvo" });

  const pedido = lerPedidoNovo(alvo.pedido);
  if (!pedido) {
    console.error("[pedido-novo] Pedido fora do formato:", vendaId);
    return Response.json({ enviado: false, motivo: "formato" });
  }

  // Conflito = outra chamada já pegou esse pedido.
  const { error: erroMarca } = await supabaseAdmin
    .from("pedido_novo_envios")
    .insert({ venda_id: vendaId });
  if (erroMarca) return Response.json({ enviado: false, motivo: "ja_enviado" });

  let email = false;
  let pushes = 0;
  let falhas = 0;
  const erro = await enviarEmail(alvo.email, montarEmailPedidoNovo(pedido)).catch(
    (e: Error) => e.message,
  );
  if (erro) {
    falhas++;
    console.error(`[pedido-novo] E-mail não saiu pra ${mascararEmail(alvo.email)}: ${erro}`);
  } else {
    email = true;
  }

  const invalidos: string[] = [];
  if (conta) {
    const aviso = avisoPedidoNovo(pedido);
    for (const token of alvo.tokens) {
      try {
        const resultado = await enviarPush(conta, token, aviso);
        if (resultado === "ok") pushes++;
        else if (resultado === "token_invalido") invalidos.push(token);
        else falhas++;
      } catch (e) {
        falhas++;
        console.error("[pedido-novo] Falha no push:", (e as Error).message);
      }
    }
  }
  if (invalidos.length > 0) {
    await supabaseAdmin.from("push_aparelhos").delete().in("token", invalidos);
  }

  const resumo = {
    enviado: email || pushes > 0,
    email,
    pushes,
    falhas,
    removidos: invalidos.length,
  };
  console.log("[pedido-novo]", JSON.stringify(resumo));
  return Response.json(resumo);
});
