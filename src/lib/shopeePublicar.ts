// Enviar um produto da Pólia para a Shopee e atualizar o anúncio depois (VND-47).
// Puro: sem rede nem banco; a tela e as server functions usam as mesmas regras.
// Formatos da doc da Open Platform v2 lida em 23/12/2026.

import { skuExternoShopee } from "../../supabase/functions/_shared/shopee.ts";
import { problemaDoFiscal, soDigitos, type DadosFiscais } from "./dadosFiscais";
import type { ItemRascunho, Pacote, RespostaAtributo } from "./tiktokShopPublicar";

export type { Pacote };

/** Tetos da própria Pólia, para validar o que chega da tela. Os da Shopee vêm por categoria. */
export const TETOS = {
  titulo: 300,
  descricao: 10_000,
  pesoKg: 100,
  medidaCm: 200,
  preco: 100_000,
  quantidade: 999_999,
  prazo: 120,
  variacoes: 50,
} as const;

export interface ItemShopee extends ItemRascunho {
  /** O valor em cada opção do anúncio: ["Azul", "P"]. Vazio sem variação. */
  opcoes: string[];
  /** Já teve entrada, venda ou ajuste: o que ela digitar vale só para o anúncio. */
  temMovimento: boolean;
}

// ── Limites da categoria ──────────────────────────────────────────────────

type Faixa = { min_limit?: number; max_limit?: number };

/** Resposta do get_item_limit. Tudo opcional: a API muda. */
export interface LimitesApiShopee {
  price_limit?: Faixa;
  stock_limit?: Faixa;
  item_name_length_limit?: Faixa;
  item_image_count_limit?: Faixa;
  item_description_length_limit?: Faixa;
  tier_variation_name_length_limit?: Faixa;
  tier_variation_option_length_limit?: Faixa;
  dts_limit?: {
    days_to_ship_limit?: Faixa;
    non_pre_order_days_to_ship?: number;
    support_pre_order?: boolean;
  };
}

export interface LimitesShopee {
  titulo: [number, number];
  descricao: [number, number];
  fotos: number;
  preco: [number, number];
  quantidade: number;
  nomeDoEixo: number;
  opcao: number;
  /** Até quantos dias o anúncio é de pronta entrega. */
  prazoNormal: number;
  /** Faixa de dias do anúncio por encomenda. null: a categoria não aceita. */
  prazoEncomenda: [number, number] | null;
}

export function limitesDaCategoria(r: LimitesApiShopee | null): LimitesShopee {
  const faixa = (f: Faixa | undefined, min: number, max: number): [number, number] => [
    typeof f?.min_limit === "number" ? f.min_limit : min,
    f?.max_limit && f.max_limit > 0 ? f.max_limit : max,
  ];
  const dts = r?.dts_limit;
  const encomenda = dts?.days_to_ship_limit;
  return {
    titulo: faixa(r?.item_name_length_limit, 1, 120),
    descricao: faixa(r?.item_description_length_limit, 1, 3000),
    fotos: faixa(r?.item_image_count_limit, 1, 9)[1],
    preco: faixa(r?.price_limit, 0.01, TETOS.preco),
    quantidade: Math.min(faixa(r?.stock_limit, 0, TETOS.quantidade)[1], TETOS.quantidade),
    nomeDoEixo: faixa(r?.tier_variation_name_length_limit, 0, 14)[1],
    opcao: faixa(r?.tier_variation_option_length_limit, 0, 20)[1],
    prazoNormal: dts?.non_pre_order_days_to_ship ?? 2,
    prazoEncomenda:
      dts?.support_pre_order !== false && encomenda?.min_limit && encomenda.max_limit
        ? [encomenda.min_limit, encomenda.max_limit]
        : null,
  };
}

// ── Ficha da categoria ────────────────────────────────────────────────────

type Traducao = Array<{ language?: string; value?: string }>;

