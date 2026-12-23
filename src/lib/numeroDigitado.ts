/**
 * Número como se escreve no Brasil: "1.500" é mil e quinhentos, não um e meio. Ler
 * errado aqui poria um anúncio de R$ 1.500 no ar por R$ 1,50. Vazio ou inválido: NaN.
 */
export function numeroDigitado(texto: string): number {
  const t = texto.trim();
  if (/^[1-9]\d{0,2}(\.\d{3})+(,\d+)?$/.test(t))
    return Number(t.replace(/\./g, "").replace(",", "."));
  return /^\d+([.,]\d+)?$/.test(t) ? Number(t.replace(",", ".")) : NaN;
}
