/** Quantos anúncios vão por chamada: a importação grande não estoura o servidor. */
const POR_LOTE = 25;

/** Lotes sem separar as variações de um mesmo anúncio (viram um produto só). */
export function emLotes<T extends { produtoExternoId: string }>(itens: T[], tamanho = POR_LOTE) {
  const grupos = new Map<string, T[]>();
  for (const i of itens)
    grupos.set(i.produtoExternoId, [...(grupos.get(i.produtoExternoId) ?? []), i]);
  const lotes: T[][] = [];
  for (const g of grupos.values()) {
    const ultimo = lotes[lotes.length - 1];
    if (ultimo && ultimo.length + g.length <= tamanho) ultimo.push(...g);
    else lotes.push([...g]);
  }
  return lotes;
}
