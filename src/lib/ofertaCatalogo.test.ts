import { describe, expect, it } from "vitest";
import { CONTEUDO_GERAL } from "@/components/landing/catalogo/conteudo";
import { contasDoAnual, OFERTA_CATALOGO } from "@/lib/ofertaCatalogo";
import { tiersPagos } from "@/lib/planos";

describe("oferta do catálogo virtual", () => {
  it("faz a conta da economia e do equivalente mensal a partir dos dois preços", () => {
    expect(contasDoAnual()).toEqual({
      economia: 58.9,
      economiaPct: 33,
      equivalenteMensal: 9.99,
    });
  });

  it("os limites anunciados são 300 produtos, 5 fotos e 7 dias", () => {
    expect(OFERTA_CATALOGO.maxProdutos).toBe(300);
    expect(OFERTA_CATALOGO.fotosPorProduto).toBe(5);
    expect(OFERTA_CATALOGO.diasGarantia).toBe(7);
  });
});

/**
 * Travas de publicação. Falham DE PROPÓSITO até a Sil liberar os dois pontos, e o
 * deploy roda os testes antes de publicar. Não apagar nem pular: resolver.
 */
describe("trava de publicação da landing /vitrine-online", () => {
  it("o preço anunciado é o preço cobrado no checkout", () => {
    const { vitrine } = tiersPagos();
    expect(
      { mensal: vitrine.precoMensal, anual: vitrine.precoAnual },
      "A landing anuncia um preço e o checkout cobra outro. Crie os Prices novos no Stripe, troque os secrets STRIPE_PRICE_ID_VITRINE_* e atualize planos.ts antes de publicar.",
    ).toEqual({ mensal: OFERTA_CATALOGO.precoMensal, anual: OFERTA_CATALOGO.precoAnual });
  });

  it("o catálogo demonstrativo foi confirmado pela Sil", () => {
    expect(
      CONTEUDO_GERAL.demo.confirmada,
      "Falta a Sil escolher o catálogo demonstrativo. Depois, trocar `demo` em conteudo.ts e marcar confirmada: true.",
    ).toBe(true);
  });
});
