// Cliente HTTP da Shopee (Fase 3b, VND-17), sem ler ambiente: quem chama passa
// as credenciais. Usado pelo Worker (src/lib/shopeeApi.ts) e, nas próximas
// etapas, pelas edge functions. Só fetch, que existe nos dois.
//
// O access_token vai na URL porque a Shopee exige: nunca registrar a URL em log.

import {
  repasseDaRespostaShopee,
  renovacaoRecusadaShopee,
  tokensDaRespostaShopee,
  urlAssinadaShopee,
  type CredenciaisShopee,
  type ItemApiShopee,
  type PedidoApiShopee,
  type RepasseShopee,
  type RespostaRepasseShopee,
  type RespostaTokenShopee,
  type TokensShopee,
  type VariacoesApiShopee,
} from "./shopee.ts";

export const PRAZO_CHAMADA_MS = 10_000;
const PRAZO_ESCRITA_MS = 30_000;

type Envelope = { error?: string; message?: string };

async function chamar<T extends Envelope>(
  url: string,
  corpo?: unknown,
  prazoMs = PRAZO_CHAMADA_MS,
) {
  // FormData leva o próprio content-type, com o separador.
  const json = corpo !== undefined && !(corpo instanceof FormData);
  const res = await fetch(url, {
    method: corpo === undefined ? "GET" : "POST",
    headers: {
      accept: "application/json",
      ...(json ? { "content-type": "application/json" } : {}),
    },
    body: json ? JSON.stringify(corpo) : (corpo as FormData | undefined),
    signal: AbortSignal.timeout(prazoMs),
  });
  const resposta = (await res.json().catch(() => null)) as T | null;
  return { ok: res.ok, status: res.status, resposta };
}

/** Troca o code da autorização pelos tokens da loja. O code vale 10 minutos e uma vez só. */
export async function trocarCodigoShopee(
  cred: CredenciaisShopee,
  p: { code: string; shopId: string },
): Promise<{ tokens: TokensShopee | null; error: string | null }> {
  try {
    const url = await urlAssinadaShopee({ cred, path: "/api/v2/auth/token/get" });
    const r = await chamar<RespostaTokenShopee>(url, {
      code: p.code,
      shop_id: Number(p.shopId),
      partner_id: Number(cred.partnerId),
    });
    const tokens = r.ok && r.resposta ? tokensDaRespostaShopee(r.resposta) : null;
    if (tokens) return { tokens, error: null };
    // Diagnóstico sem segredo: só o status e o código de erro da Shopee.
    console.warn("Shopee token:", r.status, r.resposta?.error);
    return {
      tokens: null,
      error: "A Shopee não confirmou a autorização. Tenta conectar de novo.",
    };
  } catch {
    return { tokens: null, error: "A Pólia One não conseguiu falar com a Shopee agora." };
  }
}

export type LojaShopee = { nome: string; regiao: string | null };

/** Nome e país da loja, para o cartão. */
export async function lerLojaShopee(
  cred: CredenciaisShopee,
  loja: { accessToken: string; shopId: string },
): Promise<{ loja: LojaShopee | null; error: string | null }> {
  try {
    const url = await urlAssinadaShopee({ cred, path: "/api/v2/shop/get_shop_info", loja });
    const r = await chamar<Envelope & { shop_name?: string; region?: string }>(url);
    const nome = r.resposta?.shop_name?.trim().slice(0, 200);
    if (!r.ok || r.resposta?.error || !nome) {
      console.warn("Shopee loja:", r.status, r.resposta?.error);
      return { loja: null, error: r.resposta?.error || `HTTP ${r.status}` };
    }
    return { loja: { nome, regiao: r.resposta?.region?.slice(0, 10) ?? null }, error: null };
  } catch {
    return { loja: null, error: "sem resposta da Shopee" };
  }
}

/**
 * Renova o acesso. A Shopee devolve um token de renovação novo e o antigo deixa de
 * valer: só chamar por dentro da trava (tokenComTrava), que grava o par antes de soltar.
 */
