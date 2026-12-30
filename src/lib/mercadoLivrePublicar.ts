// Anunciar um produto da Pólia no Mercado Livre (VND-46). Puro: sem rede nem
// banco. A tela e as server functions usam as mesmas regras.
// O anúncio é conferido antes em POST /items/validate e, criado, é pausado na
// hora: quem coloca no ar é ela.

export const LIMITES_ML = {
  tituloMax: 60,
  descricaoMax: 50_000,
  fotoLadoMin: 500,
  // Tetos do cadastro da Pólia: as medidas ficam guardadas no produto.
  pesoKgMax: 100,
  medidaCmMax: 200,
  precoMax: 1_000_000,
  quantidadeMax: 99_999,
  prazoMax: 45,
} as const;

export const TIPOS_ANUNCIO = [
  { id: "gold_special", nome: "Clássico" },
  { id: "gold_pro", nome: "Premium (parcelamento sem juros, tarifa maior)" },
] as const;
export type TipoAnuncio = (typeof TIPOS_ANUNCIO)[number]["id"];

export interface CampoFicha {
  id: string;
  nome: string;
  opcoes: { id: string; nome: string }[];
  /** Aceita texto escrito, além das opções. */
  texto: boolean;
  /** Medida: o número vai com esta unidade. */
  unidade: string | null;
  obrigatorio: boolean;
}

export interface RespostaFicha {
  id: string;
  valorId?: string | null;
  texto?: string | null;
}

export interface Pacote {
  pesoKg: number;
  alturaCm: number;
  larguraCm: number;
  comprimentoCm: number;
}

export interface AtributoApiMl {
  id?: string;
  name?: string;
  tags?: Record<string, unknown> | string[];
  value_type?: string;
  values?: Array<{ id?: string; name?: string }>;
  default_unit?: string;
}

/** A Pólia preenche sozinha, ou o Mercado Livre não deixa a vendedora escrever. */
const FORA_DA_FICHA = /^(SELLER_SKU|SELLER_PACKAGE_.*|ITEM_CONDITION|GTIN|EMPTY_GTIN_REASON)$/;

function temTag(a: AtributoApiMl, tag: string): boolean {
  return Array.isArray(a.tags) ? a.tags.includes(tag) : !!a.tags?.[tag];
}

const campo = (a: AtributoApiMl, obrigatorio: boolean): CampoFicha => {
  const opcoes = (a.values ?? [])
    .filter((v) => v.id && v.name)
    .map((v) => ({ id: v.id!, nome: v.name! }));
  return {
    id: a.id!,
    nome: a.name?.trim() || "Informação da categoria",
    opcoes,
    texto: !opcoes.length || a.value_type === "string",
    unidade: a.value_type === "number_unit" ? (a.default_unit ?? null) : null,
    obrigatorio,
  };
};

/** Tipos que a tela sabe perguntar. */
const TIPOS_DA_TELA = ["string", "number", "number_unit", "list", "boolean"];

/** A categoria tem lugar para o código de barras. */
export const aceitaGtin = (atributos: AtributoApiMl[]) => atributos.some((a) => a.id === "GTIN");

/**
 * Os campos da categoria, obrigatórios primeiro. Onde ela pede código de barras e o
 * produto não tem EAN oficial, entra o motivo de não ter (EMPTY_GTIN_REASON).
 */
export function camposDaFicha(atributos: AtributoApiMl[], temEan = false): CampoFicha[] {
  const obrigatorio = (a: AtributoApiMl) =>
    ["required", "catalog_required", "new_required"].some((t) => temTag(a, t));
  const pedeGtin = atributos.some(
    (a) => a.id === "GTIN" && (obrigatorio(a) || temTag(a, "conditional_required")),
  );
  const campos = atributos.flatMap((a) => {
    if (!a.id) return [];
    if (a.id === "EMPTY_GTIN_REASON")
      return pedeGtin && !temEan && a.values?.length ? [campo(a, true)] : [];
    if (FORA_DA_FICHA.test(a.id) || ["read_only", "fixed", "inferred"].some((t) => temTag(a, t)))
      return [];
    if (obrigatorio(a)) return [campo(a, true)];
    return !temTag(a, "hidden") && TIPOS_DA_TELA.includes(a.value_type ?? "")
      ? [campo(a, false)]
      : [];
  });
  return [...campos.filter((c) => c.obrigatorio), ...campos.filter((c) => !c.obrigatorio)];
}