/** Um atributo do get_attribute_tree. */
export interface AtributoApiShopee {
  attribute_id?: number;
  mandatory?: boolean;
  name?: string;
  multi_lang?: Traducao;
  attribute_value_list?: Array<{
    value_id?: number;
    name?: string;
    multi_lang?: Traducao;
    child_attribute_list?: AtributoApiShopee[];
  }>;
  attribute_info?: {
    /** 1 e 4: só da lista. 2 e 5: lista ou texto. 3: só texto. */
    input_type?: number;
    /** 1 inteiro, 3 decimal, 4 data. */
    input_validation_type?: number;
    /** 2: número com unidade. */
    format_type?: number;
    attribute_unit_list?: string[];
  };
}

export interface CampoShopee {
  id: string;
  nome: string;
  /** Escolher uma opção pode abrir outros campos obrigatórios. */
  opcoes: { id: string; nome: string; filhos: CampoShopee[] }[];
  /** Aceita resposta escrita além das opções. */
  texto: boolean;
  tipo: "texto" | "numero" | "data";
  unidades: string[];
}

export interface RespostaShopee extends RespostaAtributo {
  unidade?: string | null;
}

const emPortugues = (nome: string | undefined, t: Traducao | undefined) =>
  t?.find((x) => x.language?.toLowerCase().startsWith("pt"))?.value?.trim() || nome?.trim() || "";

/** Só o que a categoria exige; o opcional ela completa na Central do Vendedor. */
export function camposDaFicha(arvore: AtributoApiShopee[], nivel = 0): CampoShopee[] {
  // A árvore tem poucos níveis; o teto protege de resposta que se repita dentro dela.
  if (nivel > 5) return [];
  return arvore
    .filter((a) => a.attribute_id && a.mandatory)
    .map((a) => {
      const info = a.attribute_info ?? {};
      const opcoes = (a.attribute_value_list ?? [])
        .filter((v) => v.value_id)
        .map((v) => ({
          id: String(v.value_id),
          nome: emPortugues(v.name, v.multi_lang) || String(v.value_id),
          filhos: camposDaFicha(v.child_attribute_list ?? [], nivel + 1),
        }));
      const validacao = info.input_validation_type;
      return {
        id: String(a.attribute_id),
        nome: emPortugues(a.name, a.multi_lang) || "Informação da categoria",
        opcoes,
        texto: !opcoes.length || [2, 3, 5].includes(info.input_type ?? 0),
        tipo:
          validacao === 4
            ? "data"
            : validacao === 1 || validacao === 3 || info.format_type === 2
              ? "numero"
              : "texto",
        unidades: info.format_type === 2 ? (info.attribute_unit_list ?? []) : [],
      } satisfies CampoShopee;
    });
}

/** Os campos da tela: os da categoria mais os que a opção escolhida abre. */
export function camposVisiveis(campos: CampoShopee[], respostas: RespostaShopee[]): CampoShopee[] {
  return campos.flatMap((c) => {
    const valorId = respostas.find((r) => r.id === c.id)?.valorId;
    const filhos = c.opcoes.find((o) => o.id === valorId)?.filhos ?? [];
    return [c, ...camposVisiveis(filhos, respostas)];
  });
}

/**
 * Preenche os campos e, nas opções escolhidas, os que elas abrem. `preencher` é a regra
 * comum dos marketplaces (fichaAnuncio.ts).
 */
export function sugerirNaArvore(
  campos: CampoShopee[],
  preencher: (campos: CampoShopee[]) => RespostaShopee[],
): RespostaShopee[] {
  if (!campos.length) return [];
  const respostas = preencher(campos);
  const abertos = campos.flatMap((c) => {
    const valorId = respostas.find((r) => r.id === c.id)?.valorId;
    return c.opcoes.find((o) => o.id === valorId)?.filhos ?? [];
  });
  return [...respostas, ...sugerirNaArvore(abertos, preencher)];
}

const DATA = /^\d{4}-\d{2}-\d{2}$/;

