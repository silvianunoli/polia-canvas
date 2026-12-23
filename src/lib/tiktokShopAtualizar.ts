// "Atualizar anúncio" (VND-09): monta o Partial Edit do TikTok a partir do que
// está no TikTok e do que ela marcou na tela. Regra pura, sem rede.

import {
  LIMITES_TIKTOK,
  descricaoHtml,
  type ItemRascunho,
  type Pacote,
} from "./tiktokShopPublicar";

export type SkuNoTiktok = {
  id?: string;
  seller_sku?: string;
  price?: { sale_price?: string; tax_exclusive_price?: string };
  inventory?: Array<{ warehouse_id?: string; quantity?: number }>;
  identifier_code?: unknown;
  external_sku_id?: unknown;
  sku_unit_count?: unknown;
  combined_skus?: unknown;
  pre_sale?: unknown;
  supplementary_sku_images?: unknown;
  sales_attributes?: Array<{
    id?: string;
    name?: string;
    value_id?: string;
    value_name?: string;
    sku_img?: { uri?: string };
  }>;
};

export type ProdutoNoTiktok = {
  status?: string;
  title?: string;
  skus?: SkuNoTiktok[];
  audit_failed_reasons?: Array<{ reasons?: unknown }>;
};

const SITUACOES: Record<string, string> = {
  DRAFT: "rascunho no TikTok",
  PENDING: "em análise no TikTok",
  ACTIVATE: "no ar no TikTok",
  FAILED: "reprovado pelo TikTok",
  SELLER_DEACTIVATED: "desativado na loja",
  PLATFORM_DEACTIVATED: "desativado pelo TikTok",
  FREEZE: "congelado pelo TikTok",
  DELETED: "apagado no TikTok",
};

export type Situacao = { rotulo: string; motivo: string | null };

/** O que a lista mostra. null para status desconhecido: a tela fica no texto genérico. */
export function situacaoDoAnuncio(p: ProdutoNoTiktok): Situacao | null {
  const rotulo = SITUACOES[p.status ?? ""];
  if (!rotulo) return null;
  const motivos = (p.audit_failed_reasons ?? []).flatMap((r) =>
    Array.isArray(r.reasons) ? r.reasons.filter((m): m is string => typeof m === "string") : [],
  );
  return { rotulo, motivo: [...new Set(motivos)].join(" ").slice(0, 300) || null };
}

export type Partes = { preco: boolean; texto: boolean; fotos: boolean; pacote: boolean };

export type ModoDeSalvar = "AS_DRAFT" | "LISTING";

/** Rascunho continua rascunho; anúncio no ar vai para análise. O resto não se mexe. */
export function modoDeSalvar(status: string | undefined): ModoDeSalvar | null {
  if (status === "DRAFT") return "AS_DRAFT";
  if (status === "ACTIVATE") return "LISTING";
  return null;
}

export function precoAtual(sku: SkuNoTiktok): number | null {
  const v = Number(sku.price?.sale_price ?? sku.price?.tax_exclusive_price);
  return Number.isFinite(v) && v > 0 ? v : null;
}

/**
 * Qual item da Pólia é cada SKU do TikTok. null se algum ficar sem par: o TikTok
 * apaga a variação que não for reenviada, então ou casa tudo ou não mexe em preço.
 */
export function casarSkus(
  skus: SkuNoTiktok[],
  itens: ItemRascunho[],
  vinculos: Map<string, string>,
): Map<string, ItemRascunho> | null {
  if (!skus.length) return null;
  const par = new Map<string, ItemRascunho>();
  const usados = new Set<ItemRascunho>();
  for (const s of skus) {
    const ligado = vinculos.get(s.id ?? "");
    // Variação ligada a outro produto da Pólia não casa por nome: null.
    const item = ligado
      ? itens.find((i) => i.skuId === ligado)
      : skus.length === 1 && itens.length === 1
        ? itens[0]
        : itens.find(
            (i) =>
              (!!i.codigo && s.seller_sku === i.codigo) ||
              (!!i.variacao && s.sales_attributes?.some((a) => a.value_name === i.variacao)),
          );
    // Um item para cada variação: Cor x Tamanho não vira um preço só.
    if (!s.id || !item || usados.has(item)) return null;
    usados.add(item);
    par.set(s.id, item);
  }
  return par;
}

/** No rascunho o preço vai junto da variação inteira: sem o estoque completo, não se mexe. */
export function podeReenviar(skus: SkuNoTiktok[]): boolean {
  return skus.every(
    (s) =>
      !!s.inventory?.length &&
      s.inventory.every((i) => !!i.warehouse_id && typeof i.quantity === "number"),
  );
}