export function fichaSemResposta(campos: CampoFicha[], respostas: RespostaFicha[]): string[] {
  return campos
    .filter((c) => {
      const r = respostas.find((x) => x.id === c.id);
      // Opcional em branco passa; preenchido errado, não.
      if (!c.obrigatorio && !r?.valorId && !r?.texto?.trim()) return false;
      if (r?.valorId) return !c.opcoes.some((o) => o.id === r.valorId);
      if (!c.texto || !r?.texto?.trim()) return true;
      return !!c.unidade && !(Number(r.texto.trim().replace(",", ".")) > 0);
    })
    .map((c) => c.nome);
}

export interface AnuncioParaEnviar {
  titulo: string;
  descricao: string;
  categoriaId: string | null;
  fotos: number;
  pacote: Partial<Pacote>;
  preco: number;
  quantidade: number;
  /** Dias para produzir antes de postar; 0 = pronta entrega. */
  prazoDias: number;
}

/** O que falta antes de enviar, em frase que vai para a tela. Vazia libera. */
export function problemasDoAnuncio(p: AnuncioParaEnviar): string[] {
  const faltas: string[] = [];
  const titulo = p.titulo.trim();
  if (!titulo) faltas.push("Escreva o título do anúncio.");
  else if (titulo.length > LIMITES_ML.tituloMax)
    faltas.push(`O título vai até ${LIMITES_ML.tituloMax} letras.`);
  if (!p.descricao.trim()) faltas.push("Escreva a descrição do anúncio.");
  else if (p.descricao.length > LIMITES_ML.descricaoMax)
    faltas.push("A descrição está grande demais.");
  if (!p.categoriaId) faltas.push("Escolha a categoria do Mercado Livre.");
  if (p.fotos < 1) faltas.push("Coloque pelo menos uma foto no produto.");
  const positivo = (v: number | undefined) => typeof v === "number" && Number.isFinite(v) && v > 0;
  const { pesoKg, alturaCm, larguraCm, comprimentoCm } = p.pacote;
  if (!positivo(pesoKg)) faltas.push("Preencha o peso do pacote pronto para envio.");
  else if (pesoKg! > LIMITES_ML.pesoKgMax)
    faltas.push("O peso é em quilos: 200 gramas se escreve 0,2.");
  const medidas = [alturaCm, larguraCm, comprimentoCm];
  if (!medidas.every(positivo)) faltas.push("Preencha altura, largura e comprimento do pacote.");
  else if (medidas.some((v) => v! > LIMITES_ML.medidaCmMax))
    faltas.push(`As medidas são em centímetros e vão até ${LIMITES_ML.medidaCmMax}.`);
  if (!positivo(p.preco)) faltas.push("Preencha o preço.");
  else if (p.preco > LIMITES_ML.precoMax) faltas.push("Confira o preço: o valor está alto demais.");
  if (!(Number.isInteger(p.quantidade) && p.quantidade >= 1))
    faltas.push("Preencha a quantidade com um número inteiro, a partir de 1.");
  else if (p.quantidade > LIMITES_ML.quantidadeMax)
    faltas.push(`A quantidade vai até ${LIMITES_ML.quantidadeMax}.`);
  if (!(Number.isInteger(p.prazoDias) && p.prazoDias >= 0 && p.prazoDias <= LIMITES_ML.prazoMax))
    faltas.push(`O prazo de produção vai de 0 a ${LIMITES_ML.prazoMax} dias.`);
  return faltas;
}

/** Código do anúncio. Sem código no cadastro, um fixo por produto: acha o repetido. */
export const codigoDoAnuncio = (codigo: string | null, produtoId: string) =>
  codigo?.trim() || `POLIA-${produtoId.slice(0, 13).toUpperCase()}`;

/** "familia": modelo novo (User Products), em que o Mercado Livre monta o título. */
export type ModoTitulo = "familia" | "titulo";

