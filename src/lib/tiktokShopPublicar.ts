// Enviar um produto da Pólia para o TikTok Shop como rascunho (Fase 7, VND-09).
// Puro: sem rede nem banco. A tela e as server functions usam as mesmas regras.
// Formatos da doc do Partner Center lida em 22/12/2026 (Create Product 202309).
// Plano: docs/plano-fase7-anuncios-tiktok.md.

export const LIMITES_TIKTOK = {
  tituloMax: 300,
  descricaoMax: 10_000,
  fotosMax: 9,
  fotoLadoMin: 300,
  fotoBytesMax: 10 * 1024 * 1024,
  variacaoMax: 50,
  pesoKgMax: 100,
  medidaCmMax: 300,
  precoMax: 1_000_000,
  quantidadeMax: 99_999,
} as const;

export interface AtributoCategoria {
  id: string;
  nome: string;
  opcoes: { id: string; nome: string }[];
  /** Aceita texto escrito além das opções. */
  texto: boolean;
}

export interface RespostaAtributo {
  id: string;
  /** Id de uma opção, quando ela escolheu da lista. */
  valorId?: string | null;
  texto?: string | null;
}

export interface ItemRascunho {
  /** null: produto sem variação nem estoque ligado. */
  skuId: string | null;
  codigo: string | null;
  /** Só o oficial, da GS1. */
  ean?: string | null;
  variacao: string | null;
  preco: number;
  quantidade: number;
}

export interface Pacote {
  pesoKg: number;
  alturaCm: number;
  larguraCm: number;
  comprimentoCm: number;
}

const escaparHtml = (t: string) =>
  t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** A descrição da Pólia é texto puro; o TikTok pede HTML. Linha em branco separa parágrafo. */
