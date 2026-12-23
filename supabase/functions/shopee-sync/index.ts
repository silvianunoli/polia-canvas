import { createClient } from "npm:@supabase/supabase-js@2";
import {
  CANAL_SHOPEE,
  dataDoPedidoShopee,
  itensDoPedidoShopee,
  observacaoDoPedidoShopee,
  statusVendaShopee,
  taxaPeloRepasseShopee,
  type CredenciaisShopee,
  type PedidoApiShopee,
} from "../_shared/shopee.ts";
import {
  detalhesPedidosShopee,
  pedidosAlteradosShopee,
  renovarTokensShopee,
  repasseDoPedidoShopee,
} from "../_shared/shopeeCliente.ts";
import { tokenComTrava, type RpcBanco } from "../_shared/mercadoLivreAcesso.ts";
import { taxaTiktokPelaRegraDela as taxaPelaRegraDela } from "../_shared/taxaTiktokShop.ts";

// Pedidos da Shopee (Fase 3b, etapa 3b.4, VND-17). Chamada só pelo pg_cron
// (disparar_shopee_sync(), migração 20261224100000) a cada minuto, e só quando há
// trabalho. verify_jwt desligado: o segredo do cron mora no Vault e é conferido por
// RPC. Mesmo desenho do ml-sync:
//
// 1. Varredura: loja sem sincronizar há 15 minutos busca os pedidos alterados
//    desde a última vez e põe na fila (cobre aviso perdido).
// 2. Fila: busca cada pedido e registra a venda (pago) ou cancela (cancelado).
// Estoque Pólia → Shopee e a taxa final do repasse são da etapa 3b.5.

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const cred: CredenciaisShopee = {
  partnerId: (Deno.env.get("SHOPEE_PARTNER_ID") ?? "").trim(),
  partnerKey: (Deno.env.get("SHOPEE_PARTNER_KEY") ?? "").trim(),
  ambiente: Deno.env.get("SHOPEE_AMBIENTE") === "producao" ? "producao" : "teste",
};
const CANAL = "shopee";
const MAX_EVENTOS = 100;
const MAX_TENTATIVAS = 5;
/** Sem o repasse da Shopee, a venda espera estas tentativas antes de entrar com a estimativa. */
const ESPERA_REPASSE = 2;
/** A Shopee aceita no máximo 15 dias por consulta. */
const JANELA_MS = 14 * 24 * 60 * 60 * 1000;

const supabaseAdmin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
const rpc: RpcBanco = (nome, args) => supabaseAdmin.rpc(nome, args);

type Conexao = {
  id: string;
  user_id: string;
  shop_id: string;
  created_at: string;
  ultimo_sync: string | null;
  varredura_tentada_em: string | null;
};
type Acesso = { accessToken: string; shopId: string };
type Evento = {
  id: number;
  shop_id: string;
  id_externo: string;
  tentativas: number;
  recebido_em: string;
};
type Regra = { percentual: number; fixo: number } | null;

async function autenticado(req: Request): Promise<boolean> {
  const recebido = req.headers.get("x-shopee-sync-secret") ?? "";
  if (!recebido) return false;
  const { data, error } = await supabaseAdmin.rpc("conferir_segredo_shopee_sync", {
    p_segredo: recebido,
  });
  if (error) console.error("[shopee-sync] Falha ao conferir o segredo:", error.message);
  return data === true;
}

async function marcarErroConexao(conexaoId: string, motivo: string) {
  console.warn("[shopee-sync] Conexão em erro:", conexaoId, motivo);
  await supabaseAdmin
    .from("canal_conexoes")
    .update({
      status: "erro",
      ultimo_erro: CANAL_SHOPEE.reconectar,
      updated_at: new Date().toISOString(),
    })
    .eq("id", conexaoId);
}