export function corpoDoAnuncio(p: {
  modo: ModoTitulo;
  titulo: string;
  categoriaId: string;
  tipo: TipoAnuncio;
  preco: number;
  quantidade: number;
  prazoDias: number;
  fotos: string[];
  codigo: string;
  /** Só o oficial, da GS1, e só onde a categoria aceita. */
  ean?: string | null;
  pacote: Pacote;
  campos: CampoFicha[];
  respostas: RespostaFicha[];
  /** O que distingue este anúncio dos irmãos da mesma família (a variação). */
  combinacao?: AtributoDaVariacao[];
}) {
  const ficha = p.campos.flatMap((c) => {
    const r = p.respostas.find((x) => x.id === c.id);
    const opcao = c.opcoes.find((o) => o.id === r?.valorId);
    if (opcao) return [{ id: c.id, value_id: opcao.id, value_name: opcao.nome }];
    const texto = r?.texto?.trim();
    if (!texto) return [];
    return [
      { id: c.id, value_name: c.unidade ? `${texto.replace(",", ".")} ${c.unidade}` : texto },
    ];
  });
  const cm = (v: number) => `${Math.max(1, Math.ceil(v))} cm`;
  return {
    ...(p.modo === "familia" ? { family_name: p.titulo.trim() } : { title: p.titulo.trim() }),
    category_id: p.categoriaId,
    price: Math.round(p.preco * 100) / 100,
    currency_id: "BRL",
    available_quantity: p.quantidade,
    buying_mode: "buy_it_now",
    condition: "new",
    listing_type_id: p.tipo,
    pictures: p.fotos.map((source) => ({ source })),
    attributes: [
      ...ficha,
      ...(p.combinacao ?? []),
      { id: "SELLER_SKU", value_name: p.codigo },
      ...(p.ean ? [{ id: "GTIN", value_name: p.ean }] : []),
      // Arredonda antes do teto: 0,2 kg * 1000 pode dar 200,00000000000003.
      {
        id: "SELLER_PACKAGE_WEIGHT",
        value_name: `${Math.max(1, Math.ceil(Math.round(p.pacote.pesoKg * 1e6) / 1e3))} g`,
      },
      { id: "SELLER_PACKAGE_HEIGHT", value_name: cm(p.pacote.alturaCm) },
      { id: "SELLER_PACKAGE_WIDTH", value_name: cm(p.pacote.larguraCm) },
      { id: "SELLER_PACKAGE_LENGTH", value_name: cm(p.pacote.comprimentoCm) },
    ],
    ...(p.prazoDias > 0
      ? { sale_terms: [{ id: "MANUFACTURING_TIME", value_name: `${p.prazoDias} dias` }] }
      : {}),
    shipping: { mode: "me2", local_pick_up: false, free_shipping: false },
  };
}

type Causa = { code?: string | number; type?: string; message?: string };

const PENDENCIAS_DA_CONTA: Record<string, string> = {
  address_pending: "falta completar o endereço",
  phone_pending: "falta completar o telefone",
  identification_pending: "falta conferir o CPF ou CNPJ",
  rejected_by_regulations: "falta concluir a verificação de identidade",
  restrictions_coliving: "a conta está sem permissão para anunciar por outros sistemas",
};

/** A conta não pode anunciar: diz a pendência, ou onde procurar quando não vier. */
function contaSemPermissao(causas: Causa[], error: string | null): string | null {
  const codigos = causas.map((c) => String(c.code ?? ""));
  const daConta = [error ?? "", ...codigos].some((t) => t.includes("unable_to_list"));
  const pendencias = codigos.flatMap((c) => PENDENCIAS_DA_CONTA[c] ?? []);
  if (!daConta && !pendencias.length) return null;
  const quais = pendencias.length
    ? [...new Set(pendencias)].join(" e ")
    : "confira endereço, telefone, CPF ou CNPJ e verificação de identidade";
  return `a conta de vendedora ainda não pode anunciar. No Mercado Livre, ${quais}. Depois, tente de novo.`;
}

/** Só avisos, nenhum erro: pela regra do Mercado Livre, aviso não impede o anúncio. */
export const soAvisos = (causas: Causa[] | undefined) =>
  !!causas?.length && causas.every((c) => c.type === "warning");

/**
 * O que impede o anúncio, em até três frases do Mercado Livre. Causa sem frase
 * aparece pelo código; sem erro nenhum, entram os avisos: melhor que "Validation error".
 */
export function motivoDaRecusa(causas: Causa[] | undefined, error: string | null): string {
  const daConta = contaSemPermissao(causas ?? [], error);
  if (daConta) return daConta;
  const frases = (lista: Causa[]) =>
    [...new Set(lista.map((c) => c.message?.trim() || String(c.code ?? "")).filter(Boolean))]
      .slice(0, 3)
      .join(" ")
      .slice(0, 500);
  const todas = causas ?? [];
  return (
    frases(todas.filter((c) => c.type !== "warning")) || frases(todas) || error || "sem motivo"
  );
}

/** A recusa foi pelo jeito de mandar o nome? Então vale tentar no outro modelo. */
export function recusouOModelo(causas: Causa[] | undefined, error: string | null): boolean {
  const tudo = [error ?? "", ...(causas ?? []).map((c) => `${c.code ?? ""} ${c.message ?? ""}`)];
  return /family_name|user.?product|\btitle\b.*(invalid|not allowed)|(invalid|not allowed).*\btitle\b/i.test(
    tudo.join(" "),
  );
}

// ── Variações (ONE-288) ───────────────────────────────────────────────────
// No modelo de família (User Products) cada variação é um anúncio com o mesmo
// family_name e preço próprio. No modelo antigo é um anúncio com a lista
// "variations", e o Mercado Livre cobra um preço só.

