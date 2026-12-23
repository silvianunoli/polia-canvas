// Cliente Mercado Livre (OAuth + API) — roda só no servidor.
// Requer MERCADO_LIVRE_CLIENT_ID / _CLIENT_SECRET / _REDIRECT_URI no ambiente:
// .env em dev, secret do Worker em prod. O secret NUNCA tem prefixo VITE_.
// Regras puras (PKCE, status, aviso) em supabase/functions/_shared/mercadoLivre.ts.

import { desafioPkce, urlDeAutorizacao } from "../../supabase/functions/_shared/mercadoLivre.ts";
import {
  buscarIdsAnunciosMl,
  chamarApiMl,
  detalhesAnunciosMl,
  lerVendedoraMl,
  pedirTokenMl,
  revogarAutorizacaoMl,
} from "../../supabase/functions/_shared/mercadoLivreCliente.ts";
import type { AnuncioCompletoMl } from "./mercadoLivreImportar";
import type { AtributoApiMl } from "./mercadoLivrePublicar";

function credenciais() {
  const clientId = process.env.MERCADO_LIVRE_CLIENT_ID;
  const clientSecret = process.env.MERCADO_LIVRE_CLIENT_SECRET;
  const redirectUri = process.env.MERCADO_LIVRE_REDIRECT_URI;
  if (!clientId || !clientSecret || !redirectUri) return null;
  return { clientId, clientSecret, redirectUri };
}

const SEM_CONFIG = "A integração com o Mercado Livre ainda não está configurada.";

/** Só o booleano sai daqui: a tela esconde o Mercado Livre quando faltar variável. */
export function mercadoLivreConfigurado(): boolean {
  return credenciais() !== null;
}

export async function montarUrlAutorizacao(
  state: string,
  verificador: string,
): Promise<{ url: string | null; error: string | null }> {
  const cred = credenciais();
  if (!cred) return { url: null, error: SEM_CONFIG };
  return {
    url: urlDeAutorizacao({
      clientId: cred.clientId,
      redirectUri: cred.redirectUri,
      state,
      desafio: await desafioPkce(verificador),
    }),
    error: null,
  };
}

export async function trocarCodigoPorTokens(code: string, verificador: string) {
  const cred = credenciais();
  if (!cred) return { tokens: null, error: SEM_CONFIG, recusado: false };
  return pedirTokenMl(cred, {
    grant: "authorization_code",
    code,
    verificador,
    redirectUri: cred.redirectUri,
  });
}

/** Uso único: quem chama grava o par novo antes de qualquer outra coisa. */
export async function renovarTokens(refreshToken: string) {
  const cred = credenciais();
  if (!cred) return { tokens: null, error: SEM_CONFIG, recusado: false };
  return pedirTokenMl(cred, { grant: "refresh_token", refreshToken });
}

export const lerVendedora = lerVendedoraMl;

/** Anúncios ativos da vendedora, uma página de ids. */
export const buscarIdsAnuncios = buscarIdsAnunciosMl;
/** Detalhe de até 20 anúncios por chamada, com as variações. */
export const detalhesAnuncios = detalhesAnunciosMl;

/** Tira a autorização do app na conta dela (melhor esforço, ao desconectar). */
export async function revogarAutorizacao(accessToken: string, vendedoraId: string) {
  const cred = credenciais();
  if (!cred) return { error: SEM_CONFIG };
  return revogarAutorizacaoMl({ accessToken, vendedoraId, appId: cred.clientId });
}

/** Anúncio com fotos e ficha, para completar o cadastro na Pólia. */
export async function anuncioCompleto(p: { accessToken: string; itemId: string }) {
  const r = await chamarApiMl<AnuncioCompletoMl>({
    path: `/items/${encodeURIComponent(p.itemId)}`,
    accessToken: p.accessToken,
    query: { include_attributes: "all" },
  });
  return { anuncio: r.data?.id ? r.data : null, error: r.error };
}

/** Descrição em texto puro. Anúncio sem descrição responde 404: volta vazia. */
export async function descricaoDoAnuncio(p: { accessToken: string; itemId: string }) {
  const r = await chamarApiMl<{ plain_text?: string }>({
    path: `/items/${encodeURIComponent(p.itemId)}/description`,
    accessToken: p.accessToken,
  });
  return { texto: r.data?.plain_text?.trim() ?? "" };
}

export type CategoriaMl = { id: string; nome: string };

