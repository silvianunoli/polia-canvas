// Cliente HTTP da Shopee (Fase 3b, VND-17), sem ler ambiente: quem chama passa
// as credenciais. Usado pelo Worker (src/lib/shopeeApi.ts) e, nas próximas
// etapas, pelas edge functions. Só fetch, que existe nos dois.
//
// O access_token vai na URL porque a Shopee exige: nunca registrar a URL em log.

import {
  tokensDaRespostaShopee,
  urlAssinadaShopee,
  type CredenciaisShopee,
  type RespostaTokenShopee,
  type TokensShopee,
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
