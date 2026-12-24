/**
 * Ficha do anúncio (VND-49): os dados do produto que os marketplaces pedem e que o
 * cadastro não tinha. Tudo opcional. Puro: sem rede nem banco.
 */
export interface FichaAnuncio {
  marca: string;
  modelo: string;
  material: string;
  cor: string;
  /** Medidas da peça, sem a embalagem, em centímetros. */
  alturaCm: string;
  larguraCm: string;
  comprimentoCm: string;
  unidades: string;
  /** "Quantidade de folhas: 80". O nome igual ao do marketplace preenche o campo dele. */
  extras: { nome: string; valor: string }[];
}

export const EXTRAS_MAX = 15;
const TEXTO_MAX = 120;

export const fichaVazia = (): FichaAnuncio => ({
  marca: "",
  modelo: "",
  material: "",
  cor: "",
  alturaCm: "",
  larguraCm: "",
  comprimentoCm: "",
  unidades: "",
  extras: [],
});

const texto = (v: unknown) => (typeof v === "string" ? v.slice(0, TEXTO_MAX) : "");

/** O jsonb do banco é entrada não confiável: só as chaves conhecidas, como texto. */
export function lerFichaAnuncio(bruto: unknown): FichaAnuncio {
  const f = fichaVazia();
  if (!bruto || typeof bruto !== "object") return f;
  const b = bruto as Record<string, unknown>;
  for (const k of Object.keys(f) as Array<keyof FichaAnuncio>)
    if (k !== "extras") f[k] = texto(b[k]);
  if (Array.isArray(b.extras))
    f.extras = b.extras
      .filter((e): e is Record<string, unknown> => !!e && typeof e === "object")
      .map((e) => ({ nome: texto(e.nome), valor: texto(e.valor) }))
      .slice(0, EXTRAS_MAX);
  return f;
}

/** Grava só o que foi preenchido: vazio vira `{}`. */
export function fichaParaSalvar(f: FichaAnuncio): Record<string, unknown> {
  const { extras, ...campos } = f;
  const linhas = extras
    .map((e) => ({ nome: e.nome.trim(), valor: e.valor.trim() }))
    .filter((e) => e.nome && e.valor);
  return {
    ...Object.fromEntries(
      Object.entries(campos)
        .map(([k, v]) => [k, v.trim()])
        .filter(([, v]) => v),
    ),
    ...(linhas.length ? { extras: linhas } : {}),
  };
}

const numero = (t: string) => Number(t.trim().replace(",", "."));

/** Formato do que foi preenchido. Campo vazio nunca é erro. */
export function problemaDaFicha(f: FichaAnuncio): string | null {
  if (
    [f.alturaCm, f.larguraCm, f.comprimentoCm].some(
      (m) => m.trim() && !(numero(m) > 0 && numero(m) <= 1000),
    )
  )
    return "As medidas da peça são em centímetros, só números.";
  const un = f.unidades.trim();
  if (un && !(Number.isInteger(numero(un)) && numero(un) >= 1 && numero(un) <= 9999))
    return "Unidades por embalagem é um número inteiro, a partir de 1.";
  if (f.extras.some((e) => !e.nome.trim() !== !e.valor.trim()))
    return "Em outras características, preencha o nome e o valor, ou tire a linha.";
  return null;
}

/** Peso, medidas da embalagem e prazo, para quem não tem a Loja da marca. */
export interface EnvioDoProduto {
  pesoKg: string;
  alturaCm: string;
  larguraCm: string;
  comprimentoCm: string;
  prazo: string;
}

export function problemaDoEnvio(e: EnvioDoProduto): string | null {
  if (e.pesoKg.trim() && !(numero(e.pesoKg) > 0 && numero(e.pesoKg) <= 100))
    return "O peso do pacote é em quilos: 200 gramas se escreve 0,2.";
  if (
    [e.alturaCm, e.larguraCm, e.comprimentoCm].some(
      (m) => m.trim() && !(numero(m) > 0 && numero(m) <= 200),
    )
  )
    return "As medidas do pacote são em centímetros e vão até 200.";
  const p = e.prazo.trim();
  if (p && !(Number.isInteger(numero(p)) && numero(p) >= 1 && numero(p) <= 120))
    return "O prazo vai de 1 a 120 dias úteis.";
  return null;
}