/** O texto no formato que a Shopee espera, ou null quando não serve. */
function valorEscrito(c: CampoShopee, r: RespostaShopee): string | null {
  const t = r.texto?.trim();
  if (!c.texto || !t) return null;
  if (c.unidades.length && !c.unidades.includes(r.unidade ?? "")) return null;
  if (c.tipo === "numero") {
    const n = t.replace(",", ".");
    return Number.isFinite(Number(n)) ? n : null;
  }
  if (c.tipo === "data") {
    const ms = DATA.test(t) ? Date.parse(`${t}T12:00:00Z`) : NaN;
    return Number.isFinite(ms) ? String(ms / 1000) : null;
  }
  return t;
}

export function fichaSemResposta(campos: CampoShopee[], respostas: RespostaShopee[]): string[] {
  return camposVisiveis(campos, respostas)
    .filter((c) => {
      const r = respostas.find((x) => x.id === c.id);
      if (!r) return true;
      return r.valorId ? !c.opcoes.some((o) => o.id === r.valorId) : valorEscrito(c, r) === null;
    })
    .map((c) => c.nome);
}

function atributosDoCorpo(campos: CampoShopee[], respostas: RespostaShopee[]) {
  return camposVisiveis(campos, respostas).flatMap((c) => {
    const r = respostas.find((x) => x.id === c.id);
    if (!r) return [];
    const escrito = r.valorId ? null : valorEscrito(c, r);
    if (!r.valorId && escrito === null) return [];
    return [
      {
        attribute_id: Number(c.id),
        attribute_value_list: [
          r.valorId
            ? { value_id: Number(r.valorId) }
            : {
                value_id: 0,
                original_value_name: escrito!,
                ...(c.unidades.length ? { value_unit: r.unidade! } : {}),
              },
        ],
      },
    ];
  });
}

// ── Variações ─────────────────────────────────────────────────────────────

/**
 * Nome das opções e o valor de cada variação. A Shopee aceita duas opções. Cadastro
 * antigo, só com o nome da variação em texto, vira uma opção só.
 */
export function opcoesDoProduto(
  eixosBanco: unknown,
  skus: Array<{ variacao: string | null; opcoes: unknown }>,
): { eixos: string[]; valores: string[][] } | null {
  if (skus.length < 2) return { eixos: [], valores: skus.map(() => []) };
  const nomes = Array.isArray(eixosBanco)
    ? eixosBanco.filter((e): e is string => typeof e === "string" && !!e.trim())
    : [];
  if (nomes.length > 2) return null;
  const valor = (s: { opcoes: unknown }, nome: string) => {
    const v = (s.opcoes as Record<string, unknown> | null)?.[nome];
    return typeof v === "string" ? v.trim() : "";
  };
  if (nomes.length && skus.every((s) => nomes.every((n) => valor(s, n))))
    return { eixos: nomes, valores: skus.map((s) => nomes.map((n) => valor(s, n))) };
  return { eixos: ["Opção"], valores: skus.map((s) => [s.variacao?.trim() ?? ""]) };
}

const opcoesDoEixo = (itens: ItemShopee[], n: number) => [
  ...new Set(itens.map((i) => i.opcoes[n])),
];

/** Posição da variação em cada opção: é por ela que o anúncio criado volta a ser achado. */
const posicao = (itens: ItemShopee[], eixos: string[], i: ItemShopee) =>
  eixos.map((_, n) => opcoesDoEixo(itens, n).indexOf(i.opcoes[n]));

export function corpoDasVariacoes(itemId: string, eixos: string[], itens: ItemShopee[]) {
  return {
    item_id: Number(itemId),
    // Id zero: opção própria da vendedora, fora da lista padronizada da Shopee.
    standardise_tier_variation: eixos.map((nome, n) => ({
      variation_id: 0,
      variation_group_id: 0,
      variation_name: nome.trim(),
      variation_option_list: opcoesDoEixo(itens, n).map((o) => ({
        variation_option_id: 0,
        variation_option_name: o,
      })),
    })),
    model: itens.map((i) => ({
      tier_index: posicao(itens, eixos, i),
      original_price: i.preco,
      ...(i.codigo ? { model_sku: i.codigo } : {}),
      ...(i.ean ? { gtin_code: i.ean } : {}),
      seller_stock: [{ stock: i.quantidade }],
    })),
  };
}

