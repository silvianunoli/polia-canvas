import { createClient } from "npm:@supabase/supabase-js@2";
import {
  alvoDoEstoqueShopee,
  CANAL_SHOPEE,
  dataDoPedidoShopee,
  entregueNaShopee,
  itensDoPedidoShopee,
  observacaoComTaxaInformada,
  observacaoDoPedidoShopee,
  statusVendaShopee,
  taxaPeloRepasseShopee,
  type CredenciaisShopee,
  type PedidoApiShopee,
} from "../_shared/shopee.ts";
import {
  atualizarEstoqueShopee,
  detalhesPedidosShopee,
  pedidosAlteradosShopee,
  pedidosPorStatusShopee,
  renovarTokensShopee,
  repasseDoPedidoShopee,
} from "../_shared/shopeeCliente.ts";
import { tokenComTrava, type RpcBanco } from "../_shared/mercadoLivreAcesso.ts";
import type { ItemVendaCanal } from "../_shared/canais.ts";
import { quantidadeParaCanal } from "../_shared/mercadoLivre.ts";
import { taxaTiktokPelaRegraDela as taxaPelaRegraDela } from "../_shared/taxaTiktokShop.ts";

// Pedidos da Shopee (Fase 3b, etapas 3b.4 e 3b.5, VND-17). Chamada só pelo pg_cron
// (disparar_shopee_sync(), migração 20261224100000) a cada minuto, e só quando há
// trabalho. verify_jwt desligado: o segredo do cron mora no Vault e é conferido por
// RPC. Mesmo desenho do ml-sync:
//
// 1. Varredura: loja sem sincronizar há 15 minutos busca os pedidos alterados
//    desde a última vez e põe na fila (cobre aviso perdido).
// 2. Fila: busca cada pedido e registra a venda (pago) ou cancela (cancelado).
//    Pedido já registrado que muda de status confere a taxa de novo; concluído, ela
//    é a final. Entregue lá, o cartão vai para "Entregue" no quadro (VND-54).
// 3. Estoque: variação ligada que mexeu na Pólia, com "A Pólia cuida do estoque"
//    ligado, manda o saldo para o anúncio (canal_fila_estoque). Depois dos pedidos:
//    a baixa da venda que acabou de entrar já vai junto. A quantidade enviada
//    SUBSTITUI a disponível lá, que já não conta as peças de pedido aberto. Por isso
//    a loja é varrida antes de cada envio, sem esperar aviso nem os 15 minutos, e o
//    que está reservado em pedido ainda sem venda na Pólia é descontado (VND-51).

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
  cuida_estoque: boolean;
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

/** Varre desde a última vez. A data só avança até onde leu tudo. true = leu até agora. */
async function varrer(c: Conexao, acesso: Acesso): Promise<boolean> {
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
    return false;
  }
  await supabaseAdmin
    .from("canal_conexoes")
    .update({ ultimo_sync: new Date(ate).toISOString() })
    .eq("id", c.id);
  return ate === agora;
}

/** Põe na venda a taxa que a Shopee informa. A RPC recusa se o total da venda for outro. */
async function ajustarTaxa(
  c: Conexao,
  pedido: PedidoApiShopee,
  pedidoId: string,
  itens: ItemVendaCanal[],
  taxa: number,
): Promise<{ mudou: boolean; error: string | null }> {
  const { data, error } = await supabaseAdmin.rpc("ajustar_taxa_venda_canal", {
    p_user_id: c.user_id,
    p_canal: CANAL,
    p_id_externo: pedidoId,
    p_receita: itens.reduce((t, i) => t + i.quantidade * i.preco_unitario, 0),
    p_taxa: taxa,
    p_custo_envio: 0, // o frete dela já está na diferença do repasse
    p_origem: pedido.order_status === "COMPLETED" ? "real" : "prevista",
  });
  return { mudou: data === true, error: error?.message ?? null };
}

type VendaRegistrada = { id: string; taxa_origem: string | null; observacao: string | null };