export const envioParaSalvar = (e: EnvioDoProduto) => {
  const n = (t: string) => (t.trim() ? numero(t) : null);
  return {
    peso_kg: n(e.pesoKg),
    altura_cm: n(e.alturaCm),
    largura_cm: n(e.larguraCm),
    comprimento_cm: n(e.comprimentoCm),
    prazo_dias_uteis: n(e.prazo),
  };
};

// ── Preencher a ficha do marketplace ──────────────────────────────────────

/** O campo de qualquer marketplace, no mínimo que o preenchimento usa. */
export interface CampoComum {
  id: string;
  nome: string;
  opcoes: { id: string; nome: string }[];
  /** Aceita texto escrito. */
  texto: boolean;
  /** Vazio: não é medida. */
  unidades: string[];
  tipo?: "texto" | "numero" | "data";
}

export interface RespostaComum {
  id: string;
  valorId?: string | null;
  texto?: string | null;
  unidade?: string | null;
}

export interface DadosParaPreencher {
  ficha: FichaAnuncio;
  /** "Detalhes" da Loja da marca: também servem, pelo nome. */
  detalhes: { nome: string; valor: string }[];
  /** Nome do negócio, quando a ficha não diz a marca. */
  marcaPadrao: string;
  /** O que foi respondido neste canal: para este produto e no último da categoria. */
  doProduto: RespostaComum[];
  daCategoria: RespostaComum[];
}

const simples = (t: string) =>
  t
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

type Papel =
  | "marca"
  | "modelo"
  | "material"
  | "cor"
  | "altura"
  | "largura"
  | "comprimento"
  | "unidades"
  | "formato";

const POR_ID: Record<string, Papel> = {
  BRAND: "marca",
  MANUFACTURER: "marca",
  MODEL: "modelo",
  MATERIAL: "material",
  COLOR: "cor",
  MAIN_COLOR: "cor",
  HEIGHT: "altura",
  WIDTH: "largura",
  LENGTH: "comprimento",
  UNITS_PER_PACK: "unidades",
  SALE_FORMAT: "formato",
};
const POR_NOME: Array<[RegExp, Papel]> = [
  [/^(marca|fabricante)$/, "marca"],
  [/^modelo$/, "modelo"],
  [/^materia(l|is)( principal)?$/, "material"],
  [/^cor( principal)?$/, "cor"],
  [/^altura( do produto)?$/, "altura"],
  [/^largura( do produto)?$/, "largura"],
  [/^comprimento( do produto)?$/, "comprimento"],
  [/^(quantidade|unidades|itens) por (pacote|embalagem|kit)$/, "unidades"],
];
const papelDe = (c: CampoComum) =>
  POR_ID[c.id] ?? POR_NOME.find(([r]) => r.test(simples(c.nome)))?.[1] ?? null;

/** Muda de uma peça para outra: resposta de outro produto não serve. */
const DE_CADA_PECA =
  /modelo|\bcor\b|\bcores\b|material|materiais|altura|largura|comprimento|profundidade|diametro|desenho|estampa|personagem|tema|linha|colecao|capacidade|volume|peso|quantidade|unidades|itens|formato|tamanho|titulo|autor/;

const ESCALA: Record<string, [string, number]> = {
  mm: ["m", 0.001],
  cm: ["m", 0.01],
  m: ["m", 1],
  g: ["kg", 0.001],
  kg: ["kg", 1],
  ml: ["l", 0.001],
  l: ["l", 1],
};

