/**
 * SKU e EAN do produto e das variações. Os dois são opcionais no cadastro.
 *
 * O EAN que a Pólia gera começa com 2: é a faixa que a GS1 reserva para uso interno. O
 * dígito confere e o leitor lê, mas não é um código registrado. O oficial só a GS1 emite
 * (no Brasil, 789 ou 790), e é o que marketplace e nota fiscal aceitam. A Pólia nunca
 * inventa um código com prefixo de empresa: ele poderia ser de outra marca.
 */

export const SKU_MAX = 60;

export interface Codigos {
  sku: string;
  ean: string;
}

/** Tudo que a conta já usa. SKU em minúsculo: o banco não diferencia maiúscula. */
export interface CodigosEmUso {
  skus: Set<string>;
  eans: Set<string>;
}

export const chaveDoSku = (sku: string) => sku.trim().toLowerCase();
export const limparEan = (ean: string) => ean.replace(/[\s.-]/g, "");

/** Dígito verificador da GS1: pesos 3 e 1 alternados, da direita para a esquerda. */
export function digitoDoEan(semDigito: string): number {
  const soma = [...semDigito]
    .reverse()
    .reduce((t, n, i) => t + Number(n) * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (soma % 10)) % 10;
}

/** EAN-8, UPC (12), EAN-13 ou GTIN-14, com o dígito certo. */
export function eanValido(ean: string): boolean {
  const n = limparEan(ean);
  if (!/^(\d{8}|\d{12,14})$/.test(n) || /^0+$/.test(n)) return false;
  return digitoDoEan(n.slice(0, -1)) === Number(n.slice(-1));
}

/** Código da faixa de uso interno, como os que a Pólia gera. */
export const eanInterno = (ean: string) => /^2\d{12}$/.test(limparEan(ean));

/** O EAN que marketplace aceita: confere e não é da faixa de uso interno (2, 02, 04). */
export function eanOficial(ean: string | null | undefined): string | null {
  const n = limparEan(ean ?? "");
  if (!eanValido(n)) return null;
  const treze = n.length === 14 ? n.slice(1) : n.padStart(13, "0");
  const interno = n.length === 8 ? /^[02]/.test(n) : /^(2|02|04)/.test(treze);
  return interno ? null : n;
}

/** Inteiro sorteado de 0 a max - 1. Trocável no teste. */
export type Sorteio = (max: number) => number;
const sortear: Sorteio = (max) => crypto.getRandomValues(new Uint32Array(1))[0] % max;

/** Sorteia até achar um EAN livre e já o marca como usado. */
export function gerarEan(uso: CodigosEmUso, sorteio: Sorteio = sortear): string {
  for (;;) {
    let base = "2";
    while (base.length < 12) base += sorteio(10);
    const ean = base + digitoDoEan(base);
    if (uso.eans.has(ean)) continue;
    uso.eans.add(ean);
    return ean;
  }
}

// Sem 0, O, 1, I e L: código que ela lê na etiqueta e digita não confunde.
const LETRAS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const PALAVRAS_VAZIAS = new Set(["DE", "DA", "DO", "DAS", "DOS", "E", "COM", "EM", "PARA", "PRA"]);

const palavras = (texto: string) =>
  texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .split(/[^A-Z0-9]+/)
    .filter((p) => p && !PALAVRAS_VAZIAS.has(p));

/** "Caneca de lua" vira "CAN-LUA-7K3P". O final sorteado separa nomes parecidos. */
export function gerarSku(nome: string, uso: CodigosEmUso, sorteio: Sorteio = sortear): string {
  const inicio = palavras(nome)
    .slice(0, 2)
    .map((p) => p.slice(0, 3));
  for (;;) {
    let final = "";
    while (final.length < 4) final += LETRAS[sorteio(LETRAS.length)];
    const sku = [...(inicio.length ? inicio : ["PRO"]), final].join("-");
    if (uso.skus.has(chaveDoSku(sku))) continue;
    uso.skus.add(chaveDoSku(sku));
    return sku;
  }
}

/** SKU da variação: o do produto mais o nome dela ("CAN-LUA-7K3P-AZU"). */
export function gerarSkuDaVariacao(
  skuDoProduto: string,
  variacao: string,
  uso: CodigosEmUso,
): string {
  const partes = palavras(variacao)
    .slice(0, 3)
    .map((p) => p.slice(0, 3));
  const sufixo = (partes.length ? partes : ["VAR"]).join("-");
  const base = `${skuDoProduto.slice(0, SKU_MAX - sufixo.length - 5)}-${sufixo}`;
  for (let n = 1; ; n++) {
    const sku = n === 1 ? base : `${base}-${n}`;
    if (uso.skus.has(chaveDoSku(sku))) continue;
    uso.skus.add(chaveDoSku(sku));
    return sku;
  }
}

/**
 * Preenche o que está vazio no produto e nas variações. Nunca troca código que já
 * existe. Marca em `uso` o que gerou, então serve para vários produtos em sequência.
 */
export function completarCodigos<V extends Codigos & { nome: string }>(
  produto: Codigos & { nome: string },
  variacoes: V[],
  uso: CodigosEmUso,
  quais: { sku: boolean; ean: boolean } = { sku: true, ean: true },
): { produto: Codigos; variacoes: V[] } {
  const sku = produto.sku.trim() || (quais.sku ? gerarSku(produto.nome, uso) : "");
  return {
    produto: { sku, ean: produto.ean.trim() || (quais.ean ? gerarEan(uso) : "") },
    variacoes: variacoes.map((v) => ({
      ...v,
      sku: v.sku.trim() || (quais.sku ? gerarSkuDaVariacao(sku, v.nome, uso) : ""),
      ean: v.ean.trim() || (quais.ean ? gerarEan(uso) : ""),
    })),
  };
}

/** O motivo que impede salvar. Campo vazio nunca é erro. */
export function problemaDosCodigos(
  produto: Codigos,
  variacoes: Array<Codigos & { nome: string }>,
): string | null {
  const errado = [{ ...produto, nome: "" }, ...variacoes].find(
    (c) => c.ean.trim() && !eanValido(c.ean),
  );
  if (errado)
    return `O EAN${errado.nome ? ` de "${errado.nome}"` : ""} não confere. Confira os números, ou deixe o campo vazio.`;
  const skus = [produto, ...variacoes].map((c) => chaveDoSku(c.sku)).filter(Boolean);
  if (new Set(skus).size !== skus.length)
    return "Tem código (SKU) repetido neste produto. Cada variação precisa do seu.";
  return null;
}

/** Como vai pro banco: sem espaço em volta, EAN só com números, vazio vira null. */
export const codigosParaSalvar = (c: Codigos) => ({
  sku: c.sku.trim() || null,
  ean: limparEan(c.ean) || null,
});