/** Venda já registrada: cada mudança do pedido confere a taxa, até ele concluir. */
async function conferirTaxa(
  c: Conexao,
  acesso: Acesso,
  pedido: PedidoApiShopee,
  pedidoId: string,
  vinculos: Map<string, string>,
  venda: VendaRegistrada,
): Promise<string | null> {
  if (venda.taxa_origem === "real") return null;
  const r = await repasseDoPedidoShopee(cred, { ...acesso, pedidoId });
  if (r.error) return r.error;
  // Com devolução, a diferença mistura taxa e dinheiro devolvido: fica como estava.
  if (r.devolucao) return null;
  const itens = itensDoPedidoShopee(pedido, vinculos);
  const taxa = taxaPeloRepasseShopee(itens, r.repasse);
  if (taxa === null) return null;
  const { mudou, error } = await ajustarTaxa(c, pedido, pedidoId, itens, taxa);
  if (error) return error;
  const nova = observacaoComTaxaInformada(venda.observacao ?? "");
  if (mudou && nova !== (venda.observacao ?? ""))
    await supabaseAdmin
      .from("vendas")
      .update({ observacao: nova })
      .eq("id", venda.id)
      .eq("observacao", venda.observacao);
  return null;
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

  // Cada mudança (enviado, entregue, concluído) traz o pedido de volta.
  const { data: jaTem, error: erroVenda } = await supabaseAdmin
    .from("vendas")
    .select("id, taxa_origem, observacao")
    .eq("user_id", c.user_id)
    .eq("canal", CANAL)
    .eq("id_externo", pedidoId)
    .maybeSingle();
  if (erroVenda) return erroVenda.message;
  if (jaTem) return conferirTaxa(c, acesso, pedido, pedidoId, vinculos, jaTem as VendaRegistrada);

  const itens = itensDoPedidoShopee(pedido, vinculos);
  if (!itens.length) return "pedido sem itens";
  const {
    repasse,
    devolucao,
    error: erroRepasse,
  } = await repasseDoPedidoShopee(cred, {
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
  if (error) return error.message;
  // Só marca de onde veio a taxa: a venda já entrou com o valor certo.
  if (real !== null && !devolucao) await ajustarTaxa(c, pedido, pedidoId, itens, real);
  return null;
}

/** Entregue no canal: o cartão vai para "Entregue" no quadro. O dinheiro segue a receber (VND-54). */
async function marcarEntregue(c: Conexao, pedidoId: string): Promise<string | null> {
  const { error } = await supabaseAdmin.rpc("entregar_venda_canal", {
    p_user_id: c.user_id,
    p_canal: CANAL,
    p_id_externo: pedidoId,
  });
  return error ? `entrega: ${error.message}` : null;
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
      let erro = pedido
        ? await processarPedido(c, acesso, pedido, e, vinculos, regra)
        : `pedido: ${error ?? "não encontrado na loja"}`;
      if (!erro && entregueNaShopee(pedido?.order_status))
        erro = await marcarEntregue(c, e.id_externo);
      // Venda nova sem repasse ("repasse: ...") conta tentativa: depois entra com a estimativa.
      if (erro && !erro.startsWith("repasse:") && FORA_DO_AR.test(erro)) await adiar(e, erro);
      else if (erro) await falhar(e, erro);
      else await concluir(e);
    }
  }
}

