import { describe, expect, it } from "vitest";
import {
  cotaCheia,
  cotaDeProdutos,
  pertoDoTeto,
  restanteDaCota,
  textoCabemNaImportacao,
  textoCotaCheia,
  textoPassouNaImportacao,
  textoPertoDoTeto,
  textoReativarVarios,
} from "@/lib/cotaProdutos";
import { OFERTA_CATALOGO } from "@/lib/ofertaCatalogo";
import { COTA_VITRINE_PRODUTOS, tiersPagos } from "@/lib/planos";
import { ehErroDeCota } from "@/lib/primeiroPreco";
import migration from "../../supabase/migrations/20261221190000_limite_produtos_vitrine.sql?raw";

const conta = (plano: string | null, carregando = false) => ({ plano, carregando });

describe("cotaDeProdutos", () => {
  it("o Vitrine guarda até 300 produtos ativos e não deixa nada só leitura", () => {
    expect(cotaDeProdutos(conta("vitrine"))).toEqual({
      limite: 300,
      nomePlano: "Vitrine",
      excedenteSoLeitura: false,
    });
  });

  it("Premium, Pro e beta não têm teto", () => {
    for (const plano of ["controle", "projete", "beta"]) {
      expect(cotaDeProdutos(conta(plano))).toBeNull();
    }
  });

  it("a conta sem plano segue com a cota antiga de 5", () => {
    for (const plano of ["confere", "cancelada", null]) {
      expect(cotaDeProdutos(conta(plano))?.limite).toBe(5);
    }
  });

  it("enquanto o perfil carrega não há teto, pra o aviso não piscar pra quem paga", () => {
    expect(cotaDeProdutos(conta("vitrine", true))).toBeNull();
  });
});

describe("contas do teto", () => {
  const vitrine = cotaDeProdutos(conta("vitrine"));

  it("cheio a partir de 300, com folga até 299", () => {
    expect(cotaCheia(vitrine, 299)).toBe(false);
    expect(cotaCheia(vitrine, 300)).toBe(true);
    expect(cotaCheia(vitrine, 412)).toBe(true);
    expect(cotaCheia(null, 9999)).toBe(false);
  });

  it("o que resta nunca fica negativo, e sem teto é null", () => {
    expect(restanteDaCota(vitrine, 0)).toBe(300);
    expect(restanteDaCota(vitrine, 287)).toBe(13);
    expect(restanteDaCota(vitrine, 412)).toBe(0);
    expect(restanteDaCota(null, 10)).toBeNull();
  });

  it("avisa que o teto está perto de 270 a 299, e não em teto pequeno", () => {
    expect(pertoDoTeto(vitrine, 269)).toBe(false);
    expect(pertoDoTeto(vitrine, 270)).toBe(true);
    expect(pertoDoTeto(vitrine, 299)).toBe(true);
    expect(pertoDoTeto(vitrine, 300)).toBe(false);
    expect(pertoDoTeto(cotaDeProdutos(conta("confere")), 4)).toBe(false);
  });
});

describe("textos do teto", () => {
  const vitrine = cotaDeProdutos(conta("vitrine"))!;

  it("dizem o plano, o número e a saída, sem prometer nada", () => {
    expect(textoCotaCheia(vitrine)).toBe(
      "No plano Vitrine cabem 300 produtos ativos. Desative um na lista ou assine o Premium pra cadastrar mais.",
    );
    expect(textoPertoDoTeto(vitrine, 299)).toContain("cabe mais 1.");
    expect(textoPertoDoTeto(vitrine, 287)).toContain("Hoje são 287, então cabem mais 13.");
    expect(textoReativarVarios(vitrine, 298)).toContain("dá pra ativar até 2.");
    expect(textoReativarVarios(vitrine, 300)).toContain("dá pra ativar nenhum.");
    expect(textoCabemNaImportacao(vitrine, 1)).toBe("No plano Vitrine cabe mais 1 produto.");
    expect(textoPassouNaImportacao(vitrine, 13, 20)).toBe(
      "No plano Vitrine cabem mais 13. Desmarque 7 produtos pra importar.",
    );
  });
});

describe("o mesmo número na landing, nos planos e no banco", () => {
  it("a landing anuncia o teto que a tela aplica", () => {
    expect(OFERTA_CATALOGO.maxProdutos).toBe(COTA_VITRINE_PRODUTOS);
  });

  it("a lista do Vitrine diz o teto e a do Premium diz que não tem", () => {
    const tiers = tiersPagos(Date.parse("2026-12-21T12:00:00-03:00"));
    const doVitrine = tiers.vitrine.beneficios.find((b) => b.id === "catalogo")?.texto;
    const doPremium = tiers.controle.beneficios.find((b) => b.id === "catalogo")?.texto;
    expect(doVitrine).toBe("Até 300 produtos, com foto, variação, custo e preço");
    expect(doPremium).toBe("Produtos sem limite de quantidade");
    expect(tiers.vitrine.beneficios.map((b) => b.texto).join(" ")).not.toMatch(
      /produtos sem limite|ilimitad/i,
    );
  });

  it("a trigger do banco usa o mesmo número e só olha o plano vitrine", () => {
    expect(migration).toContain(
      `execute function public.assert_limite_produtos_vitrine('${COTA_VITRINE_PRODUTOS}')`,
    );
    expect(migration).toContain("if v_plano is distinct from 'vitrine' then");
    expect(migration).toContain("before insert or update of arquivado on public.produtos");
    expect(migration).toMatch(/revoke execute on function[^;]+from public, anon, authenticated;/);
  });

  it("a tela reconhece a recusa do banco como teto, não como erro genérico", () => {
    const recusa = migration.match(/raise exception '([^']+)'/)?.[1] ?? "";
    expect(recusa).toContain("Limite do plano Vitrine atingido");
    expect(ehErroDeCota(recusa)).toBe(true);
  });
});