/** "fora" = a Shopee não respondeu ou está renovando: vale tentar de novo sem desistir. */
async function obterAcesso(c: Conexao): Promise<Acesso | "fora" | null> {
  const { data } = await supabaseAdmin
    .from("profiles")
    .select("plano")
    .eq("id", c.user_id)
    .maybeSingle();
  const plano = (data as { plano?: string } | null)?.plano;
  if (plano !== "projete" && plano !== "beta") return null;
  const { accessToken, error } = await tokenComTrava(c.id, {
    rpc,
    renovar: (refreshToken) => renovarTokensShopee(cred, { refreshToken, shopId: c.shop_id }),
    marcarErro: marcarErroConexao,
    canal: CANAL_SHOPEE,
  });
  if (accessToken) return { accessToken, shopId: c.shop_id };
  return error === CANAL_SHOPEE.reconectar ? null : "fora";
}

/** Só fecha se nenhum aviso novo do mesmo pedido chegou no meio (um cancelamento, por exemplo). */
async function concluir(evento: Evento) {
  await supabaseAdmin
    .from("canal_eventos")
    .update({ processado_em: new Date().toISOString(), erro: null })
    .eq("id", evento.id)
    .eq("recebido_em", evento.recebido_em);
}

/** Shopee fora do ar: volta para o fim da fila sem gastar tentativa, senão o pedido se perde. */
async function adiar(evento: Evento, erro: string) {
  await supabaseAdmin
    .from("canal_eventos")
    .update({ recebido_em: new Date().toISOString(), erro: erro.slice(0, 500) })
    .eq("id", evento.id);
}
const FORA_DO_AR =
  /^sem resposta|^HTTP (429|5\d\d)|error_(network|inner|server|system_busy|rate_limit|limit)$/;

/** Conta a tentativa; na quinta, desiste (processado com o erro guardado). */
async function falhar(evento: Evento, erro: string) {
  const tentativas = evento.tentativas + 1;
  await supabaseAdmin
    .from("canal_eventos")
    .update({
      tentativas,
      erro: erro.slice(0, 500),
      processado_em: tentativas >= MAX_TENTATIVAS ? new Date().toISOString() : null,
    })
    .eq("id", evento.id);
}

/** Põe na fila os pedidos alterados no intervalo. "demais" = não coube nas 20 páginas. */
async function enfileirarAlterados(
  c: Conexao,
  acesso: Acesso,
  de: number,
  ate: number,
): Promise<"ok" | "erro" | "demais"> {
  let cursor = "";
  for (let pagina = 0; pagina < 20; pagina++) {
    const r = await pedidosAlteradosShopee(cred, {
      ...acesso,
      de: Math.floor(de / 1000),
      ate: Math.floor(ate / 1000),
      cursor,
    });
    if (r.error) return "erro";
    if (r.ids.length) {
      const { error } = await supabaseAdmin.from("canal_eventos").upsert(
        r.ids.map((id) => ({
          canal: CANAL,
          shop_id: c.shop_id,
          id_externo: id,
          recebido_em: new Date().toISOString(),
          processado_em: null,
          tentativas: 0,
          erro: null,
        })),
        { onConflict: "canal,shop_id,id_externo" },
      );
      if (error) return "erro";
    }
    if (!r.proximo) return "ok";
    cursor = r.proximo;
  }
  return "demais";
}

/** Varre desde a última vez. A data só avança até onde leu tudo. */
async function varrer(c: Conexao, acesso: Acesso) {
  const agora = Date.now();
  const de = (c.ultimo_sync ? Date.parse(c.ultimo_sync) : agora - 24 * 60 * 60 * 1000) - 300_000;
  // Loja parada há mais tempo que a janela anda um pedaço por varredura, até alcançar hoje.
  let ate = Math.min(agora, de + JANELA_MS);
  let r = await enfileirarAlterados(c, acesso, de, ate);
  for (let i = 0; r === "demais" && i < 3; i++) {
    ate = de + (ate - de) / 4;
    r = await enfileirarAlterados(c, acesso, de, ate);
  }
  if (r !== "ok") {
    console.error("[shopee-sync] Varredura incompleta:", c.id, r);
    return;
  }
  await supabaseAdmin
    .from("canal_conexoes")
    .update({ ultimo_sync: new Date(ate).toISOString() })
    .eq("id", c.id);
}