/** "325 ml" num campo em L vira 0,325. Unidade que não converte não é chutada. */
function medidaPara(unidades: string[], valor: string): { texto: string; unidade: string } | null {
  const m = /^(\d+(?:[.,]\d+)?)\s*(\p{L}*)$/u.exec(valor.trim());
  if (!m) return null;
  const n = numero(m[1]);
  if (!(n > 0)) return null;
  const pronto = (v: number, unidade: string) => ({
    texto: String(Math.round(v * 1000) / 1000).replace(".", ","),
    unidade,
  });
  const de = m[2].toLowerCase();
  if (!de) return unidades.length === 1 ? pronto(n, unidades[0]) : null;
  const igual = unidades.find((u) => u.toLowerCase() === de);
  if (igual) return pronto(n, igual);
  for (const u of unidades) {
    const [a, b] = [ESCALA[de], ESCALA[u.toLowerCase()]];
    if (a && b && a[0] === b[0]) return pronto((n * a[1]) / b[1], u);
  }
  return null;
}

function responder(c: CampoComum, valor: string): RespostaComum | null {
  const v = valor.trim().slice(0, 200);
  if (!v) return null;
  const opcao = c.opcoes.find((o) => simples(o.nome) === simples(v));
  if (opcao) return { id: c.id, valorId: opcao.id };
  if (!c.texto || c.tipo === "data") return null;
  if (c.unidades.length) {
    const m = medidaPara(c.unidades, v);
    return m && { id: c.id, ...m };
  }
  if (c.tipo === "numero" && !Number.isFinite(numero(v))) return null;
  return { id: c.id, texto: v };
}

function doCadastro(c: CampoComum, d: DadosParaPreencher): RespostaComum | null {
  const nome = simples(c.nome);
  const extra = [...d.ficha.extras, ...d.detalhes].find((e) => simples(e.nome) === nome);
  if (extra) {
    const r = responder(c, extra.valor);
    if (r) return r;
  }
  const f = d.ficha;
  const cm = (v: string) => (v.trim() ? `${v.trim()} cm` : "");
  switch (papelDe(c)) {
    case "marca":
      return responder(c, f.marca);
    case "modelo":
      return responder(c, f.modelo);
    case "material":
      return responder(c, f.material);
    case "cor":
      return responder(c, f.cor);
    case "altura":
      return responder(c, cm(f.alturaCm));
    case "largura":
      return responder(c, cm(f.larguraCm));
    case "comprimento":
      return responder(c, cm(f.comprimentoCm));
    case "unidades":
      return responder(c, f.unidades);
    case "formato": {
      const n = numero(f.unidades || "0");
      const nomes = n === 1 ? ["Unidade"] : n > 1 ? ["Kit", "Pack"] : [];
      // Só da lista: formato escrito à mão não existe no marketplace.
      return nomes.map((x) => responder({ ...c, texto: false }, x)).find((r) => r) ?? null;
    }
    default:
      return null;
  }
}

/** A resposta guardada ainda vale? A lista do marketplace pode ter mudado. */
function guardada(c: CampoComum, respostas: RespostaComum[]): RespostaComum | null {
  const r = respostas.find((x) => x.id === c.id);
  if (!r) return null;
  if (r.valorId)
    return c.opcoes.some((o) => o.id === r.valorId) ? { id: c.id, valorId: r.valorId } : null;
  const escrito = r.texto?.trim();
  if (!escrito || !c.texto) return null;
  if (c.unidades.length > 1 && !c.unidades.includes(r.unidade ?? "")) return null;
  return { id: c.id, texto: escrito, ...(r.unidade ? { unidade: r.unidade } : {}) };
}

/**
 * O que já dá para responder, na ordem: cadastro, último envio deste produto, último
 * anúncio da mesma categoria (só o que não muda de peça para peça) e o nome do negócio.
 */
export function preencherFicha(campos: CampoComum[], d: DadosParaPreencher): RespostaComum[] {
  return campos.flatMap((c) => {
    const r =
      doCadastro(c, d) ??
      guardada(c, d.doProduto) ??
      (DE_CADA_PECA.test(simples(c.nome)) ? null : guardada(c, d.daCategoria)) ??
      (papelDe(c) === "marca" ? responder(c, d.marcaPadrao) : null);
    return r ? [r] : [];
  });
}