/** O sku externo de cada item, na mesma ordem. null se alguma variação não voltou. */
export function skusCriados(
  itemId: string,
  eixos: string[],
  itens: ItemShopee[],
  modelos: Array<{ model_id?: number | string; tier_index?: number[] }>,
): string[] | null {
  if (!eixos.length) return [skuExternoShopee(itemId, null)];
  const ids = itens.map((i) => {
    const alvo = posicao(itens, eixos, i).join(",");
    return modelos.find((m) => m.model_id && m.tier_index?.join(",") === alvo)?.model_id;
  });
  return ids.every((id) => id != null) ? ids.map((id) => skuExternoShopee(itemId, id)) : null;
}

// ── Envio ─────────────────────────────────────────────────────────────────

/** Um canal do get_channel_list. Limite zero ou ausente quer dizer sem limite. */
export interface CanalEnvioApi {
  logistics_channel_id?: number;
  logistics_channel_name?: string;
  enabled?: boolean;
  fee_type?: string;
  /** Diferente de zero: canal interno, coberto por outro. Não se liga no anúncio. */
  mask_channel_id?: number;
  weight_limit?: { item_max_weight?: number; item_min_weight?: number };
  item_max_dimension?: {
    height?: number;
    width?: number;
    length?: number;
    dimension_sum?: number;
  };
}

export interface CanalEnvio {
  id: number;
  nome: string;
}

/** Os canais ligados na loja que aceitam o pacote. */
export function canaisDeEnvio(canais: CanalEnvioApi[], pacote: Pacote): CanalEnvio[] {
  const cabe = (valor: number, limite: number | undefined) => !limite || valor <= limite;
  const lados = [pacote.alturaCm, pacote.larguraCm, pacote.comprimentoCm]
    .map(Math.ceil)
    .sort((a, b) => a - b);
  return canais
    .filter((c) => {
      if (!c.logistics_channel_id || !c.enabled || c.mask_channel_id) return false;
      // Frete digitado ou por tamanho tabelado: a Pólia não tem como preencher.
      if (c.fee_type === "CUSTOM_PRICE" || c.fee_type === "SIZE_SELECTION") return false;
      const d = c.item_max_dimension;
      const maximos = [d?.height, d?.width, d?.length]
        .map((v) => v || Infinity)
        .sort((a, b) => a - b);
      return (
        cabe(pacote.pesoKg, c.weight_limit?.item_max_weight) &&
        pacote.pesoKg >= (c.weight_limit?.item_min_weight ?? 0) &&
        lados.every((l, n) => l <= maximos[n]) &&
        cabe(
          lados.reduce((t, l) => t + l, 0),
          d?.dimension_sum,
        )
      );
    })
    .map((c) => ({
      id: c.logistics_channel_id!,
      nome: c.logistics_channel_name?.trim() || "Envio da Shopee",
    }));
}

// ── Conferência e corpo do anúncio ────────────────────────────────────────

const positivo = (v: number | undefined) => typeof v === "number" && Number.isFinite(v) && v > 0;
const reais = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

function problemasDoTexto(titulo: string, descricao: string, l: LimitesShopee): string[] {
  const faltas: string[] = [];
  const t = titulo.trim().length;
  const d = descricao.trim().length;
  if (!t) faltas.push("Escreva o título do anúncio.");
  else if (t < l.titulo[0] || t > l.titulo[1])
    faltas.push(`O título da Shopee vai de ${l.titulo[0]} a ${l.titulo[1]} letras. Está com ${t}.`);
  if (!d) faltas.push("Escreva a descrição do anúncio.");
  else if (d < l.descricao[0] || d > l.descricao[1])
    faltas.push(
      `A descrição da Shopee vai de ${l.descricao[0]} a ${l.descricao[1]} letras. Está com ${d}.`,
    );
  return faltas;
}

