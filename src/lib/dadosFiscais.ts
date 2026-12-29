/**
 * Dados da nota fiscal de um produto. No cadastro são opcionais; marketplace
 * (TikTok Shop, Shopee) só publica o anúncio com os obrigatórios preenchidos. As opções
 * são as da Central do Vendedor do TikTok Brasil (23/12/2026), que seguem as
 * tabelas da NF-e. A Pólia não sugere código: quem define é a contabilidade.
 */
export interface DadosFiscais {
  ncm: string;
  cest: string;
  /** Venda dentro do estado (5xxx) e para outro estado (6xxx). */
  cfopInterno: string;
  cfopExterno: string;
  exTipi: string;
  natureza: string[];
  pisCofins: string;
  origem: string;
  csosn: string;
  unidade: string;
  recopi: string;
  fci: string;
  aliquota: string;
  adicionais: string;
}

export const NATUREZAS = [
  { valor: "venda", rotulo: "Vendas (pedidos padrão)" },
  { valor: "bonus", rotulo: "Bônus (brindes ou amostras)" },
] as const;

export const ORIGENS = [
  ["0", "Nacional, exceto as dos códigos 3, 4, 5 e 8"],
  ["1", "Estrangeira, importação direta, exceto a do código 6"],
  ["2", "Estrangeira, comprada no Brasil, exceto a do código 7"],
  ["3", "Nacional, conteúdo importado acima de 40% e até 70%"],
  ["4", "Nacional, feita conforme os processos produtivos básicos"],
  ["5", "Nacional, conteúdo importado de até 40%"],
  ["6", "Estrangeira, importação direta, sem similar nacional (lista CAMEX)"],
  ["7", "Estrangeira, comprada no Brasil, sem similar nacional (lista CAMEX)"],
  ["8", "Nacional, conteúdo importado acima de 70%"],
] as const;

export const CSOSNS = [
  ["101", "Simples Nacional, com direito a crédito de ICMS"],
  ["102", "Simples Nacional, sem direito a crédito de ICMS"],
  ["103", "Isenção de ICMS no Simples pela faixa de receita"],
  ["201", "Com crédito de ICMS e substituição tributária"],
  ["202", "Sem crédito de ICMS e com substituição tributária"],
  ["203", "Isenção pela faixa de receita e com substituição tributária"],
  ["300", "Imune ao ICMS"],
  ["400", "Não tributado pelo Simples Nacional"],
  ["500", "ICMS já recolhido por substituição ou antecipação"],
  ["900", "Outros"],
] as const;

export const UNIDADES = [
  "UN",
  "PAR",
  "CJ",
  "CX",
  "DZ",
  "KG",
  "G",
  "L",
  "M",
  "CM",
  "M2",
  "M3",
  "TON",
] as const;

export const fiscalVazio = (): DadosFiscais => ({
  ncm: "",
  cest: "",
  cfopInterno: "",
  cfopExterno: "",
  exTipi: "",
  natureza: [],
  pisCofins: "",
  origem: "",
  csosn: "",
  unidade: "",
  recopi: "",
  fci: "",
  aliquota: "",
  adicionais: "",
});

/** O jsonb do banco é entrada não confiável: só as chaves conhecidas, como texto. */
export function lerFiscal(bruto: unknown): DadosFiscais {
  const f = fiscalVazio();
  if (!bruto || typeof bruto !== "object") return f;
  const b = bruto as Record<string, unknown>;
  for (const k of Object.keys(f) as Array<keyof DadosFiscais>) {
    if (k === "natureza") {
      f.natureza = NATUREZAS.map((n) => n.valor as string).filter(
        (v) => Array.isArray(b.natureza) && b.natureza.includes(v),
      );
    } else if (typeof b[k] === "string") f[k] = b[k] as string;
  }
  return f;
}

/** Grava só o que foi preenchido: vazio vira `{}`. */
export function fiscalParaSalvar(f: DadosFiscais): Record<string, string | string[]> {
  return Object.fromEntries(
    Object.entries(f)
      .map(([k, v]) => [k, typeof v === "string" ? v.trim() : v])
      .filter(([, v]) => v.length > 0),
  );
}

export const soDigitos = (v: string) => v.replace(/[.\s-]/g, "");

/** Formato do que foi preenchido. Campo vazio nunca é erro: tudo é opcional. */
export function problemaDoFiscal(f: DadosFiscais): string | null {
  if (f.ncm.trim() && !/^\d{8}$/.test(soDigitos(f.ncm))) return "O NCM tem 8 números.";
  if (f.cest.trim() && !/^\d{7}$/.test(soDigitos(f.cest))) return "O CEST tem 7 números.";
  if (f.cfopInterno.trim() && !/^5\d{3}$/.test(soDigitos(f.cfopInterno)))
    return "O CFOP para o mesmo estado tem 4 números e começa com 5.";
  if (f.cfopExterno.trim() && !/^6\d{3}$/.test(soDigitos(f.cfopExterno)))
    return "O CFOP para outro estado tem 4 números e começa com 6.";
  if (f.exTipi.trim() && !/^\d{1,3}$/.test(f.exTipi.trim())) return "O Ex TIPI tem até 3 números.";
  if (f.pisCofins.trim() && !/^\d{2}$/.test(f.pisCofins.trim()))
    return "O código de PIS e COFINS tem 2 números.";
  const aliquota = f.aliquota.trim().replace(",", ".");
  if (aliquota && !(Number(aliquota) >= 0 && Number(aliquota) <= 100))
    return "A alíquota aproximada vai de 0 a 100.";
  return null;
}

/** Os que o marketplace exige e ainda estão vazios. */
export function faltamNoFiscal(f: DadosFiscais): string[] {
  return [
    !f.ncm.trim() && "NCM",
    !f.natureza.length && "Natureza da operação",
    !f.pisCofins.trim() && "CST de PIS e COFINS",
    !f.origem && "Origem",
    !f.csosn && "CSOSN",
    !f.unidade && "Unidade de medida",
  ].filter((x): x is string => !!x);
}

/** Linhas "rótulo, valor" do que foi preenchido, pra colar na Central do Vendedor. */
export function linhasDoFiscal(f: DadosFiscais): Array<{ rotulo: string; valor: string }> {
  const nomeDe = (lista: ReadonlyArray<readonly [string, string]>, v: string) => {
    const achado = lista.find(([c]) => c === v);
    return achado ? `${achado[0]}: ${achado[1]}` : v;
  };
  return [
    { rotulo: "NCM", valor: f.ncm },
    { rotulo: "CEST", valor: f.cest },
    { rotulo: "CFOP no mesmo estado", valor: f.cfopInterno },
    { rotulo: "CFOP para outro estado", valor: f.cfopExterno },
    { rotulo: "Ex TIPI", valor: f.exTipi },
    {
      rotulo: "Natureza da operação",
      valor: NATUREZAS.filter((n) => f.natureza.includes(n.valor))
        .map((n) => n.rotulo)
        .join(", "),
    },
    { rotulo: "CST de PIS e COFINS", valor: f.pisCofins },
    { rotulo: "Origem", valor: nomeDe(ORIGENS, f.origem) },
    { rotulo: "CSOSN", valor: nomeDe(CSOSNS, f.csosn) },
    { rotulo: "Unidade de medida", valor: f.unidade },
    { rotulo: "RECOPI", valor: f.recopi },
    { rotulo: "Número da FCI", valor: f.fci },
    { rotulo: "Alíquota aproximada (%)", valor: f.aliquota },
    { rotulo: "Dados adicionais", valor: f.adicionais },
  ].filter((l) => l.valor.trim());
}
