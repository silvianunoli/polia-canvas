// Regras puras da Shopee (Fase 3b, VND-17). Sem rede nem banco, testadas em
// src/lib/shopee.test.ts. Plano: docs/plano-fase3b-shopee.md.
//
// A assinatura e o endereço do ambiente de teste foram conferidos no sandbox em
// 22/12/2026. O que está marcado "conferir" se confirma com a loja de teste.

export type AmbienteShopee = "teste" | "producao";

const HOSTS: Record<AmbienteShopee, string> = {
  // O antigo partner.test-stable.shopeemobile.com recusa a chave deste app (error_sign).
  teste: "https://openplatform.sandbox.test-stable.shopee.sg",
  producao: "https://openplatform.shopee.com.br",
};

export const hostShopee = (ambiente: AmbienteShopee) => HOSTS[ambiente];

export type CredenciaisShopee = {
  partnerId: string;
  partnerKey: string;
  ambiente: AmbienteShopee;
};

/**
 * HMAC-SHA256 (hex) com a Partner Key sobre partner_id + caminho + timestamp.
 * Chamada de dado da loja soma o access_token e o shop_id, nessa ordem.
 */
export async function assinarShopee(p: {
  partnerId: string;
  partnerKey: string;
  path: string;
  timestamp: number;
  accessToken?: string;
  shopId?: string;
}): Promise<string> {
  const enc = new TextEncoder();
  const chave = await crypto.subtle.importKey(
    "raw",
    enc.encode(p.partnerKey),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const base = `${p.partnerId}${p.path}${p.timestamp}${p.accessToken ?? ""}${p.shopId ?? ""}`;
  const bytes = new Uint8Array(await crypto.subtle.sign("HMAC", chave, enc.encode(base)));
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Endereço completo e assinado de uma chamada. */
export async function urlAssinadaShopee(p: {
  cred: CredenciaisShopee;
  path: string;
  query?: Record<string, string>;
  loja?: { accessToken: string; shopId: string };
  agora?: Date;
}): Promise<string> {
  const timestamp = Math.floor((p.agora ?? new Date()).getTime() / 1000);
  const sign = await assinarShopee({ ...p.cred, path: p.path, timestamp, ...p.loja });
  const q = new URLSearchParams({
    ...p.query,
    partner_id: p.cred.partnerId,
    timestamp: String(timestamp),
    sign,
    ...(p.loja ? { access_token: p.loja.accessToken, shop_id: p.loja.shopId } : {}),
  });
  return `${hostShopee(p.cred.ambiente)}${p.path}?${q.toString()}`;
}

// ── Autorização ───────────────────────────────────────────────────────────

/**
 * Link que a vendedora abre para autorizar (vale 5 minutos). A Shopee não tem
 * parâmetro state: ele vai dentro da URL de volta, e ela devolve a URL com code
 * e shop_id somados.
 */
export function urlDeAutorizacaoShopee(p: {
  cred: CredenciaisShopee;
  redirectUri: string;
  state: string;
  agora?: Date;
}): Promise<string> {
  const volta = new URL(p.redirectUri);
  volta.searchParams.set("state", p.state);
  return urlAssinadaShopee({
    cred: p.cred,
    path: "/api/v2/shop/auth_partner",
    query: { redirect: volta.toString() },
    agora: p.agora,
  });
}

export interface RetornoShopee {
  code?: string;
  state?: string;
  shopId?: string;
  /** Voltou com a conta principal (várias lojas) no lugar de uma loja. */
  contaPrincipal?: boolean;
}

/**
 * Lê a volta da autorização. O roteador transforma número em number (o shop_id
 * chega assim). Se a Shopee somar os dados com um segundo "?" (conferir), eles
 * vêm grudados no state: separa.
 */
export function lerRetornoShopee(search: Record<string, unknown>): RetornoShopee {
  const texto = (v: unknown) =>
    typeof v === "string" && v ? v : typeof v === "number" ? String(v) : undefined;
  let state = texto(search.state);
  let extra = new URLSearchParams();
  const corte = state?.indexOf("?") ?? -1;
  if (state && corte >= 0) {
    extra = new URLSearchParams(state.slice(corte + 1));
    state = state.slice(0, corte);
  }
  const pegar = (nome: string) => texto(search[nome]) ?? extra.get(nome) ?? undefined;
  const shopId = pegar("shop_id");
  return {
    code: pegar("code"),
    state,
    shopId,
    ...(!shopId && pegar("main_account_id") ? { contaPrincipal: true } : {}),
  };
}

/** Resposta de /auth/token/get e /auth/access_token/get. Tudo opcional: a API muda. */
export interface RespostaTokenShopee {
  access_token?: string;
  refresh_token?: string;
  expire_in?: number;
  error?: string;
  message?: string;
}

export interface TokensShopee {
  accessToken: string;
  refreshToken: string;
  accessExpiraEm: string;
  refreshExpiraEm: string;
}

const DIA_MS = 24 * 3600 * 1000;

/** Acesso vale 4 horas (expire_in em segundos). O de renovação vale 30 dias e não vem com validade. */
export function tokensDaRespostaShopee(
  r: RespostaTokenShopee,
  agora: Date = new Date(),
): TokensShopee | null {
  if (r.error || !r.access_token || !r.refresh_token) return null;
  const segundos = typeof r.expire_in === "number" && r.expire_in > 0 ? r.expire_in : 4 * 3600;
  return {
    accessToken: r.access_token,
    refreshToken: r.refresh_token,
    accessExpiraEm: new Date(agora.getTime() + segundos * 1000).toISOString(),
    refreshExpiraEm: new Date(agora.getTime() + 30 * DIA_MS).toISOString(),
  };
}
