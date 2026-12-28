// Regras puras da Shopee (Fase 3b, VND-17). Sem rede nem banco, testadas em
// src/lib/shopee.test.ts. Plano: docs/plano-fase3b-shopee.md.
//
// A assinatura e o endereço do ambiente de teste foram conferidos no sandbox em
// 22/12/2026. O que está marcado "conferir" se confirma com a loja de teste.

import {
  diaEmBrasilia,
  type AnuncioLinha,
  type ItemVendaCanal,
  type StatusVendaCanal,
} from "./canais.ts";
import type { CanalComTrava } from "./mercadoLivreAcesso.ts";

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

async function hmacHex(chaveTexto: string, texto: string): Promise<string> {
  const enc = new TextEncoder();
  const chave = await crypto.subtle.importKey(
    "raw",
    enc.encode(chaveTexto),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const bytes = new Uint8Array(await crypto.subtle.sign("HMAC", chave, enc.encode(texto)));
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * HMAC-SHA256 (hex) com a Partner Key sobre partner_id + caminho + timestamp.
 * Chamada de dado da loja soma o access_token e o shop_id, nessa ordem.
 */
export function assinarShopee(p: {
  partnerId: string;
  partnerKey: string;
  path: string;
  timestamp: number;
  accessToken?: string;
  shopId?: string;
}): Promise<string> {
  const base = `${p.partnerId}${p.path}${p.timestamp}${p.accessToken ?? ""}${p.shopId ?? ""}`;
  return hmacHex(p.partnerKey, base);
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

/** A trava da renovação, igual no Worker e no shopee-sync (ADR-003). */
export const CANAL_SHOPEE: CanalComTrava = {
  chave: (conexaoId) => `shopee_token:${conexaoId}`,
  reconectar: "A autorização da Shopee venceu. Conecta de novo.",
  ocupado: "A Shopee está renovando o acesso. Tenta de novo em instantes.",
  semResposta: "A Pólia One não conseguiu falar com a Shopee agora.",
};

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

/**
 * A autorização da loja caiu de vez, ou é outra coisa? Chave do app vencida
 * (180 dias), assinatura recusada e instabilidade NÃO podem derrubar a conexão.
 * O código exato se confirma no primeiro caso real (conferir).
 */
export function renovacaoRecusadaShopee(r: { error?: string; message?: string } | null): boolean {
  if (!r?.error) return false;
  return r.error === "error_auth" || /refresh_?\s?token/i.test(`${r.error} ${r.message ?? ""}`);
}

// ── Anúncios ──────────────────────────────────────────────────────────────

type PrecoShopee = Array<{ current_price?: number; original_price?: number }>;
type EstoqueShopee = { summary_info?: { total_available_stock?: number } };

/** Item do get_item_base_info. Tudo opcional: a API muda. */
export interface ItemApiShopee {
  item_id?: number | string;
  item_name?: string;
  item_sku?: string;
  item_status?: string;
  has_model?: boolean;
  /** Texto puro. Vazio quando a descrição é do tipo com fotos (description_info). */
  description?: string;
  description_info?: {
    extended_description?: { field_list?: Array<{ field_type?: string; text?: string }> };
  };
  /** Quilos, em texto ("0.2"). */
  weight?: string | number;
  /** Centímetros. */
  dimension?: { package_height?: number; package_length?: number; package_width?: number };
  image?: { image_url_list?: string[] };
  /** Vazio quando o item tem variações: o preço vem em cada uma. */
  price_info?: PrecoShopee;
  stock_info_v2?: EstoqueShopee;
}

/** Resposta do get_model_list: as variações de um item. */
export interface VariacoesApiShopee {
  tier_variation?: Array<{ name?: string; option_list?: Array<{ option?: string }> }>;
  model?: Array<{
    model_id?: number | string;
    /** Posição da opção em cada tier_variation (ex.: cor 0, tamanho 2). */
    tier_index?: number[];
    model_sku?: string;
    price_info?: PrecoShopee;
    stock_info_v2?: EstoqueShopee;
  }>;
}

/** Chave do vínculo, a mesma que o pedido usa. O pedido manda model_id 0 em item sem variação. */
export function skuExternoShopee(
  itemId: number | string,
  modelId: number | string | null | undefined,
): string {
  const variacao = modelId == null || modelId === "" ? "0" : String(modelId);
  return variacao === "0" ? String(itemId) : `${itemId}:${variacao}`;
}

const preco = (p: PrecoShopee | undefined): number | null => {
  // O preço cheio: o de promoção é passageiro, e é o cheio que a Pólia atualiza.
  const v = p?.[0]?.original_price ?? p?.[0]?.current_price;
  return typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null;
};
const quantidade = (e: EstoqueShopee | undefined): number => {
  const v = e?.summary_info?.total_available_stock;
  return typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0;
};
const codigo = (...opcoes: Array<string | undefined>): string | null =>
  opcoes
    .map((c) => c?.trim())
    .find((c) => !!c)
    ?.slice(0, 60) ?? null;

/** Um item vira uma linha por variação; sem variação, uma linha só. */
export function anunciosDoItemShopee(
  item: ItemApiShopee,
  variacoes: VariacoesApiShopee | null,
): AnuncioLinha[] {
  if (item.item_id == null) return [];
  const base = {
    produtoExternoId: String(item.item_id),
    titulo: item.item_name?.trim().slice(0, 200) || "Anúncio sem título",
    status: item.item_status ?? null,
  };
  const modelos = (variacoes?.model ?? []).filter((m) => m.model_id != null);
  if (!modelos.length)
    return [
      {
        ...base,
        skuExternoId: skuExternoShopee(item.item_id, null),
        codigo: codigo(item.item_sku),
        variacao: null,
        preco: preco(item.price_info),
        quantidade: quantidade(item.stock_info_v2),
      },
    ];
  return modelos.map((m) => {
    const nomes = (m.tier_index ?? [])
      .map((opcao, nivel) =>
        variacoes?.tier_variation?.[nivel]?.option_list?.[opcao]?.option?.trim(),
      )
      .filter((n): n is string => !!n);
    return {
      ...base,
      skuExternoId: skuExternoShopee(item.item_id!, m.model_id),
      // O código do item inteiro não serve de código da variação: ligaria todas ao mesmo produto.
      codigo: codigo(m.model_sku),
      variacao: nomes.length ? nomes.join(" / ").slice(0, 80) : null,
      preco: preco(m.price_info),
      quantidade: quantidade(m.stock_info_v2),
    };
  });
}

// ── Aviso de pedido (Push) ────────────────────────────────────────────────

/**
 * O aviso vem assinado no cabeçalho Authorization: HMAC-SHA256 de
 * `{endereço cadastrado}|{corpo cru}`, em hex. O endereço é o que está no Console,
 * não o que o servidor enxerga: por dentro do Supabase ele chega diferente.
 */
export async function avisoAutenticoShopee(p: {
  chave: string;
  url: string;
  corpoCru: string;
  assinatura: string | null;
}): Promise<boolean> {
  const recebida = p.assinatura?.trim().toLowerCase();
  if (!recebida || !p.chave) return false;
  const esperada = await hmacHex(p.chave, `${p.url}|${p.corpoCru}`);
  if (recebida.length !== esperada.length) return false;
  let dif = 0;
  for (let i = 0; i < esperada.length; i++) dif |= esperada.charCodeAt(i) ^ recebida.charCodeAt(i);
  return dif === 0;
}

/** Mudança de status de pedido (code 3). Qualquer outro aviso é ignorado. */
export function pedidoDoAvisoShopee(corpo: unknown): { shopId: string; pedidoId: string } | null {
  if (!corpo || typeof corpo !== "object") return null;
  const c = corpo as { code?: unknown; shop_id?: unknown; data?: { ordersn?: unknown } | null };
  if (c.code !== 3) return null;
  const shopId = c.shop_id == null ? "" : String(c.shop_id);
  const pedidoId = typeof c.data?.ordersn === "string" ? c.data.ordersn : "";
  return /^\d{1,20}$/.test(shopId) && PEDIDO_VALIDO.test(pedidoId) ? { shopId, pedidoId } : null;
}

/** O número vai dentro de uma lista separada por vírgula: só letra e número passam. */
const PEDIDO_VALIDO = /^[A-Za-z0-9]{1,64}$/;

// ── Pedido → venda ────────────────────────────────────────────────────────

/** Item do get_order_detail. Só o que a venda usa: nada da compradora. */
export interface ItemPedidoShopee {
  item_id?: number | string;
  item_name?: string;
  model_id?: number | string;
  model_name?: string;
  model_quantity_purchased?: number;
  cancelled_qty?: number | null;
  model_original_price?: number;
  model_discounted_price?: number;
}

export interface PedidoApiShopee {
  order_sn?: string;
  order_status?: string;
  /** Segundos. */
  create_time?: number;
  pay_time?: number | null;
  item_list?: ItemPedidoShopee[];
}

const PAGO = new Set([
  // Pago, esperando a vendedora mandar a nota fiscal (só no Brasil).
  "INVOICE_PENDING",
  "READY_TO_SHIP",
  "PROCESSED",
  "RETRY_SHIP",
  "SHIPPED",
  "TO_CONFIRM_RECEIVE",
  "COMPLETED",
]);

/**
 * Pago vira venda "a receber": a Shopee só repassa depois da entrega. UNPAID não
 * entra. IN_CANCEL (pediu para cancelar) e TO_RETURN não mexem em nada: quando a
 * Shopee decidir, o pedido muda de status e avisa de novo.
 */
export function statusVendaShopee(status: string | null | undefined): StatusVendaCanal {
  if (status === "CANCELLED") return "cancelada";
  return status && PAGO.has(status) ? "a_receber" : null;
}

/** Entregue: esperando a compradora confirmar, ou já concluído. */
export const entregueNaShopee = (status: string | null | undefined): boolean =>
  status === "TO_CONFIRM_RECEIVE" || status === "COMPLETED";

const centavos = (v: number) => Math.round(v * 100) / 100;
const valor = (v: unknown): number | null =>
  typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null;

/** Itens da venda. Unidade já cancelada fica de fora; pedido em promoção usa o preço com desconto. */
export function itensDoPedidoShopee(
  pedido: PedidoApiShopee,
  vinculos: Map<string, string>,
): ItemVendaCanal[] {
  const itens: ItemVendaCanal[] = [];
  for (const i of pedido.item_list ?? []) {
    const quantidade =
      Math.floor(valor(i.model_quantity_purchased) ?? 0) - Math.floor(valor(i.cancelled_qty) ?? 0);
    if (quantidade <= 0) continue;
    // Item de combo vem com desconto zerado (a Shopee não divide o desconto por item):
    // vale o preço cheio, e o desconto do combo aparece na diferença do repasse.
    const preco = valor(i.model_discounted_price) || valor(i.model_original_price) || 0;
    const externo = i.item_id == null ? "" : skuExternoShopee(i.item_id, i.model_id);
    itens.push({
      sku_id: vinculos.get(externo) ?? null,
      nome: i.item_name?.trim() || "Anúncio da Shopee",
      variacao: i.model_name?.trim() || null,
      quantidade,
      preco_unitario: centavos(preco),
    });
  }
  return itens;
}

export function dataDoPedidoShopee(pedido: PedidoApiShopee, agora: Date = new Date()): string {
  const segundos = pedido.pay_time || pedido.create_time;
  return diaEmBrasilia(segundos ? new Date(segundos * 1000) : agora);
}

const totalDosItens = (itens: ItemVendaCanal[]) =>
  centavos(itens.reduce((t, i) => t + i.quantidade * i.preco_unitario, 0));

/**
 * O que a Shopee segura do pedido: o total dos itens menos o repasse previsto
 * (escrow_amount), que já desconta comissão, serviço, cupom da loja e a parte dela
 * no frete. A Shopee pode mexer nesse valor até o pedido concluir: cada mudança de
 * status confere de novo.
 * null = repasse ainda não informado.
 */
export function taxaPeloRepasseShopee(
  itens: ItemVendaCanal[],
  repasse: number | null,
): number | null {
  if (repasse === null || !(repasse > 0)) return null;
  return Math.max(0, centavos(totalDosItens(itens) - repasse));
}

export interface RespostaRepasseShopee {
  return_order_sn_list?: string[] | null;
  order_income?: {
    escrow_amount?: number;
    escrow_amount_after_adjustment?: number;
    total_adjustment_amount?: number;
    seller_return_refund?: number;
    drc_adjustable_refund?: number;
  };
}
/** `devolucao`: parte do dinheiro voltou para a compradora, e a diferença não é só taxa. */
export type RepasseShopee = { repasse: number | null; devolucao: boolean };

/** Com ajuste depois da venda, vale o valor final; sem ajuste, o repasse do pedido. */
export function repasseDaRespostaShopee(r: RespostaRepasseShopee | null): RepasseShopee {
  const i = r?.order_income;
  const v = i?.total_adjustment_amount ? i.escrow_amount_after_adjustment : i?.escrow_amount;
  return {
    repasse: typeof v === "number" && Number.isFinite(v) ? v : null,
    devolucao:
      !!r?.return_order_sn_list?.length || !!i?.seller_return_refund || !!i?.drc_adjustable_refund,
  };
}

/** "123" → anúncio sem variação; "123:456" → a variação. Fora do formato, null. */
export function alvoDoEstoqueShopee(externo: string): { itemId: string; modelId: string } | null {
  const m = /^(\d{1,15})(?::(\d{1,15}))?$/.exec(externo);
  return m ? { itemId: m[1], modelId: m[2] ?? "0" } : null;
}

const SEM_TAXA_FINAL = /taxa estimada pela regra cadastrada|taxa ainda não informada pela Shopee/;
/** Quando a Shopee informa a taxa, o aviso de estimativa sai da observação. */
export const observacaoComTaxaInformada = (observacao: string): string =>
  observacao.replace(SEM_TAXA_FINAL, "taxa informada pela Shopee");

/** Observação da venda: o pedido, de onde veio a taxa e os anúncios sem produto ligado. */
export function observacaoDoPedidoShopee(
  pedidoId: string,
  itens: ItemVendaCanal[],
  taxa: "repasse" | "regra" | "sem",
): string {
  const semVinculo = [...new Set(itens.filter((i) => !i.sku_id).map((i) => i.nome))];
  return [
    `Pedido ${pedidoId} da Shopee`,
    taxa === "regra" ? "taxa estimada pela regra cadastrada" : null,
    taxa === "sem" ? "taxa ainda não informada pela Shopee" : null,
    semVinculo.length ? `sem produto ligado: ${semVinculo.join(", ")}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
}