export async function renovarTokensShopee(
  cred: CredenciaisShopee,
  p: { refreshToken: string; shopId: string },
): Promise<{ tokens: TokensShopee | null; recusado: boolean }> {
  try {
    const url = await urlAssinadaShopee({ cred, path: "/api/v2/auth/access_token/get" });
    const r = await chamar<RespostaTokenShopee>(url, {
      refresh_token: p.refreshToken,
      shop_id: Number(p.shopId),
      partner_id: Number(cred.partnerId),
    });
    const tokens = r.ok && r.resposta ? tokensDaRespostaShopee(r.resposta) : null;
    if (tokens) return { tokens, recusado: false };
    console.warn("Shopee renovação:", r.status, r.resposta?.error);
    return { tokens: null, recusado: renovacaoRecusadaShopee(r.resposta) };
  } catch {
    return { tokens: null, recusado: false };
  }
}

type AcessoLoja = { accessToken: string; shopId: string };

/** GET de dado da loja. O resultado vem dentro de `response`. */
export async function lerDaLoja<T>(
  cred: CredenciaisShopee,
  loja: AcessoLoja,
  path: string,
  query: Record<string, string>,
): Promise<{ data: T | null; error: string | null }> {
  try {
    const url = await urlAssinadaShopee({
      cred,
      path,
      query,
      loja: { accessToken: loja.accessToken, shopId: loja.shopId },
    });
    const r = await chamar<Envelope & { response?: T }>(url);
    if (!r.ok || !r.resposta || r.resposta.error) {
      console.warn("Shopee API:", path, r.status, r.resposta?.error);
      return { data: null, error: r.resposta?.error || `HTTP ${r.status}` };
    }
    return { data: r.resposta.response ?? null, error: null };
  } catch {
    return { data: null, error: "sem resposta da Shopee" };
  }
}

/** Erros internos da Shopee, em HTTP 200: a mudança pode ter entrado. */
const SEM_CERTEZA = /error_(network|inner|server|system_busy|unknown)$/;

/**
 * POST que muda a loja. `semResposta` separa "não sei se aconteceu" de recusa: quem
 * cria anúncio não pode tentar de novo às cegas. O motivo volta no texto da Shopee.
 */
export async function escreverNaLoja<T>(
  cred: CredenciaisShopee,
  loja: AcessoLoja,
  path: string,
  corpo: unknown,
): Promise<{ data: T | null; error: string | null; semResposta: boolean; codigo?: string }> {
  try {
    const url = await urlAssinadaShopee({
      cred,
      path,
      loja: { accessToken: loja.accessToken, shopId: loja.shopId },
    });
    const r = await chamar<Envelope & { response?: T }>(url, corpo, PRAZO_ESCRITA_MS);
    if (r.ok && r.resposta && !r.resposta.error)
      return { data: r.resposta.response ?? null, error: null, semResposta: false };
    console.warn("Shopee API:", path, r.status, r.resposta?.error);
    return {
      data: null,
      error: r.resposta?.message || r.resposta?.error || `HTTP ${r.status}`,
      semResposta: !r.resposta || r.status >= 500 || SEM_CERTEZA.test(r.resposta.error ?? ""),
      codigo: r.resposta?.error || `HTTP ${r.status}`,
    };
  } catch {
    return { data: null, error: "sem resposta da Shopee", semResposta: true };
  }
}

