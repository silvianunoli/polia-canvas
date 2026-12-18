/**
 * Custos do produto de exemplo, com a conta da Calculadora real: preço = custo
 * dividido por (1 - taxa - lucro). 44,95 ÷ (1 - 5% - 45%) = 89,90, o preço que a
 * página mostra na loja e no pedido. O teste confere que os três batem.
 */
export const CALCULO_DE_EXEMPLO = {
  materia: 34,
  embalagem: 4.5,
  outros: 6.45,
  taxaPct: 5,
  lucroPct: 45,
};

export function precoDoExemplo(c = CALCULO_DE_EXEMPLO): number {
  const custo = c.materia + c.embalagem + c.outros;
  return Math.round((custo / (1 - (c.taxaPct + c.lucroPct) / 100)) * 100) / 100;
}
