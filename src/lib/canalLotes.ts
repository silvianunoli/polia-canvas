/** Quantos anúncios vão por chamada: a importação grande não estoura o servidor. */
const POR_LOTE = 25;

/**
 * Lotes sem separar o que o servidor precisa ver junto: as variações de um anúncio
 * (viram um produto só) e os anúncios do mesmo destino (dividem o estoque).
 */
export function emLotes<T extends { produtoExternoId: string; destino?: string }>(
  itens: T[],
  tamanho = POR_LOTE,
) {
  const grupos = new Map<string, T[]>();
  const grupoDoDestino = new Map<string, string>();
  const grupoDoAnuncio = new Map<string, string>();
  for (const i of itens) {
    const destino = i.destino?.includes(":") ? i.destino : null;
    const doAnuncio = grupoDoAnuncio.get(i.produtoExternoId);
    const doDestino = destino ? grupoDoDestino.get(destino) : undefined;
    const g = doAnuncio ?? doDestino ?? i.produtoExternoId;
    if (doDestino && doDestino !== g) {
      // Dois grupos descobriram que são um só.
      grupos.set(g, [...(grupos.get(g) ?? []), ...(grupos.get(doDestino) ?? [])]);
      grupos.delete(doDestino);
      for (const m of [grupoDoDestino, grupoDoAnuncio])
        for (const [k, v] of m) if (v === doDestino) m.set(k, g);
    }
    grupoDoAnuncio.set(i.produtoExternoId, g);
    if (destino) grupoDoDestino.set(destino, g);
    grupos.set(g, [...(grupos.get(g) ?? []), i]);
  }
  const lotes: T[][] = [];
  for (const g of grupos.values()) {
    const ultimo = lotes[lotes.length - 1];
    if (ultimo && ultimo.length + g.length <= tamanho) ultimo.push(...g);
    else lotes.push([...g]);
  }
  return lotes;
}
