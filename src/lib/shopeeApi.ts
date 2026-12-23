// Cliente Shopee (autorização + API) — roda só no servidor.
// Requer SHOPEE_PARTNER_ID / _PARTNER_KEY / _REDIRECT_URI no ambiente: .env em
// dev, secret do Worker em prod. A key NUNCA tem prefixo VITE_.
// Regras puras (assinatura, volta da autorização) em supabase/functions/_shared/shopee.ts.

import {
  urlDeAutorizacaoShopee,
  type CredenciaisShopee,
} from "../../supabase/functions/_shared/shopee.ts";
import {
  buscarIdsAnunciosShopee,
  detalhesAnunciosShopee,
  enviarFotoShopee,
  escreverNaLoja,
  lerDaLoja,
  lerLojaShopee,
  renovarTokensShopee,
  trocarCodigoShopee,
  variacoesAnuncioShopee,
} from "../../supabase/functions/_shared/shopeeCliente.ts";

const SEM_CONFIG = "A integração com a Shopee ainda não está configurada.";

function credenciais(): (CredenciaisShopee & { redirectUri: string }) | null {
  const partnerId = process.env.SHOPEE_PARTNER_ID?.trim();
  const partnerKey = process.env.SHOPEE_PARTNER_KEY?.trim();
  const redirectUri = process.env.SHOPEE_REDIRECT_URI?.trim();
  if (!partnerId || !partnerKey || !redirectUri) return null;
  // Teste até a Shopee liberar o app (Go Live): aí entram o par de chaves de
  // produção e SHOPEE_AMBIENTE=producao, juntos.
  const ambiente = process.env.SHOPEE_AMBIENTE === "producao" ? "producao" : "teste";
  return { partnerId, partnerKey, redirectUri, ambiente };
}

/** Só o booleano sai daqui: a tela esconde a Shopee quando faltar variável. */
export function shopeeConfigurada(): boolean {
  return credenciais() !== null;
}

// oi.silvianunoli+teste2 (loja de teste) e Mundo de Aimer (loja de verdade, só
// depois do Go Live).
const CONTAS_TESTE = [
  "05099e07-0501-46b3-86ac-8d884894f703",
  "6ac87988-fdf7-4c2f-92b0-03a707f23218",
];

/** Até a loja real passar no teste, só as contas acima conectam. SHOPEE_ABERTA=1 abre para o Pro. */
export function shopeeAbertaPara(userId: string): boolean {
  return process.env.SHOPEE_ABERTA === "1" || CONTAS_TESTE.includes(userId);
}

export async function montarUrlAutorizacao(
  state: string,
): Promise<{ url: string | null; error: string | null }> {
  const cred = credenciais();
  if (!cred) return { url: null, error: SEM_CONFIG };
  return {
    url: await urlDeAutorizacaoShopee({ cred, redirectUri: cred.redirectUri, state }),
    error: null,
  };
}

export async function trocarCodigoPorTokens(p: { code: string; shopId: string }) {
  const cred = credenciais();
  return cred ? trocarCodigoShopee(cred, p) : { tokens: null, error: SEM_CONFIG };
}

export async function lerLoja(p: { accessToken: string; shopId: string }) {
  const cred = credenciais();
  return cred ? lerLojaShopee(cred, p) : { loja: null, error: SEM_CONFIG };
}

/** Só por dentro da trava de shopeeAcesso.server.ts: o token de renovação troca a cada uso. */
export async function renovarTokens(p: { refreshToken: string; shopId: string }) {
  const cred = credenciais();
  return cred ? renovarTokensShopee(cred, p) : { tokens: null, recusado: false };
}

type SemCred<F> = F extends (cred: CredenciaisShopee, p: infer P) => unknown ? P : never;

export async function buscarIdsAnuncios(p: SemCred<typeof buscarIdsAnunciosShopee>) {
  const cred = credenciais();
  return cred
    ? buscarIdsAnunciosShopee(cred, p)
    : { ids: [] as string[], proximo: null, error: SEM_CONFIG };
}

export async function detalhesAnuncios(p: SemCred<typeof detalhesAnunciosShopee>) {
  const cred = credenciais();
  return cred ? detalhesAnunciosShopee(cred, p) : { itens: [], error: SEM_CONFIG };
}

export async function variacoesAnuncio(p: SemCred<typeof variacoesAnuncioShopee>) {
  const cred = credenciais();
  return cred ? variacoesAnuncioShopee(cred, p) : { variacoes: null, error: SEM_CONFIG };
}

type Loja = { accessToken: string; shopId: string };

/** GET e POST de dado da loja, com a credencial do ambiente. */
export async function lerShopee<T>(loja: Loja, path: string, query: Record<string, string> = {}) {
  const cred = credenciais();
  return cred ? lerDaLoja<T>(cred, loja, path, query) : { data: null, error: SEM_CONFIG };
}

export async function escreverShopee<T>(loja: Loja, path: string, corpo: unknown) {
  const cred = credenciais();
  return cred
    ? escreverNaLoja<T>(cred, loja, path, corpo)
    : { data: null, error: SEM_CONFIG, semResposta: false };
}

export async function enviarFoto(p: SemCred<typeof enviarFotoShopee>) {
  const cred = credenciais();
  return cred ? enviarFotoShopee(cred, p) : { imagemId: null, error: SEM_CONFIG };
}

/** Lista de produtos na Central do Vendedor, da loja de teste ou da de verdade. */
export function centralDoVendedor(): string {
  return credenciais()?.ambiente === "producao"
    ? "https://seller.shopee.com.br/portal/product/list/all"
    : "https://seller.sandbox.test-stable.shopee.com.br/portal/product/list/all";
}