function problemasDoPacote(p: Partial<Pacote>): string[] {
  const medidas = [p.alturaCm, p.larguraCm, p.comprimentoCm];
  const faltas: string[] = [];
  if (!positivo(p.pesoKg)) faltas.push("Preencha o peso do pacote pronto para envio.");
  else if (p.pesoKg! > TETOS.pesoKg) faltas.push("O peso é em quilos: 200 gramas se escreve 0,2.");
  if (!medidas.every(positivo)) faltas.push("Preencha altura, largura e comprimento do pacote.");
  else if (medidas.some((v) => v! > TETOS.medidaCm))
    faltas.push(`As medidas são em centímetros e vão até ${TETOS.medidaCm}.`);
  return faltas;
}

function problemasDoPreco(precos: number[], l: LimitesShopee): string[] {
  if (!precos.length || !precos.every(positivo)) return ["Preencha o preço de cada item."];
  return precos.some((v) => v < l.preco[0] || v > Math.min(l.preco[1], TETOS.preco))
    ? [
        `Nesta categoria o preço vai de ${reais(l.preco[0])} a ${reais(Math.min(l.preco[1], TETOS.preco))}.`,
      ]
    : [];
}

/** O que falta antes de enviar, em frase que vai para a tela. Lista vazia libera o envio. */
export function problemasDoAnuncio(p: {
  titulo: string;
  descricao: string;
  categoriaId: string | null;
  fotos: number;
  pacote: Partial<Pacote>;
  eixos: string[];
  itens: ItemShopee[];
  prazoDias: number;
  limites: LimitesShopee;
}): string[] {
  const l = p.limites;
  const faltas = problemasDoTexto(p.titulo, p.descricao, l);
  if (!p.categoriaId) faltas.push("Falta a categoria da Shopee.");
  if (p.fotos < 1) faltas.push("Coloque pelo menos uma foto em JPG ou PNG no produto.");
  faltas.push(...problemasDoPacote(p.pacote));
  faltas.push(
    ...problemasDoPreco(
      p.itens.map((i) => i.preco),
      l,
    ),
  );
  if (p.itens.some((i) => !(Number.isInteger(i.quantidade) && i.quantidade >= 0)))
    faltas.push("Preencha o estoque de cada item com um número inteiro.");
  else if (p.itens.some((i) => i.quantidade > l.quantidade))
    faltas.push(`O estoque vai até ${l.quantidade}.`);
  if (!(Number.isInteger(p.prazoDias) && p.prazoDias >= 0))
    faltas.push("Preencha o prazo de produção com um número inteiro de dias.");
  else if (p.prazoDias > l.prazoNormal) {
    const e = l.prazoEncomenda;
    if (!e)
      faltas.push(`Nesta categoria a Shopee só aceita envio em até ${l.prazoNormal} dias úteis.`);
    else if (p.prazoDias < e[0] || p.prazoDias > e[1])
      faltas.push(
        `Para produto por encomenda, a Shopee aceita de ${e[0]} a ${e[1]} dias úteis nesta categoria.`,
      );
  }
  if (p.eixos.length) {
    if (p.itens.length > TETOS.variacoes)
      faltas.push(`A Shopee aceita até ${TETOS.variacoes} variações por anúncio.`);
    if (p.itens.some((i) => i.opcoes.some((o) => !o)))
      faltas.push("Dê um nome a cada variação no cadastro do produto.");
    if (p.eixos.some((e) => e.trim().length > l.nomeDoEixo))
      faltas.push(`Nome de opção, como Cor, vai até ${l.nomeDoEixo} letras na Shopee.`);
    if (p.itens.some((i) => i.opcoes.some((o) => o.length > l.opcao)))
      faltas.push(`Cada valor de variação vai até ${l.opcao} letras na Shopee.`);
    if (new Set(p.itens.map((i) => i.opcoes.join("|").toLowerCase())).size !== p.itens.length)
      faltas.push("Tem duas variações iguais no cadastro do produto.");
  }
  return faltas;
}