async function processarPedido(
  c: Conexao,
  acesso: Acesso,
  pedido: PedidoApiShopee,
  evento: Evento,
  vinculos: Map<string, string>,
  regra: Regra,
): Promise<string | null> {
  const pedidoId = evento.id_externo;
  const status = statusVendaShopee(pedido.order_status);
  if (status === null) return null; // quando mudar, a Shopee avisa de novo
  if (status === "cancelada") {
    const { error } = await supabaseAdmin.rpc("cancelar_venda_canal", {
      p_user_id: c.user_id,
      p_canal: CANAL,
      p_id_externo: pedidoId,
    });
    return error ? error.message : null;
  }

  // Pago antes de a loja ser ligada: o estoque que ela contou já não tem essa peça.
  const pagoEm = pedido.pay_time || pedido.create_time;
  if (pagoEm && pagoEm * 1000 < Date.parse(c.created_at)) return null;

  // Cada mudança (enviado, entregue) traz o pedido de volta: já registrado, nada a fazer.
  const { data: jaTem, error: erroVenda } = await supabaseAdmin
    .from("vendas")
    .select("id")
    .eq("user_id", c.user_id)
    .eq("canal", CANAL)
    .eq("id_externo", pedidoId)
    .maybeSingle();
  if (erroVenda) return erroVenda.message;
  if (jaTem) return null;

  const itens = itensDoPedidoShopee(pedido, vinculos);
  if (!itens.length) return "pedido sem itens";
  const { repasse, error: erroRepasse } = await repasseDoPedidoShopee(cred, {
    ...acesso,
    pedidoId,
  });
  const real = taxaPeloRepasseShopee(itens, repasse);
  if (real === null && evento.tentativas < ESPERA_REPASSE)
    return `repasse: ${erroRepasse ?? "ainda não informado"}`;
  const estimada = real === null ? taxaPelaRegraDela(itens, regra) : null;

  const { error } = await supabaseAdmin.rpc("registrar_venda_canal", {
    p_user_id: c.user_id,
    p_canal: CANAL,
    p_id_externo: pedidoId,
    p_data: dataDoPedidoShopee(pedido),
    p_itens: itens,
    p_taxa_canal: real ?? estimada ?? 0,
    p_observacao: observacaoDoPedidoShopee(
      pedidoId,
      itens,
      real !== null ? "repasse" : estimada !== null ? "regra" : "sem",
    ),
  });
  return error ? error.message : null;
}

async function processarLoja(c: Conexao, acesso: Acesso, lista: Evento[]) {
  const [vinc, taxa] = await Promise.all([
    supabaseAdmin
      .from("anuncio_vinculos")
      .select("sku_externo_id, sku_id")
      .eq("user_id", c.user_id)
      .eq("canal", CANAL),
    supabaseAdmin
      .from("taxas_recebimento")
      .select("percentual, fixo")
      .eq("user_id", c.user_id)
      .eq("chave", CANAL)
      .maybeSingle(),
  ]);
  // Sem as ligações a venda entraria sem baixar o estoque: melhor tentar de novo.
  const erroLeitura = vinc.error ?? taxa.error;
  if (erroLeitura) {
    for (const e of lista) await falhar(e, `leitura da Pólia: ${erroLeitura.message}`);
    return;
  }
  const vinculos = new Map(
    (vinc.data as { sku_externo_id: string; sku_id: string }[]).map((v) => [
      v.sku_externo_id,
      v.sku_id,
    ]),
  );
  const t = taxa.data as { percentual: number | string; fixo: number | string } | null;
  const regra = t ? { percentual: Number(t.percentual), fixo: Number(t.fixo) } : null;

  for (let i = 0; i < lista.length; i += 50) {
    const lote = lista.slice(i, i + 50);
    const { pedidos, error } = await detalhesPedidosShopee(cred, {
      ...acesso,
      ids: lote.map((e) => e.id_externo),
    });
    if (error && FORA_DO_AR.test(error)) {
      for (const e of lote) await adiar(e, `pedido: ${error}`);
      continue;
    }
    const porId = new Map(pedidos.map((p) => [p.order_sn, p]));
    for (const e of lote) {
      const pedido = porId.get(e.id_externo);
      const erro = pedido
        ? await processarPedido(c, acesso, pedido, e, vinculos, regra)
        : `pedido: ${error ?? "não encontrado na loja"}`;
      if (erro) await falhar(e, erro);
      else await concluir(e);
    }
  }
}