async function sincronizar() {
  const { data: conexoesData } = await supabaseAdmin
    .from("canal_conexoes")
    .select("id, user_id, shop_id, created_at, ultimo_sync, varredura_tentada_em, cuida_estoque")
    .eq("canal", CANAL)
    .eq("status", "conectada");
  const conexoes = ((conexoesData as Conexao[] | null) ?? []).filter((c) => !!c.shop_id);
  const acessos = new Map<string, Acesso | "fora" | null>();
  const acessoDe = async (c: Conexao) => {
    if (!acessos.has(c.id)) acessos.set(c.id, await obterAcesso(c));
    return acessos.get(c.id) ?? null;
  };

  const { data: donasData } = await supabaseAdmin
    .from("canal_fila_estoque")
    .select("user_id")
    .eq("canal", CANAL)
    .eq("pendente", true)
    .lt("tentativas", MAX_TENTATIVAS);
  const comEstoque = new Set(
    ((donasData as { user_id: string }[] | null) ?? []).map((f) => f.user_id),
  );
  /** Lojas varridas nesta rodada: true = todos os pedidos de até agora estão na fila. */
  const varridas = new Map<string, boolean>();

  const limite = Date.now() - 15 * 60 * 1000;
  for (const c of conexoes) {
    const ultima = Math.max(
      c.ultimo_sync ? Date.parse(c.ultimo_sync) : 0,
      c.varredura_tentada_em ? Date.parse(c.varredura_tentada_em) : 0,
    );
    if (ultima > limite && !(c.cuida_estoque && comEstoque.has(c.user_id))) continue;
    // Marca a tentativa antes: sem Pro ou com erro da Shopee, a próxima espera 15 minutos.
    await supabaseAdmin
      .from("canal_conexoes")
      .update({ varredura_tentada_em: new Date().toISOString() })
      .eq("id", c.id);
    const acesso = await acessoDe(c);
    if (acesso && acesso !== "fora") varridas.set(c.id, await varrer(c, acesso));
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
  const estoque = await enviarEstoque(conexoes, acessoDe, varridas);
  return { eventos: eventos.length, estoque };
}

type ItemFila = { user_id: string; sku_id: string; pedido_em: string; tentativas: number };

/** Só fecha se a variação não mexeu de novo durante o envio: o saldo novo sobe na próxima rodada. */
async function concluirEstoque(f: ItemFila) {
  await supabaseAdmin
    .from("canal_fila_estoque")
    .update({ pendente: false, enviado_em: new Date().toISOString(), erro: null })
    .eq("canal", CANAL)
    .eq("sku_id", f.sku_id)
    .eq("pedido_em", f.pedido_em);
}

/** Passageiro volta para o fim da fila sem gastar tentativa; recusa conta, e na quinta desiste. */
async function falharEstoque(f: ItemFila, erro: string, passageiro: boolean) {
  const tentativas = f.tentativas + 1;
  await supabaseAdmin
    .from("canal_fila_estoque")
    .update({
      erro: `estoque: ${erro}`.slice(0, 500),
      ...(passageiro
        ? { pedido_em: new Date().toISOString() }
        : { tentativas, pendente: tentativas < MAX_TENTATIVAS }),
    })
    .eq("canal", CANAL)
    .eq("sku_id", f.sku_id)
    .eq("pedido_em", f.pedido_em);
}

type Falha = { erro: string; passageiro: boolean };
type Envio = { skuId: string; modelId: string; quantidade: number };

/** Manda as variações de um anúncio e devolve o que falhou, por variação da Pólia. */
async function enviarAnuncio(
  acesso: Acesso,
  itemId: string,
  lista: Envio[],
): Promise<Map<string, Falha>> {
  const falhas = new Map<string, Falha>();
  for (let i = 0; i < lista.length; i += 50) {
    const lote = lista.slice(i, i + 50);
    const r = await atualizarEstoqueShopee(cred, { ...acesso, itemId, variacoes: lote });
    if (r.error && !r.passageiro && lote.length > 1) {
      // Uma variação recusada pode derrubar o lote inteiro: uma por uma, as outras passam.
      for (const v of lote)
        for (const [k, f] of await enviarAnuncio(acesso, itemId, [v])) falhas.set(k, f);
      continue;
    }
    for (const v of lote) {
      const erro = r.error ?? r.recusadas.get(v.modelId);
      if (erro) falhas.set(v.skuId, { erro, passageiro: r.passageiro });
    }
  }
  return falhas;
}

/** Pedido que segura a peça na Shopee e que a Pólia pode não ter registrado. */
const RESERVAM = ["UNPAID", "IN_CANCEL"];

/** Unidades, por variação da Pólia, em pedidos abertos na Shopee e ainda sem venda aqui. */
async function reservadasNaShopee(
  c: Conexao,
  acesso: Acesso,
  vinculos: Map<string, string>,
): Promise<{ porSku: Map<string, number>; error: string | null }> {
  const porSku = new Map<string, number>();
  const falha = (error: string) => ({ porSku, error });
  const ate = Math.floor(Date.now() / 1000);
  const abertos = new Set<string>();
  for (const status of RESERVAM) {
    const de = ate - JANELA_MS / 1000;
    const r = await pedidosPorStatusShopee(cred, { ...acesso, status, de, ate });
    if (r.error) return falha(r.error);
    for (const id of r.ids) abertos.add(id);
  }
  const ids = [...abertos];
  for (let i = 0; i < ids.length; i += 50) {
    const lote = ids.slice(i, i + 50);
    const [detalhe, vendas] = await Promise.all([
      detalhesPedidosShopee(cred, { ...acesso, ids: lote }),
      supabaseAdmin
        .from("vendas")
        .select("id_externo")
        .eq("user_id", c.user_id)
        .eq("canal", CANAL)
        .in("id_externo", lote),
    ]);
    if (detalhe.error) return falha(detalhe.error);
    if (vendas.error) return falha(vendas.error.message);
    const porId = new Map(detalhe.pedidos.map((p) => [p.order_sn, p]));
    const registrados = new Set((vendas.data as { id_externo: string }[]).map((v) => v.id_externo));
    for (const id of lote) {
      if (registrados.has(id)) continue; // o saldo da Pólia já baixou
      const pedido = porId.get(id);
      if (!pedido) return falha(`pedido ${id} sem detalhe`);
      if (pedido.order_status === "CANCELLED") continue;
      for (const item of itensDoPedidoShopee(pedido, vinculos))
        if (item.sku_id) porSku.set(item.sku_id, (porSku.get(item.sku_id) ?? 0) + item.quantidade);
    }
  }
  return { porSku, error: null };
}

/** Manda o saldo da Pólia de cada variação da fila; devolve quantas foram enviadas. */
async function enviarEstoque(
  conexoes: Conexao[],
  acessoDe: (c: Conexao) => Promise<Acesso | "fora" | null>,
  varridas: Map<string, boolean>,
): Promise<number> {
  const { data: filaData } = await supabaseAdmin
    .from("canal_fila_estoque")
    .select("user_id, sku_id, pedido_em, tentativas")
    .eq("canal", CANAL)
    .eq("pendente", true)
    .lt("tentativas", MAX_TENTATIVAS)
    .order("pedido_em")
    .limit(200);
  const porDona = new Map<string, ItemFila[]>();
  for (const f of (filaData as ItemFila[] | null) ?? [])
    porDona.set(f.user_id, [...(porDona.get(f.user_id) ?? []), f]);

  let enviados = 0;
  for (const [userId, fila] of porDona) {
    const c = conexoes.find((x) => x.user_id === userId);
    const acesso = c?.cuida_estoque ? await acessoDe(c) : null;
    if (!c || !acesso || acesso === "fora") {
      const erro = acesso ? "Shopee sem resposta" : "sem acesso à loja ou estoque desligado";
      for (const f of fila) await falharEstoque(f, erro, acesso === "fora");
      continue;
    }
    // Entrou na fila durante esta rodada: a próxima varre a loja e manda.
    const emDia = varridas.get(c.id);
    if (emDia === undefined) continue;
    if (!emDia) {
      for (const f of fila) await falharEstoque(f, "pedidos novos não lidos", true);
      continue;
    }
    // Pedido ainda na fila não baixou o estoque aqui, mas já baixou na Shopee: mandar o
    // saldo agora devolveria a peça vendida. O cron volta em um minuto.
    const { data: abertos, error: erroAbertos } = await supabaseAdmin
      .from("canal_eventos")
      .select("id")
      .eq("canal", CANAL)
      .eq("shop_id", c.shop_id)
      .is("processado_em", null)
      .lt("tentativas", MAX_TENTATIVAS)
      .limit(1);
    if (erroAbertos || abertos?.length) continue;

    const skuIds = fila.map((f) => f.sku_id);
    const [vinc, sald] = await Promise.all([
      supabaseAdmin
        .from("anuncio_vinculos")
        .select("sku_id, sku_externo_id, sincroniza_estoque")
        .eq("user_id", userId)
        .eq("canal", CANAL)
        .in("sku_id", skuIds),
      supabaseAdmin.from("estoque_saldos").select("sku_id, saldo").in("sku_id", skuIds),
    ]);
    // Leitura que falha não pode virar quantidade zero.
    const erroLeitura = vinc.error ?? sald.error;
    if (erroLeitura) {
      for (const f of fila) await falharEstoque(f, `leitura: ${erroLeitura.message}`, false);
      continue;
    }
    const ligacoes = vinc.data as {
      sku_id: string;
      sku_externo_id: string;
      sincroniza_estoque: boolean;
    }[];
    const paraEnviar = ligacoes.filter((v) => v.sincroniza_estoque);
    // Anúncio que não sincroniza também segura peça: a reserva conta todas as ligações.
    const reserva = paraEnviar.length
      ? await reservadasNaShopee(
          c,
          acesso,
          new Map(ligacoes.map((v) => [v.sku_externo_id, v.sku_id])),
        )
      : null;
    if (reserva?.error) {
      const erro = `pedidos abertos: ${reserva.error}`;
      for (const f of fila) await falharEstoque(f, erro, true);
      continue;
    }
    const saldoDe = new Map(
      (sald.data as { sku_id: string; saldo: number | string }[]).map((s) => [
        s.sku_id,
        Number(s.saldo) - (reserva?.porSku.get(s.sku_id) ?? 0),
      ]),
    );
    const porAnuncio = new Map<string, Envio[]>();
    for (const v of paraEnviar) {
      const alvo = alvoDoEstoqueShopee(v.sku_externo_id);
      const saldo = saldoDe.get(v.sku_id);
      // Sem saldo na Pólia (variação arquivada): não manda nada, nunca zero.
      if (!alvo || saldo === undefined) continue;
      porAnuncio.set(alvo.itemId, [
        ...(porAnuncio.get(alvo.itemId) ?? []),
        { skuId: v.sku_id, modelId: alvo.modelId, quantidade: quantidadeParaCanal(saldo) },
      ]);
    }
    // A mesma variação pode estar em mais de um anúncio: só fecha se todos aceitaram.
    const falhas = new Map<string, Falha>();
    for (const [itemId, lista] of porAnuncio)
      for (const [k, f] of await enviarAnuncio(acesso, itemId, lista)) falhas.set(k, f);
    const mandados = new Set([...porAnuncio.values()].flat().map((v) => v.skuId));
    for (const f of fila) {
      const falha = falhas.get(f.sku_id);
      if (falha) await falharEstoque(f, falha.erro, falha.passageiro);
      else {
        await concluirEstoque(f);
        if (mandados.has(f.sku_id)) enviados++;
      }
    }
  }
  return enviados;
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
