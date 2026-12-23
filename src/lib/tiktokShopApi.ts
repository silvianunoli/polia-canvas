// Cliente TikTok Shop (OAuth + Open API) — roda só no servidor.
// Requer TIKTOK_SHOP_APP_KEY / _APP_SECRET / _REDIRECT_URI no ambiente:
// .env em dev, secret do Worker em prod. O secret NUNCA tem prefixo VITE_.
// Regras puras (assinatura, status, vínculo) em supabase/functions/_shared/tiktokShop.ts.

import {
  urlDeAutorizacao,
  type ProdutoApiTiktok,
} from "../../supabase/functions/_shared/tiktokShop.ts";
import {
  chamarApiTiktok,
  detalheProdutoTiktok,
  pedirTokenTiktok,
  type TokensTiktok,
} from "../../supabase/functions/_shared/tiktokShopCliente.ts";
import {
  atributosObrigatorios,
  depositoDeVenda,
  type CategoriaApi,
  type corpoDoRascunho,
} from "./tiktokShopPublicar";

// Id do app "Pólia One" no Partner Center (App & Service). Não é segredo: vai na
// URL de autorização que a vendedora abre.
const SERVICE_ID = "7699576083930793735";

function credenciais() {
  const appKey = process.env.TIKTOK_SHOP_APP_KEY;
  const appSecret = process.env.TIKTOK_SHOP_APP_SECRET;
  const redirectUri = process.env.TIKTOK_SHOP_REDIRECT_URI;
  if (!appKey || !appSecret || !redirectUri) return null;
  return { appKey, appSecret, redirectUri };
}

/** Só o booleano sai daqui: a tela esconde o TikTok Shop quando faltar variável. */
export function tiktokConfigurado(): boolean {
  return credenciais() !== null;
}

// oi@usepolia.com.br (teste da Sil), a conta que o TikTok usa na avaliação do app e a
// Mundo de Aimer (teste com loja de verdade, VND-42).
const CONTAS_TESTE = [
  "1aa18965-2aed-4c38-a827-f829b0c0f760",
  "05099e07-0501-46b3-86ac-8d884894f703",
  "6ac87988-fdf7-4c2f-92b0-03a707f23218",
];

/**
 * Até o TikTok aprovar o app e a loja real passar no teste (VND-42), só as contas
 * de teste conectam. TIKTOK_SHOP_ABERTO=1 abre para o Pro.
 */
export function tiktokAbertoPara(userId: string): boolean {
  return process.env.TIKTOK_SHOP_ABERTO === "1" || CONTAS_TESTE.includes(userId);
}

export function montarUrlAutorizacao(state: string): { url: string | null; error: string | null } {
  if (!credenciais()) return { url: null, error: SEM_CONFIG };
  return { url: urlDeAutorizacao(SERVICE_ID, state), error: null };
}

export type { TokensTiktok };

const SEM_CONFIG = "A integração com o TikTok Shop ainda não está configurada.";

export const trocarCodigoPorTokens = async (code: string) => {
  const cred = credenciais();
  return cred
    ? pedirTokenTiktok(cred, "authorized_code", code)
    : { tokens: null, error: SEM_CONFIG };
};
export const renovarTokens = async (refreshToken: string) => {
  const cred = credenciais();
  return cred
    ? pedirTokenTiktok(cred, "refresh_token", refreshToken)
    : { tokens: null, error: SEM_CONFIG };
};

/** Chamada assinada à Open API. `shopCipher` vai em toda chamada de dado da loja. */
export async function chamarApi<T>(p: Parameters<typeof chamarApiTiktok>[1]) {
  const cred = credenciais();
  if (!cred) return { data: null as T | null, error: SEM_CONFIG };
  return chamarApiTiktok<T>(cred, p);
}

export type LojaTiktok = { id: string; name: string; region: string; cipher: string };

export async function lojasAutorizadas(accessToken: string) {
  const r = await chamarApi<{ shops?: LojaTiktok[] }>({
    metodo: "GET",
    path: "/authorization/202309/shops",
    accessToken,
  });
  return { lojas: r.data?.shops ?? [], error: r.error };
}

/** Uma página de produtos ativos da loja (Search Products 202502, até 100 por página). */
export async function buscarProdutos(p: {
  accessToken: string;
  shopCipher: string;
  pageToken?: string;
}) {
  const r = await chamarApi<{ products?: ProdutoApiTiktok[]; next_page_token?: string }>({
    metodo: "POST",
    path: "/product/202502/products/search",
    accessToken: p.accessToken,
    shopCipher: p.shopCipher,
    query: { page_size: "100", ...(p.pageToken ? { page_token: p.pageToken } : {}) },
    corpo: { status: "ACTIVATE" },
  });
  return {
    produtos: r.data?.products ?? [],
    proximaPagina: r.data?.next_page_token || null,
    error: r.error,
  };
}