async function sincronizar() {
  const { data: conexoesData } = await supabaseAdmin
    .from("canal_conexoes")
    .select("id, user_id, shop_id, created_at, ultimo_sync, varredura_tentada_em")
    .eq("canal", CANAL)
    .eq("status", "conectada");
  const conexoes = ((conexoesData as Conexao[] | null) ?? []).filter((c) => !!c.shop_id);
  const acessos = new Map<string, Acesso | "fora" | null>();
  const acessoDe = async (c: Conexao) => {
    if (!acessos.has(c.id)) acessos.set(c.id, await obterAcesso(c));
    return acessos.get(c.id) ?? null;
  };

  const limite = Date.now() - 15 * 60 * 1000;
  for (const c of conexoes) {
    const ultima = Math.max(
      c.ultimo_sync ? Date.parse(c.ultimo_sync) : 0,
      c.varredura_tentada_em ? Date.parse(c.varredura_tentada_em) : 0,
    );
    if (ultima > limite) continue;
    // Marca a tentativa antes: sem Pro ou com erro da Shopee, a próxima espera 15 minutos.
    await supabaseAdmin
      .from("canal_conexoes")
      .update({ varredura_tentada_em: new Date().toISOString() })
      .eq("id", c.id);
    const acesso = await acessoDe(c);
    if (acesso && acesso !== "fora") await varrer(c, acesso);
  }

  const { data: eventosData } = await supabaseAdmin
    .from("canal_eventos")
    .select("id, shop_id, id_externo, tentativas, recebido_em")
    .eq("canal", CANAL)
    .is("processado_em", null)
    .lt("tentativas", MAX_TENTATIVAS)
    .order("recebido_em")
    .limit(MAX_EVENTOS);
  const eventos = (eventosData as Evento[] | null) ?? [];
  const grupos = new Map<string, Evento[]>();
  for (const e of eventos) grupos.set(e.shop_id, [...(grupos.get(e.shop_id) ?? []), e]);

  for (const [shopId, lista] of grupos) {
    const c = conexoes.find((x) => x.shop_id === shopId);
    const acesso = c ? await acessoDe(c) : null;
    if (acesso === "fora") for (const e of lista) await adiar(e, "Shopee sem resposta");
    else if (c && acesso) await processarLoja(c, acesso, lista);
    else
      for (const e of lista)
        await falhar(
          e,
          c ? "sem acesso à loja (plano ou autorização)" : "loja da Shopee não conectada na Pólia",
        );
  }
  return { eventos: eventos.length };
}

const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), {
    status,
    headers: { "Content-Type": "application/json" },
  });

Deno.serve(async (req: Request) => {
  if (!(await autenticado(req))) return json({ error: "Unauthorized" }, 401);
  if (!cred.partnerId || !cred.partnerKey)
    return json({ ok: false, motivo: "sem_credenciais" }, 500);
  // O cron dispara todo minuto e uma rodada pode passar disso. A trava vence
  // sozinha em 5 minutos e tem dono: só esta rodada solta a própria.
  const { data: dono } = await supabaseAdmin.rpc("pegar_trava_com_dono", {
    p_chave: CANAL,
    p_segundos: 300,
  });
  if (typeof dono !== "string" || !dono) return json({ ok: true, motivo: "em_andamento" });
  try {
    return json({ ok: true, ...(await sincronizar()) });
  } finally {
    await supabaseAdmin.rpc("soltar_trava_com_dono", { p_chave: CANAL, p_dono: dono });
  }
});