export function descricaoHtml(texto: string): string {
  return texto
    .replace(/\r\n?/g, "\n")
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${escaparHtml(p).replace(/\n/g, "<br>")}</p>`)
    .join("");
}

/** Só as obrigatórias de ficha do produto; variação e opcionais ficam de fora. */
export function atributosObrigatorios(
  atributos: Array<{
    id?: string;
    name?: string;
    type?: string;
    /** A API escreve assim mesmo ("requried"). */
    is_requried?: boolean;
    is_required?: boolean;
    is_customizable?: boolean;
    values?: Array<{ id?: string; name?: string }>;
  }>,
): AtributoCategoria[] {
  return atributos
    .filter((a) => a.id && a.type !== "SALES_PROPERTY" && (a.is_requried || a.is_required))
    .map((a) => ({
      id: a.id!,
      nome: a.name?.trim() || "Informação da categoria",
      opcoes: (a.values ?? [])
        .filter((v) => v.id && v.name)
        .map((v) => ({ id: v.id!, nome: v.name! })),
      texto: !!a.is_customizable || !(a.values ?? []).length,
    }));
}

export function atributosSemResposta(
  obrigatorios: AtributoCategoria[],
  respostas: RespostaAtributo[],
): string[] {
  return obrigatorios
    .filter((a) => {
      const r = respostas.find((x) => x.id === a.id);
      if (!r) return true;
      if (r.valorId) return !a.opcoes.some((o) => o.id === r.valorId);
      return !(a.texto && r.texto?.trim());
    })
    .map((a) => a.nome);
}

/** O que falta antes de enviar, em frase que vai para a tela. Lista vazia libera o envio. */
export function problemasDoRascunho(p: {
  titulo: string;
  descricao: string;
  categoriaId: string | null;
  fotos: number;
  pacote: Partial<Pacote>;
  itens: ItemRascunho[];
}): string[] {
  const faltas: string[] = [];
  const titulo = p.titulo.trim();
  if (!titulo) faltas.push("Escreva o título do anúncio.");
  else if (titulo.length > LIMITES_TIKTOK.tituloMax)
    faltas.push(`O título passa de ${LIMITES_TIKTOK.tituloMax} letras.`);
  if (!p.descricao.trim()) faltas.push("Escreva a descrição do anúncio.");
  else if (descricaoHtml(p.descricao).length > LIMITES_TIKTOK.descricaoMax)
    faltas.push("A descrição está grande demais para o TikTok.");
  if (!p.categoriaId) faltas.push("Falta a categoria do TikTok.");
  if (p.fotos < 1) faltas.push("Coloque pelo menos uma foto no produto.");
  const positivo = (v: number | undefined) => typeof v === "number" && Number.isFinite(v) && v > 0;
  if (!positivo(p.pacote.pesoKg)) faltas.push("Preencha o peso do pacote pronto para envio.");
  if (![p.pacote.alturaCm, p.pacote.larguraCm, p.pacote.comprimentoCm].every(positivo))
    faltas.push("Preencha altura, largura e comprimento do pacote.");
  // Os mesmos tetos da validação do servidor: sem eles a tela só diz que não enviou.
  if ((p.pacote.pesoKg ?? 0) > LIMITES_TIKTOK.pesoKgMax)
    faltas.push("O peso é em quilos: 200 gramas se escreve 0,2.");
  if (
    [p.pacote.alturaCm, p.pacote.larguraCm, p.pacote.comprimentoCm].some(
      (v) => (v ?? 0) > LIMITES_TIKTOK.medidaCmMax,
    )
  )
    faltas.push(`As medidas são em centímetros e vão até ${LIMITES_TIKTOK.medidaCmMax}.`);
  if (p.itens.some((i) => i.preco > LIMITES_TIKTOK.precoMax))
    faltas.push("Confira o preço: o valor está alto demais.");
  if (p.itens.some((i) => i.quantidade > LIMITES_TIKTOK.quantidadeMax))
    faltas.push(`O estoque vai até ${LIMITES_TIKTOK.quantidadeMax}.`);
  if (!p.itens.length) faltas.push("O produto não tem o que anunciar.");
  if (p.itens.some((i) => !(Number.isFinite(i.preco) && i.preco > 0)))
    faltas.push("Preencha o preço de cada item.");
  if (p.itens.some((i) => !(Number.isInteger(i.quantidade) && i.quantidade >= 0)))
    faltas.push("Preencha o estoque de cada item com um número inteiro.");
  if (p.itens.length > 1 && p.itens.some((i) => !i.variacao?.trim()))
    faltas.push("Dê um nome a cada variação no cadastro do produto.");
  if (p.itens.some((i) => (i.variacao?.length ?? 0) > LIMITES_TIKTOK.variacaoMax))
    faltas.push(`Nome de variação vai até ${LIMITES_TIKTOK.variacaoMax} letras.`);
  return faltas;
}

const tipoDoCodigo = (ean: string) =>
  ean.length === 14 ? "GTIN" : ean.length === 12 ? "UPC" : "EAN";

/** Corpo do Create Product. Sempre rascunho: quem publica é ela, no TikTok. */
export function corpoDoRascunho(p: {
  titulo: string;
  descricao: string;
  categoriaId: string;
  imagens: string[];
  pacote: Pacote;
  itens: ItemRascunho[];
  nomeDoEixo: string;
  depositoId: string;
  atributos: AtributoCategoria[];
  respostas: RespostaAtributo[];
  chave: string;
}) {
  const comVariacao = p.itens.length > 1;
  const fichas = p.atributos.flatMap((a) => {
    const r = p.respostas.find((x) => x.id === a.id);
    if (!r) return [];
    const opcao = a.opcoes.find((o) => o.id === r.valorId);
    const valor = opcao
      ? { id: opcao.id, name: opcao.nome }
      : r.texto?.trim()
        ? { name: r.texto.trim() }
        : null;
    return valor ? [{ id: a.id, values: [valor] }] : [];
  });
  const centimetros = (v: number) => String(Math.max(1, Math.ceil(v)));
  return {
    save_mode: "AS_DRAFT" as const,
    title: p.titulo.trim(),
    description: descricaoHtml(p.descricao),
    category_id: p.categoriaId,
    main_images: p.imagens.slice(0, LIMITES_TIKTOK.fotosMax).map((uri) => ({ uri })),
    package_weight: { value: String(Math.round(p.pacote.pesoKg * 1000) / 1000), unit: "KILOGRAM" },
    package_dimensions: {
      length: centimetros(p.pacote.comprimentoCm),
      width: centimetros(p.pacote.larguraCm),
      height: centimetros(p.pacote.alturaCm),
      unit: "CENTIMETER",
    },
    ...(fichas.length ? { product_attributes: fichas } : {}),
    skus: p.itens.map((i) => ({
      ...(comVariacao
        ? { sales_attributes: [{ name: p.nomeDoEixo, value_name: i.variacao!.trim() }] }
        : {}),
      ...(i.codigo ? { seller_sku: i.codigo } : {}),
      ...(i.ean ? { identifier_code: { code: i.ean, type: tipoDoCodigo(i.ean) } } : {}),
      price: { amount: i.preco.toFixed(2), currency: "BRL" },
      inventory: [{ warehouse_id: p.depositoId, quantity: i.quantidade }],
    })),
    idempotency_key: p.chave,
  };
}

/** Depósito de venda padrão e ativo da loja; sem padrão, o primeiro ativo. */
export function depositoDeVenda(
  depositos: Array<{ id?: string; type?: string; effect_status?: string; is_default?: boolean }>,
): string | null {
  const ativos = depositos.filter(
    (d) =>
      d.id &&
      (d.effect_status ?? "ENABLED") === "ENABLED" &&
      (d.type ?? "SALES_WAREHOUSE") === "SALES_WAREHOUSE",
  );
  return (ativos.find((d) => d.is_default) ?? ativos[0])?.id ?? null;
}

/**
 * Chave de idempotência do envio, em formato de UUID: repetir o mesmo envio dá a
 * mesma chave (não duplica o rascunho); corrigir qualquer campo dá outra.
 */
export async function chaveDoEnvio(envio: unknown): Promise<string> {
  const bytes = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(JSON.stringify(envio)),
  );
  const h = Array.from(new Uint8Array(bytes).slice(0, 16), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export interface CategoriaApi {
  id?: string;
  parent_id?: string;
  local_name?: string;
  is_leaf?: boolean;
  permission_statuses?: string[];
}

const semAcento = (t: string) =>
  t
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

/**
 * Procura na árvore do TikTok: só categoria final e sem convite, com todas as
 * palavras no caminho inteiro. Quem casa no próprio nome vem primeiro.
 */
export function filtrarCategorias(
  arvore: CategoriaApi[],
  termo: string,
  limite = 30,
): Array<{ id: string; nome: string }> {
  const palavras = semAcento(termo).split(/\s+/).filter(Boolean);
  if (!palavras.length) return [];
  const porId = new Map(arvore.filter((c) => c.id).map((c) => [c.id!, c]));
  const caminho = (c: CategoriaApi) => {
    const nomes: string[] = [];
    // O teto de voltas protege de um pai que aponte para o próprio filho.
    for (let atual: CategoriaApi | undefined = c, i = 0; atual && i < 10; i++) {
      if (atual.local_name) nomes.unshift(atual.local_name);
      atual = atual.parent_id ? porId.get(atual.parent_id) : undefined;
    }
    return nomes.join(" > ");
  };
  return arvore
    .filter((c) => c.id && c.is_leaf && !c.permission_statuses?.includes("INVITE_ONLY"))
    .map((c) => ({ id: c.id!, nome: caminho(c), folha: semAcento(c.local_name ?? "") }))
    .filter((c) => palavras.every((p) => semAcento(c.nome).includes(p)))
    .sort(
      (a, b) =>
        Number(palavras.some((p) => b.folha.includes(p))) -
          Number(palavras.some((p) => a.folha.includes(p))) ||
        a.nome.localeCompare(b.nome, "pt-BR"),
    )
    .slice(0, limite)
    .map(({ id, nome }) => ({ id, nome }));
}