/** Cada SKU volta como está no TikTok, só com o preço novo. */
function skuComPreco(s: SkuNoTiktok, preco: number) {
  const atributos = (s.sales_attributes ?? []).map((a) => ({
    ...(a.id ? { id: a.id } : {}),
    ...(a.name ? { name: a.name } : {}),
    ...(a.value_id ? { value_id: a.value_id } : {}),
    ...(a.value_name ? { value_name: a.value_name } : {}),
    ...(a.sku_img?.uri ? { sku_img: { uri: a.sku_img.uri } } : {}),
  }));
  const outros = {
    identifier_code: s.identifier_code,
    external_sku_id: s.external_sku_id,
    sku_unit_count: s.sku_unit_count,
    combined_skus: s.combined_skus,
    pre_sale: s.pre_sale,
    supplementary_sku_images: s.supplementary_sku_images,
  };
  return {
    ...Object.fromEntries(Object.entries(outros).filter(([, v]) => v != null)),
    id: s.id!,
    ...(s.seller_sku ? { seller_sku: s.seller_sku } : {}),
    ...(atributos.length ? { sales_attributes: atributos } : {}),
    price: { amount: preco.toFixed(2), currency: "BRL" },
    inventory: (s.inventory ?? []).map((i) => ({
      warehouse_id: i.warehouse_id!,
      quantity: i.quantity!,
    })),
  };
}

/** Anúncio no ar: só o preço, pelo caminho próprio do TikTok, sem reenviar estoque. */
export function corpoDoPreco(precos: Map<string, number>) {
  return {
    skus: [...precos].map(([id, v]) => ({
      id,
      price: { amount: v.toFixed(2), currency: "BRL" },
    })),
  };
}

export function problemasDaAtualizacao(p: {
  partes: Partes;
  titulo: string;
  descricao: string;
  fotos: number;
  pacote: Partial<Pacote>;
  precos: number[];
}): string[] {
  const faltas: string[] = [];
  const { partes } = p;
  if (!Object.values(partes).some(Boolean)) faltas.push("Marque o que vai ser atualizado.");
  if (partes.texto) {
    if (!p.titulo.trim()) faltas.push("Escreva o título do anúncio.");
    else if (p.titulo.trim().length > LIMITES_TIKTOK.tituloMax)
      faltas.push(`O título passa de ${LIMITES_TIKTOK.tituloMax} letras.`);
    if (!p.descricao.trim()) faltas.push("Escreva a descrição do anúncio.");
    else if (descricaoHtml(p.descricao).length > LIMITES_TIKTOK.descricaoMax)
      faltas.push("A descrição está grande demais para o TikTok.");
  }
  if (partes.fotos && p.fotos < 1) faltas.push("Coloque pelo menos uma foto no produto.");
  if (partes.pacote) {
    const { pesoKg = 0, alturaCm = 0, larguraCm = 0, comprimentoCm = 0 } = p.pacote;
    const medidas = [alturaCm, larguraCm, comprimentoCm];
    if (!(pesoKg > 0) || !medidas.every((v) => v > 0))
      faltas.push("Preencha peso e medidas do pacote no cadastro do produto.");
    if (pesoKg > LIMITES_TIKTOK.pesoKgMax || medidas.some((v) => v > LIMITES_TIKTOK.medidaCmMax))
      faltas.push("Confira peso (em quilos) e medidas (em centímetros) no cadastro do produto.");
  }
  if (
    partes.preco &&
    (!p.precos.length || p.precos.some((v) => !(v > 0 && v <= LIMITES_TIKTOK.precoMax)))
  )
    faltas.push("Confira o preço de cada item.");
  return faltas;
}

/** Só o que foi marcado vai no corpo; o que fica de fora o TikTok mantém. */
export function corpoDaAtualizacao(p: {
  modo: ModoDeSalvar;
  partes: Partes;
  titulo: string;
  descricao: string;
  imagens: string[];
  pacote: Partial<Pacote>;
  skus: SkuNoTiktok[];
  /** sku do TikTok → preço novo. */
  precos: Map<string, number>;
}) {
  const centimetros = (v: number) => String(Math.max(1, Math.ceil(v)));
  return {
    save_mode: p.modo,
    ...(p.partes.texto ? { title: p.titulo.trim(), description: descricaoHtml(p.descricao) } : {}),
    ...(p.partes.fotos
      ? { main_images: p.imagens.slice(0, LIMITES_TIKTOK.fotosMax).map((uri) => ({ uri })) }
      : {}),
    ...(p.partes.pacote
      ? {
          package_weight: {
            value: String(Math.round(p.pacote.pesoKg! * 1000) / 1000),
            unit: "KILOGRAM",
          },
          package_dimensions: {
            length: centimetros(p.pacote.comprimentoCm!),
            width: centimetros(p.pacote.larguraCm!),
            height: centimetros(p.pacote.alturaCm!),
            unit: "CENTIMETER",
          },
        }
      : {}),
    // No ar, o preço não vai aqui: ver corpoDoPreco.
    ...(p.partes.preco && p.modo === "AS_DRAFT"
      ? { skus: p.skus.map((s) => skuComPreco(s, p.precos.get(s.id!)!)) }
      : {}),
  };
}