const pacoteDoCorpo = (p: Pacote) => {
  const cm = (v: number) => Math.max(1, Math.ceil(v));
  return {
    weight: Math.max(0.001, Math.round(p.pesoKg * 1000) / 1000),
    dimension: {
      package_height: cm(p.alturaCm),
      package_width: cm(p.larguraCm),
      package_length: cm(p.comprimentoCm),
    },
  };
};

/** Corpo do add_item. Sempre pausado (UNLIST): quem coloca no ar é ela, na Shopee. */
export function corpoDoAnuncio(p: {
  fiscal: DadosFiscais;
  titulo: string;
  descricao: string;
  categoriaId: string;
  imagens: string[];
  pacote: Pacote;
  itens: ItemShopee[];
  campos: CampoShopee[];
  respostas: RespostaShopee[];
  canais: CanalEnvio[];
  prazoDias: number;
  limites: LimitesShopee;
}) {
  const atributos = atributosDoCorpo(p.campos, p.respostas);
  const fiscal = fiscalDoCorpo(p.fiscal);
  const unico = p.itens.length === 1 ? p.itens[0] : null;
  return {
    item_status: "UNLIST" as const,
    item_name: p.titulo.trim(),
    description: p.descricao.trim(),
    category_id: Number(p.categoriaId),
    condition: "NEW" as const,
    // Marca própria não está na lista de marcas da Shopee.
    brand: { brand_id: 0, original_brand_name: "No Brand" },
    image: { image_id_list: p.imagens.slice(0, p.limites.fotos) },
    ...pacoteDoCorpo(p.pacote),
    logistic_info: p.canais.map((c) => ({ logistic_id: c.id, enabled: true })),
    // Com variações, o preço e o estoque de cada uma entram logo depois.
    original_price: p.itens[0].preco,
    seller_stock: [{ stock: unico?.quantidade ?? 0 }],
    ...(unico?.codigo ? { item_sku: unico.codigo } : {}),
    ...(unico?.ean ? { gtin_code: unico.ean } : {}),
    ...(p.prazoDias > p.limites.prazoNormal
      ? { pre_order: { is_pre_order: true, days_to_ship: p.prazoDias } }
      : {}),
    ...(atributos.length ? { attribute_list: atributos } : {}),
    ...(fiscal ? { tax_info: fiscal } : {}),
  };
}

// ── Dados fiscais ─────────────────────────────────────────────────────────

/** Os dados fiscais que a tela da Shopee edita. O resto do cadastro só acompanha. */
export const FISCAIS_SHOPEE = [
  "ncm",
  "cest",
  "cfopInterno",
  "cfopExterno",
  "csosn",
  "origem",
  "unidade",
] as const satisfies readonly (keyof DadosFiscais)[];
export type FiscalShopee = Pick<DadosFiscais, (typeof FISCAIS_SHOPEE)[number]>;

/** As unidades da Pólia com o nome da lista do tax_info (doc do add_item, 29/12/2026). */
const UNIDADE_SHOPEE: Record<string, string> = {
  UN: "UN",
  PAR: "PARES",
  CJ: "CJ",
  CX: "CX",
  DZ: "DUZIA",
  KG: "KG",
  G: "GRAMAS",
  L: "LITRO",
  M: "M",
  CM: "CM",
  M2: "M2",
  M3: "M3",
  TON: "TON",
};

export const semFiscalShopee = (f: FiscalShopee) => FISCAIS_SHOPEE.every((k) => !f[k].trim());

/** A Shopee aceita os dados fiscais inteiros ou nenhum. O CEST só alguns produtos têm. */
export function problemasDoFiscal(f: DadosFiscais): string[] {
  if (semFiscalShopee(f)) return [];
  const faltam = [
    !f.ncm.trim() && "NCM",
    !f.cfopInterno.trim() && "CFOP no mesmo estado",
    !f.cfopExterno.trim() && "CFOP para outro estado",
    !f.csosn && "CSOSN",
    !f.origem && "Origem",
    !UNIDADE_SHOPEE[f.unidade] && "Unidade de medida",
  ].filter((x): x is string => !!x);
  const formato = problemaDoFiscal(f);
  return [
    ...(faltam.length ? [`Falta nos dados fiscais: ${faltam.join(", ")}.`] : []),
    ...(formato ? [formato] : []),
  ];
}

