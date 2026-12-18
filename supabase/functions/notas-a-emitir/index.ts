import Stripe from "npm:stripe@22.3.0";
import { createClient } from "npm:@supabase/supabase-js@2";
import {
  montarEmailNotas,
  type NotaDoEmail,
  type PagamentoSemNota,
} from "../_shared/emailNotas.ts";
import {
  diaEmBrasilia,
  documentoDaCliente,
  faturasSemNota,
  mesAnterior,
  precisaAvisar,
  type LinhaDaFila,
} from "../_shared/notaFiscalRegras.ts";

// Aviso de nota pra emitir ou cancelar na Contajá (PAY-66, 17/12/2026).
// Chamada só pelo pg_cron às 9h de Brasília (disparar_notas_a_emitir()).
// verify_jwt desligado: quem chama não tem sessão; o segredo do cron mora no
// Vault e é conferido por RPC. Nome, CPF e endereço são lidos do Stripe na hora
// do envio e não ficam no banco. avisada_em só é gravada se o e-mail saiu, então
// falha do Resend é tentada de novo no dia seguinte.

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY") ?? "";
const DESTINO = "oi@usepolia.com.br";

const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY") ?? "", {
  httpClient: Stripe.createFetchHttpClient(),
});
const supabaseAdmin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

interface Linha extends LinhaDaFila {
  id: string;
  stripe_customer_id: string | null;
  valor_centavos: number;
  numero_nota: string | null;
}

async function autenticado(req: Request): Promise<boolean> {
  const recebido = req.headers.get("x-notas-a-emitir-secret") ?? "";
  if (!recebido) return false;
  const { data, error } = await supabaseAdmin.rpc("conferir_segredo_notas_a_emitir", {
    p_segredo: recebido,
  });
  if (error) {
    console.error("[notas-a-emitir] Falha ao conferir o segredo:", error.message);
    return false;
  }
  return data === true;
}

// Erro do Stripe joga de propósito: a execução falha, nada é marcado como
// avisado e o dia seguinte tenta de novo.
async function dadosParaOEmail(linha: Linha): Promise<NotaDoEmail> {
  const base: NotaDoEmail = {
    nome: null,
    documento: null,
    email: null,
    endereco: null,
    valorCentavos: linha.valor_centavos,
    pagoEm: linha.pago_em ? diaEmBrasilia(Date.parse(linha.pago_em)) : null,
    linkStripe: linha.stripe_customer_id
      ? `https://dashboard.stripe.com/customers/${linha.stripe_customer_id}`
      : null,
    numeroNota: linha.numero_nota,
  };
  if (!linha.stripe_customer_id) return base;
  const cliente = await stripe.customers.retrieve(linha.stripe_customer_id, {
    expand: ["tax_ids"],
  });
  if ("deleted" in cliente && cliente.deleted) return base;
  const c = cliente as Stripe.Customer;
  return {
    ...base,
    nome: c.name ?? null,
    email: c.email ?? null,
    endereco: c.address ?? null,
    documento: documentoDaCliente(c.tax_ids?.data ?? [], c.metadata),
  };
}

// Dia 1: compara as faturas pagas no mês anterior com a fila. Só relata, não
// grava: a fatura pode ter sido reembolsada. A busca começa 40 dias antes
// porque uma cobrança recusada pode ser paga bem depois de criada.
async function pagosForaDaFila(hoje: string): Promise<PagamentoSemNota[]> {
  const mes = mesAnterior(hoje);
  const desde = Math.floor(Date.parse(`${mes}-01T00:00:00-03:00`) / 1000) - 40 * 24 * 60 * 60;
  const faturas = await stripe.invoices
    .list({ status: "paid", created: { gte: desde }, limit: 100 })
    .autoPagingToArray({ limit: 1000 });
  const pagas = faturas.map((f) => ({
    id: f.id as string,
    status: f.status,
    amount_paid: f.amount_paid,
    currency: f.currency,
    pagoEmMs: (f.status_transitions?.paid_at ?? f.created) * 1000,
  }));
  if (pagas.length === 0) return [];
  const { data, error } = await supabaseAdmin
    .from("notas_fiscais")
    .select("stripe_invoice_id")
    .in(
      "stripe_invoice_id",
      pagas.map((f) => f.id),
    );
  if (error) throw new Error(`Falha ao conferir a fila: ${error.message}`);
  const naFila = new Set((data ?? []).map((l) => l.stripe_invoice_id as string));
  return faturasSemNota(pagas, naFila, mes).map((f) => ({
    valorCentavos: f.amount_paid,
    pagoEm: diaEmBrasilia(f.pagoEmMs),
    linkStripe: `https://dashboard.stripe.com/invoices/${f.id}`,
  }));
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("método não permitido", { status: 405 });
  if (!(await autenticado(req))) return new Response("não autorizado", { status: 401 });
  if (!RESEND_API_KEY) return new Response("sem resend", { status: 500 });

  const hoje = diaEmBrasilia(Date.now());
  const { data, error } = await supabaseAdmin
    .from("notas_fiscais")
    .select(
      "id, status, stripe_customer_id, valor_centavos, numero_nota, pago_em, avisar_em, avisada_em",
    )
    .in("status", ["pendente", "a_cancelar"])
    .order("pago_em", { ascending: true });
  if (error) {
    console.error("[notas-a-emitir] Falha ao ler a fila:", error.message);
    return new Response("erro ao ler a fila", { status: 500 });
  }
  const devidas = ((data ?? []) as Linha[]).filter((l) => precisaAvisar(l, hoje));
  const semNota = hoje.endsWith("-01") ? await pagosForaDaFila(hoje) : [];
  if (devidas.length === 0 && semNota.length === 0) return Response.json({ hoje, avisadas: 0 });

  const emitir: NotaDoEmail[] = [];
  const cancelar: NotaDoEmail[] = [];
  for (const linha of devidas) {
    (linha.status === "pendente" ? emitir : cancelar).push(await dadosParaOEmail(linha));
  }

  const email = montarEmailNotas(emitir, cancelar, semNota);
  const resp = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: "Pólia <naoresponda@usepolia.com.br>",
      to: [DESTINO],
      subject: email.assunto,
      text: email.texto,
      html: email.html,
    }),
  });
  if (!resp.ok) {
    console.error(`[notas-a-emitir] E-mail não saiu: Resend HTTP ${resp.status}`);
    return new Response("e-mail não saiu", { status: 502 });
  }

  if (devidas.length > 0) {
    const ids = devidas.map((l) => l.id);
    const { error: erroMarca } = await supabaseAdmin
      .from("notas_fiscais")
      .update({ avisada_em: new Date().toISOString() })
      .in("id", ids);
    if (erroMarca) console.error("[notas-a-emitir] Falha ao marcar o aviso:", erroMarca.message);
  }

  return Response.json({
    hoje,
    emitir: emitir.length,
    cancelar: cancelar.length,
    foraDaFila: semNota.length,
  });
});