/** Get Product: traz o nome de cada variação (sales_attributes) que a busca às vezes não traz. */
export async function detalheProduto(p: {
  accessToken: string;
  shopCipher: string;
  produtoId: string;
}) {
  const cred = credenciais();
  if (!cred) return { produto: null, error: SEM_CONFIG };
  return detalheProdutoTiktok(cred, p);
}

// ── Enviar produto como rascunho (Fase 7, VND-09) ─────────────────────────

type AcessoDaLoja = { accessToken: string; shopCipher: string };

/** Sobe uma foto e devolve o `uri` que vai no produto. Este endpoint não usa shop_cipher. */
export async function enviarImagem(p: { accessToken: string; arquivo: Blob; nome: string }) {
  const formulario = new FormData();
  formulario.append("data", p.arquivo, p.nome);
  formulario.append("use_case", "MAIN_IMAGE");
  const r = await chamarApi<{ uri?: string }>({
    metodo: "POST",
    path: "/product/202309/images/upload",
    accessToken: p.accessToken,
    formulario,
  });
  return { uri: r.data?.uri ?? null, error: r.error };
}

export type CategoriaSugerida = { id: string; nome: string };

/** Categoria que o TikTok sugere pelo título e pela descrição. */
export async function recomendarCategoria(
  p: AcessoDaLoja & { titulo: string; descricaoHtml: string },
) {
  const r = await chamarApi<{
    categories?: Array<{ id?: string; name?: string; level?: number }>;
    leaf_category_id?: string;
  }>({
    metodo: "POST",
    path: "/product/202309/categories/recommend",
    accessToken: p.accessToken,
    shopCipher: p.shopCipher,
    corpo: {
      product_title: p.titulo,
      ...(p.descricaoHtml ? { description: p.descricaoHtml } : {}),
      locale: "pt-BR",
    },
  });
  const id = r.data?.leaf_category_id;
  const nome = [...(r.data?.categories ?? [])]
    .sort((a, b) => (a.level ?? 0) - (b.level ?? 0))
    .map((c) => c.name)
    .filter(Boolean)
    .join(" > ");
  return { categoria: id ? { id, nome: nome || id } : null, error: r.error };
}

export async function atributosDaCategoria(p: AcessoDaLoja & { categoriaId: string }) {
  const r = await chamarApi<{ attributes?: Parameters<typeof atributosObrigatorios>[0] }>({
    metodo: "GET",
    path: `/product/202309/categories/${encodeURIComponent(p.categoriaId)}/attributes`,
    accessToken: p.accessToken,
    shopCipher: p.shopCipher,
    query: { locale: "pt-BR" },
  });
  return { atributos: atributosObrigatorios(r.data?.attributes ?? []), error: r.error };
}

export async function listarDepositos(p: AcessoDaLoja) {
  const r = await chamarApi<{ warehouses?: Parameters<typeof depositoDeVenda>[0] }>({
    metodo: "GET",
    path: "/logistics/202309/warehouses",
    accessToken: p.accessToken,
    shopCipher: p.shopCipher,
  });
  return { depositoId: depositoDeVenda(r.data?.warehouses ?? []), error: r.error };
}

export async function criarRascunho(
  p: AcessoDaLoja & { corpo: ReturnType<typeof corpoDoRascunho> },
) {
  const r = await chamarApi<{
    product_id?: string;
    skus?: Array<{ id?: string; seller_sku?: string; sales_attributes?: unknown }>;
  }>({
    metodo: "POST",
    path: "/product/202309/products",
    accessToken: p.accessToken,
    shopCipher: p.shopCipher,
    corpo: p.corpo,
  });
  return { produtoId: r.data?.product_id ?? null, skus: r.data?.skus ?? [], error: r.error };
}

/** Partial Edit: só os campos enviados mudam. */
export async function atualizarAnuncio(p: AcessoDaLoja & { produtoId: string; corpo: unknown }) {
  const r = await chamarApi<unknown>({
    metodo: "POST",
    path: `/product/202309/products/${encodeURIComponent(p.produtoId)}/partial_edit`,
    accessToken: p.accessToken,
    shopCipher: p.shopCipher,
    corpo: p.corpo,
  });
  return { error: r.error };
}

/** Preço de anúncio no ar (o TikTok não aceita este caminho para rascunho). */
export async function atualizarPreco(p: AcessoDaLoja & { produtoId: string; corpo: unknown }) {
  const r = await chamarApi<unknown>({
    metodo: "POST",
    path: `/product/202309/products/${encodeURIComponent(p.produtoId)}/prices/update`,
    accessToken: p.accessToken,
    shopCipher: p.shopCipher,
    corpo: p.corpo,
  });
  return { error: r.error };
}

/** A árvore inteira de categorias da loja, em português. */
export async function listarCategorias(p: AcessoDaLoja) {
  const r = await chamarApi<{ categories?: CategoriaApi[] }>({
    metodo: "GET",
    path: "/product/202309/categories",
    accessToken: p.accessToken,
    shopCipher: p.shopCipher,
    query: { locale: "pt-BR" },
  });
  return { arvore: r.data?.categories ?? [], error: r.error };
}