/** Sobe uma foto (JPG ou PNG, até 10 MB) e devolve o id. É chamada do app: sem token da loja. */
export async function enviarFotoShopee(
  cred: CredenciaisShopee,
  p: { arquivo: Blob; nome: string },
): Promise<{ imagemId: string | null; error: string | null }> {
  type Imagem = { image_id?: string };
  type Resposta = Envelope & {
    response?: {
      image_info?: Imagem;
      image_info_list?: Array<{ error?: string; message?: string; image_info?: Imagem }>;
    };
  };
  try {
    const url = await urlAssinadaShopee({ cred, path: "/api/v2/media_space/upload_image" });
    const corpo = new FormData();
    corpo.append("image", p.arquivo, p.nome);
    const r = await chamar<Resposta>(url, corpo, PRAZO_ESCRITA_MS);
    const uma = r.resposta?.response?.image_info_list?.[0];
    const imagemId =
      r.resposta?.response?.image_info?.image_id || uma?.image_info?.image_id || null;
    if (r.ok && imagemId) return { imagemId, error: null };
    console.warn("Shopee foto:", r.status, r.resposta?.error || uma?.error);
    return {
      imagemId: null,
      error: r.resposta?.message || uma?.message || r.resposta?.error || `HTTP ${r.status}`,
    };
  } catch {
    return { imagemId: null, error: "sem resposta da Shopee" };
  }
}

/** Uma página de ids de anúncios num status (NORMAL = ativo, UNLIST = pausado). Até 100 por página. */
export async function buscarIdsAnunciosShopee(
  cred: CredenciaisShopee,
  p: AcessoLoja & { status: "NORMAL" | "UNLIST"; offset: number; limite: number },
): Promise<{ ids: string[]; proximo: number | null; error: string | null }> {
  const r = await lerDaLoja<{
    item?: Array<{ item_id?: number | string }>;
    has_next_page?: boolean;
    next_offset?: number;
  }>(cred, p, "/api/v2/product/get_item_list", {
    offset: String(p.offset),
    page_size: String(p.limite),
    item_status: p.status,
  });
  const ids = (r.data?.item ?? []).filter((i) => i.item_id != null).map((i) => String(i.item_id));
  const proximo = r.data?.next_offset;
  return {
    ids,
    // Só segue se andou: um next_offset repetido viraria laço sem fim.
    proximo:
      r.data?.has_next_page && typeof proximo === "number" && proximo > p.offset ? proximo : null,
    error: r.error,
  };
}

/** Detalhe de até 50 anúncios por chamada. */
export async function detalhesAnunciosShopee(
  cred: CredenciaisShopee,
  p: AcessoLoja & { ids: string[] },
): Promise<{ itens: ItemApiShopee[]; error: string | null }> {
  if (!p.ids.length) return { itens: [], error: null };
  const r = await lerDaLoja<{ item_list?: ItemApiShopee[] }>(
    cred,
    p,
    "/api/v2/product/get_item_base_info",
    { item_id_list: p.ids.slice(0, 50).join(",") },
  );
  return { itens: r.data?.item_list ?? [], error: r.error };
}

/** Variações de um anúncio. */
export async function variacoesAnuncioShopee(
  cred: CredenciaisShopee,
  p: AcessoLoja & { itemId: string },
): Promise<{ variacoes: VariacoesApiShopee | null; error: string | null }> {
  const r = await lerDaLoja<VariacoesApiShopee>(cred, p, "/api/v2/product/get_model_list", {
    item_id: p.itemId,
  });
  return { variacoes: r.data, error: r.error };
}

/** Uma página dos pedidos alterados no intervalo (segundos, no máximo 15 dias). */
export async function pedidosAlteradosShopee(
  cred: CredenciaisShopee,
  p: AcessoLoja & { de: number; ate: number; cursor: string },
): Promise<{ ids: string[]; proximo: string | null; error: string | null }> {
  const r = await lerDaLoja<{
    more?: boolean;
    next_cursor?: string;
    order_list?: Array<{ order_sn?: string }>;
  }>(cred, p, "/api/v2/order/get_order_list", {
    time_range_field: "update_time",
    time_from: String(p.de),
    time_to: String(p.ate),
    page_size: "100",
    cursor: p.cursor,
  });
  const proximo = r.data?.next_cursor;
  return {
    ids: (r.data?.order_list ?? []).map((o) => o.order_sn).filter((id): id is string => !!id),
    proximo: r.data?.more && proximo && proximo !== p.cursor ? proximo : null,
    error: r.error,
  };
}

