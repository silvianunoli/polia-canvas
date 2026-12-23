// Cliente HTTP da Shopee (Fase 3b, VND-17), sem ler ambiente: quem chama passa
// as credenciais. Usado pelo Worker (src/lib/shopeeApi.ts) e, nas próximas
// etapas, pelas edge functions. Só fetch, que existe nos dois.
//
// O access_token vai na URL porque a Shopee exige: nunca registrar a URL em log.

import {
  renovacaoRecusadaShopee,
  tokensDaRespostaShopee,
  urlAssinadaShopee,
  type CredenciaisShopee,
  type ItemApiShopee,
  type RespostaTokenShopee,
  type TokensShopee,
  type VariacoesApiShopee,
} from "./shopee.ts";

export const PRAZO_CHAMADA_MS = 10_000;

type Envelope = { error?: string; message?: string };

async function chamar<T extends Envelope>(url: string, corpo?: unknown) {
  const res = await fetch(url, {
    method: corpo === undefined ? "GET" : "POST",
    headers: {
      accept: "application/json",
      ...(corpo === undefined ? {} : { "content-type": "application/json" }),
    },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
    signal: AbortSignal.timeout(PRAZO_CHAMADA_MS),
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
async function lerDaLoja<T>(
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