/** O tax_info. null sem dado fiscal, ou com ele pela metade: a Shopee recusaria. */
export function fiscalDoCorpo(f: DadosFiscais) {
  if (semFiscalShopee(f) || problemasDoFiscal(f).length) return null;
  const opcionais = {
    pis_cofins_cst: f.pisCofins.trim(),
    ex_tipi: f.exTipi.trim(),
    fci_num: f.fci.trim(),
    recopi_num: f.recopi.trim(),
    federal_state_taxes: f.aliquota.trim() && numeroFiscal(f.aliquota),
    additional_info: f.adicionais.trim(),
  };
  return {
    ncm: soDigitos(f.ncm),
    same_state_cfop: soDigitos(f.cfopInterno),
    diff_state_cfop: soDigitos(f.cfopExterno),
    csosn: f.csosn,
    origin: f.origem,
    // "00" é como a Shopee escreve "este produto não tem CEST".
    cest: soDigitos(f.cest) || "00",
    measure_unit: UNIDADE_SHOPEE[f.unidade],
    ...Object.fromEntries(Object.entries(opcionais).filter(([, v]) => v)),
  };
}

const numeroFiscal = (v: string) => Number(v.trim().replace(",", ".")).toFixed(2);

// ── Atualizar um anúncio que já existe ────────────────────────────────────

export type Partes = {
  preco: boolean;
  texto: boolean;
  fotos: boolean;
  pacote: boolean;
  fiscal: boolean;
};

export function problemasDaAtualizacao(p: {
  partes: Partes;
  titulo: string;
  descricao: string;
  fotos: number;
  pacote: Partial<Pacote>;
  precos: number[];
  fiscal: DadosFiscais;
  limites: LimitesShopee;
}): string[] {
  const { partes } = p;
  if (!Object.values(partes).some(Boolean)) return ["Marque o que vai ser atualizado."];
  return [
    ...(partes.texto ? problemasDoTexto(p.titulo, p.descricao, p.limites) : []),
    ...(partes.fotos && p.fotos < 1
      ? ["Coloque pelo menos uma foto em JPG ou PNG no produto."]
      : []),
    ...(partes.pacote ? problemasDoPacote(p.pacote) : []),
    ...(partes.fiscal
      ? semFiscalShopee(p.fiscal)
        ? ["Preencha os dados fiscais."]
        : problemasDoFiscal(p.fiscal)
      : []),
    ...(partes.preco ? problemasDoPreco(p.precos, p.limites) : []),
  ];
}

/** Corpo do update_item, só com o que ela marcou. null quando só o preço muda. */
export function corpoDaAtualizacao(p: {
  itemId: string;
  partes: Partes;
  titulo: string;
  descricao: string;
  imagens: string[];
  pacote: Partial<Pacote>;
  fiscal: DadosFiscais;
}) {
  const { texto, fotos, pacote } = p.partes;
  const fiscal = p.partes.fiscal ? fiscalDoCorpo(p.fiscal) : null;
  if (!texto && !fotos && !pacote && !fiscal) return null;
  return {
    item_id: Number(p.itemId),
    ...(texto ? { item_name: p.titulo.trim(), description: p.descricao.trim() } : {}),
    ...(fotos ? { image: { image_id_list: p.imagens } } : {}),
    ...(pacote ? pacoteDoCorpo(p.pacote as Pacote) : {}),
    ...(fiscal ? { tax_info: fiscal } : {}),
  };
}

/** Corpo do update_price. A chave é o sku externo: item, ou item:variação. */
export function corpoDoPreco(itemId: string, precos: Map<string, number>) {
  return {
    item_id: Number(itemId),
    price_list: [...precos].map(([sku, preco]) => ({
      model_id: Number(sku.split(":")[1] ?? 0),
      original_price: preco,
    })),
  };
}