/** Pedidos de um status criados no intervalo (até 15 dias). Lista incompleta é erro, nunca "não tem". */
export async function pedidosPorStatusShopee(
  cred: CredenciaisShopee,
  p: AcessoLoja & { status: string; de: number; ate: number },
): Promise<{ ids: string[]; error: string | null }> {
  const ids: string[] = [];
  let cursor = "";
  for (let pagina = 0; pagina < 10; pagina++) {
    const r = await lerDaLoja<{
      more?: boolean;
      next_cursor?: string;
      order_list?: Array<{ order_sn?: string }>;
    }>(cred, p, "/api/v2/order/get_order_list", {
      time_range_field: "create_time",
      time_from: String(p.de),
      time_to: String(p.ate),
      page_size: "100",
      cursor,
      order_status: p.status,
    });
    if (r.error) return { ids: [], error: r.error };
    for (const o of r.data?.order_list ?? []) if (o.order_sn) ids.push(o.order_sn);
    if (!r.data?.more) return { ids, error: null };
    if (!r.data.next_cursor || r.data.next_cursor === cursor) break;
    cursor = r.data.next_cursor;
  }
  return { ids: [], error: `lista de pedidos ${p.status} incompleta` };
}

/** Detalhe de até 50 pedidos. Só itens e pagamento: nada da compradora é pedido. */
export async function detalhesPedidosShopee(
  cred: CredenciaisShopee,
  p: AcessoLoja & { ids: string[] },
): Promise<{ pedidos: PedidoApiShopee[]; error: string | null }> {
  if (!p.ids.length) return { pedidos: [], error: null };
  const r = await lerDaLoja<{ order_list?: PedidoApiShopee[] }>(
    cred,
    p,
    "/api/v2/order/get_order_detail",
    { order_sn_list: p.ids.slice(0, 50).join(","), response_optional_fields: "item_list,pay_time" },
  );
  return { pedidos: r.data?.order_list ?? [], error: r.error };
}

/** Quanto a vendedora recebe do pedido. A Shopee informa antes de concluir, e o valor pode mudar. */
export async function repasseDoPedidoShopee(
  cred: CredenciaisShopee,
  p: AcessoLoja & { pedidoId: string },
): Promise<RepasseShopee & { error: string | null }> {
  const r = await lerDaLoja<RespostaRepasseShopee>(cred, p, "/api/v2/payment/get_escrow_detail", {
    order_sn: p.pedidoId,
  });
  return { ...repasseDaRespostaShopee(r.data), error: r.error };
}

/** Passageiro: tentar de novo resolve. Loja com estoque no galpão da Shopee (FBS) não entra. */
const LIMITE_DE_CHAMADAS = /error_(rate_limit|limit)$|^HTTP 429$/;

export type EstoqueVariacaoShopee = { modelId: string; quantidade: number };

/**
 * Manda a quantidade de até 50 variações de um anúncio (modelId "0" = sem variação).
 * É o total, não a diferença: repetir não duplica. `recusadas` traz só as que a
 * Shopee não aceitou; `error` é a chamada inteira.
 */
export async function atualizarEstoqueShopee(
  cred: CredenciaisShopee,
  p: AcessoLoja & { itemId: string; variacoes: EstoqueVariacaoShopee[] },
): Promise<{ recusadas: Map<string, string>; error: string | null; passageiro: boolean }> {
  const r = await escreverNaLoja<{
    failure_list?: Array<{ model_id?: number | string; failed_reason?: string }>;
  }>(cred, p, "/api/v2/product/update_stock", {
    item_id: Number(p.itemId),
    stock_list: p.variacoes.map((v) => ({
      model_id: Number(v.modelId),
      seller_stock: [{ stock: v.quantidade }],
    })),
  });
  const recusadas = new Map(
    (r.data?.failure_list ?? []).map((f) => [
      String(f.model_id ?? 0),
      f.failed_reason || "a Shopee recusou",
    ]),
  );
  return {
    recusadas,
    error: r.error,
    passageiro:
      (r.semResposta || LIMITE_DE_CHAMADAS.test(r.codigo ?? "")) && !/\bFBS\b/i.test(r.error ?? ""),
  };
}
