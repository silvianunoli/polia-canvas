import { MAX_FOTOS_PRODUTO } from "@/lib/loja";
import { COTA_VITRINE_PRODUTOS, DIAS_GARANTIA } from "@/lib/planos";

/**
 * A oferta do catálogo virtual, num lugar só (landing /vitrine-online, 17/12/2026).
 * Toda landing de catálogo lê preço, limites e garantia daqui; as contas da
 * economia e do equivalente mensal saem dos dois preços, nunca digitadas.
 *
 * ATENÇÃO, PREÇO: estes são os valores que a Sil aprovou pra nova oferta. O que o
 * checkout cobra vem de planos.ts e dos Prices do Stripe. Enquanto os dois forem
 * diferentes, ofertaCatalogo.test.ts falha de propósito: o deploy roda os testes
 * antes de publicar, então a landing não vai ao ar anunciando um preço e cobrando
 * outro. A ordem é: Prices novos no Stripe, secrets, planos.ts, e aí publicar.
 *
 * LIMITE: os 300 produtos são o teto de produtos ativos do plano Vitrine, aplicado
 * na tela e no banco desde ONE-277 (planos.ts). As fotos por produto vêm de loja.ts.
 */
export const OFERTA_CATALOGO = {
  precoMensal: 14.9,
  precoAnual: 119.9,
  maxProdutos: COTA_VITRINE_PRODUTOS,
  fotosPorProduto: MAX_FOTOS_PRODUTO,
  diasGarantia: DIAS_GARANTIA,
} as const;

const centavos = (v: number) => Math.round(v * 100) / 100;

/** Quanto o anual economiza, em reais e em porcentagem, e quanto ele dá por mês. */
export function contasDoAnual({
  precoMensal,
  precoAnual,
}: {
  precoMensal: number;
  precoAnual: number;
} = OFERTA_CATALOGO) {
  const dozeMeses = centavos(precoMensal * 12);
  const economia = centavos(dozeMeses - precoAnual);
  return {
    economia,
    economiaPct: Math.round((economia / dozeMeses) * 100),
    equivalenteMensal: centavos(precoAnual / 12),
  };
}