/** Categorias que o Mercado Livre sugere para um texto, da mais provável para a menos. */
export async function sugerirCategorias(p: { accessToken: string; texto: string }) {
  const r = await chamarApiMl<
    Array<{ category_id?: string; category_name?: string; domain_name?: string }>
  >({
    path: "/sites/MLB/domain_discovery/search",
    accessToken: p.accessToken,
    query: { q: p.texto, limit: "8" },
  });
  const vistas = new Map<string, CategoriaMl>();
  for (const c of Array.isArray(r.data) ? r.data : [])
    if (c.category_id && /^MLB\d+$/.test(c.category_id) && !vistas.has(c.category_id)) {
      const nomes = [c.domain_name, c.category_name].filter((n): n is string => !!n);
      vistas.set(c.category_id, { id: c.category_id, nome: [...new Set(nomes)].join(" > ") });
    }
  return { categorias: [...vistas.values()], error: r.error };
}

export async function atributosDaCategoria(p: { accessToken: string; categoriaId: string }) {
  const r = await chamarApiMl<AtributoApiMl[]>({
    path: `/categories/${encodeURIComponent(p.categoriaId)}/attributes`,
    accessToken: p.accessToken,
  });
  return Array.isArray(r.data)
    ? { atributos: r.data, error: null }
    : { atributos: [], error: r.error ?? "resposta inesperada" };
}

/** Tarifa de venda estimada para o preço; null quando o Mercado Livre não informa. */
export async function tarifaEstimada(p: {
  accessToken: string;
  categoriaId: string;
  tipo: string;
  preco: number;
}): Promise<number | null> {
  type Linha = { listing_type_id?: string; sale_fee_amount?: number };
  const r = await chamarApiMl<Linha | Linha[]>({
    path: "/sites/MLB/listing_prices",
    accessToken: p.accessToken,
    query: { price: String(p.preco), category_id: p.categoriaId, listing_type_id: p.tipo },
  });
  const linha = Array.isArray(r.data) ? r.data.find((l) => l.listing_type_id === p.tipo) : r.data;
  return typeof linha?.sale_fee_amount === "number" ? linha.sale_fee_amount : null;
}

/** Conta no modelo novo (User Products): o anúncio leva family_name, sem título. */
export async function contaUsaFamilia(accessToken: string): Promise<boolean> {
  const r = await chamarApiMl<{ tags?: string[] }>({ path: "/users/me", accessToken });
  return !!r.data?.tags?.includes("user_product_seller");
}

/** Anúncios da vendedora com um código (SELLER_SKU), em qualquer status. */
export async function anunciosComCodigo(p: {
  accessToken: string;
  vendedoraId: string;
  codigo: string;
}) {
  const r = await chamarApiMl<{ results?: string[] }>({
    path: `/users/${encodeURIComponent(p.vendedoraId)}/items/search`,
    accessToken: p.accessToken,
    query: { seller_sku: p.codigo, limit: "20" },
  });
  return { ids: r.data?.results ?? [], error: r.error };
}

/** Confere o anúncio sem criar nada (204 quando está certo). */
export async function validarAnuncio(p: { accessToken: string; corpo: unknown }) {
  const r = await chamarApiMl<unknown>({ metodo: "POST", path: "/items/validate", ...p });
  return { ok: r.error === null, error: r.error, causas: r.causas };
}

export async function criarAnuncio(p: { accessToken: string; corpo: unknown }) {
  const r = await chamarApiMl<{ id?: string; permalink?: string }>({
    metodo: "POST",
    path: "/items",
    ...p,
  });
  return {
    id: r.data?.id ?? null,
    link: r.data?.permalink ?? null,
    status: r.status,
    error: r.error,
    causas: r.causas,
  };
}

/** Pausa e confirma pela resposta: 200 sem "paused" não conta como pausado. */
export async function pausarAnuncio(p: { accessToken: string; itemId: string }) {
  const r = await chamarApiMl<{ status?: string }>({
    metodo: "PUT",
    path: `/items/${encodeURIComponent(p.itemId)}`,
    accessToken: p.accessToken,
    corpo: { status: "paused" },
  });
  return { pausado: r.data?.status === "paused", error: r.error };
}

export async function gravarDescricao(p: { accessToken: string; itemId: string; texto: string }) {
  const r = await chamarApiMl<unknown>({
    metodo: "POST",
    path: `/items/${encodeURIComponent(p.itemId)}/description`,
    accessToken: p.accessToken,
    corpo: { plain_text: p.texto },
  });
  return { error: r.error };
}