/** Cada variação vira chamadas ao Mercado Livre: o teto cabe num pedido do Worker. */
export const VARIACOES_MAX = 20;

/** `id` quando a categoria tem o campo; senão o nome que a marca deu. */
export type AtributoDaVariacao = { id?: string; name?: string; value_name: string };

export interface VariacaoMl {
  skuId: string;
  nome: string;
  /** O valor em cada opção, na ordem dos eixos. */
  valores: string[];
  preco: number;
  quantidade: number;
  codigo: string;
  ean?: string | null;
}

/** Opções do cadastro (Loja da marca) ou, no cadastro comum, uma opção só. */
export function eixosDasVariacoes(
  eixosDoBanco: unknown,
  skus: Array<{ variacao: string | null; opcoes?: unknown }>,
): { eixos: string[]; valores: string[][] } {
  const eixos = Array.isArray(eixosDoBanco) ? eixosDoBanco.map(String) : [];
  const valores = skus.map((s) =>
    eixos.map((e) => String((s.opcoes as Record<string, unknown> | null)?.[e] ?? "").trim()),
  );
  if (eixos.length && valores.every((v) => v.every(Boolean))) return { eixos, valores };
  return { eixos: ["Versão"], valores: skus.map((s) => [s.variacao?.trim() ?? ""]) };
}

const semAcento = (t: string) =>
  t
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLocaleLowerCase("pt-BR");

/** Campo da categoria que aceita variar e tem o mesmo nome da opção ("Cor"). */
export function campoDoEixo(atributos: AtributoApiMl[], eixo: string): string | null {
  const achado = atributos.find(
    (a) => a.id && temTag(a, "allow_variations") && semAcento(a.name ?? "") === semAcento(eixo),
  );
  return achado?.id ?? null;
}

export function combinacaoDaVariacao(
  atributos: AtributoApiMl[],
  eixos: string[],
  valores: string[],
): AtributoDaVariacao[] {
  return eixos.map((eixo, n) => {
    const id = campoDoEixo(atributos, eixo);
    return id ? { id, value_name: valores[n] } : { name: eixo, value_name: valores[n] };
  });
}

export function problemasDasVariacoes(variacoes: VariacaoMl[]): string[] {
  const faltas: string[] = [];
  if (variacoes.length > VARIACOES_MAX)
    faltas.push(`A Pólia envia até ${VARIACOES_MAX} variações por produto.`);
  if (variacoes.some((v) => v.valores.some((x) => !x)))
    faltas.push("Dê um nome a cada variação no cadastro do produto.");
  if (new Set(variacoes.map((v) => semAcento(v.valores.join("/")))).size !== variacoes.length)
    faltas.push("Tem duas variações iguais no cadastro do produto.");
  if (variacoes.some((v) => !(v.preco > 0 && v.preco <= LIMITES_ML.precoMax)))
    faltas.push("Preencha o preço de cada variação.");
  if (
    variacoes.some(
      (v) =>
        !(Number.isInteger(v.quantidade) && v.quantidade >= 1) ||
        v.quantidade > LIMITES_ML.quantidadeMax,
    )
  )
    faltas.push("Preencha a quantidade de cada variação com um número inteiro, a partir de 1.");
  return faltas;
}

export const precosDiferentes = (variacoes: { preco: number }[]) =>
  new Set(variacoes.map((v) => Math.round(v.preco * 100))).size > 1;

export const AVISO_PRECO_UNICO =
  "Essa conta do Mercado Livre usa um preço só para todas as variações. Deixe os preços iguais, ou cadastre cada versão como um produto separado.";

/** Corpo do modelo antigo: o anúncio vai uma vez, com a lista de variações. */
export function corpoComVariacoes(
  base: Parameters<typeof corpoDoAnuncio>[0],
  atributos: AtributoApiMl[],
  eixos: string[],
  variacoes: VariacaoMl[],
) {
  const preco = variacoes[0].preco;
  const corpo = corpoDoAnuncio({ ...base, preco, ean: null, combinacao: [] });
  const { available_quantity: _, attributes, ...resto } = corpo;
  return {
    ...resto,
    attributes: attributes.filter((a) => a.id !== "SELLER_SKU"),
    variations: variacoes.map((v) => ({
      attribute_combinations: combinacaoDaVariacao(atributos, eixos, v.valores),
      price: resto.price,
      available_quantity: v.quantidade,
      picture_ids: base.fotos,
      attributes: [
        { id: "SELLER_SKU", value_name: v.codigo },
        ...(v.ean ? [{ id: "GTIN", value_name: v.ean }] : []),
      ],
    })),
  };
}
