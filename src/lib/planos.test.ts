import { describe, it, expect } from "vitest";
import { resumoDoPlano, valorDoPlano } from "./planos";
import { tiersPagosDaConta } from "./fundadora";

describe("resumoDoPlano (PAY-31: o diálogo de pagamento diz plano e preço)", () => {
  it("monta plano, preço e ciclo", () => {
    expect(resumoDoPlano("controle_mensal")).toBe("Premium, R$ 39,90 por mês");
    expect(resumoDoPlano("controle_anual")).toBe("Premium, R$ 399,00 por ano");
    expect(resumoDoPlano("projete_mensal")).toBe("Pro, R$ 69,90 por mês");
    expect(resumoDoPlano("projete_anual")).toBe("Pro, R$ 699,00 por ano");
    expect(resumoDoPlano("vitrine_mensal")).toBe("Vitrine, R$ 19,90 por mês");
    expect(resumoDoPlano("vitrine_anual")).toBe("Vitrine, R$ 199,00 por ano");
  });

  it("com o preço honrado, o diálogo diz o que a conta paga", () => {
    const tiers = tiersPagosDaConta(true, Date.parse("2026-11-15T12:00:00-03:00"));
    expect(resumoDoPlano("controle_mensal", Date.now(), tiers)).toBe("Premium, R$ 29,90 por mês");
    expect(valorDoPlano("projete_anual", Date.now(), tiers)).toBe(479);
  });

  it("chave desconhecida não inventa texto", () => {
    expect(resumoDoPlano("confere")).toBeNull();
    expect(resumoDoPlano(null)).toBeNull();
  });
});
import {
  ehBeta,
  ehRotaProjete,
  recursoLiberado,
  rotaLiberada,
  temPlanoAtivo,
  temProjete,
  temVitrine,
  tierDoPlano,
  tierMinimoDaRota,
  tierPagoDaRota,
} from "./planos";

describe("tierDoPlano", () => {
  it("mapeia os pagos pro tier controle", () => {
    expect(tierDoPlano("controle")).toBe("controle");
    expect(tierDoPlano("projete")).toBe("controle");
  });

  it("cai em confere pro gratuito, cancelado e desconhecido", () => {
    expect(tierDoPlano("confere")).toBe("confere");
    expect(tierDoPlano("cancelada")).toBe("confere");
    expect(tierDoPlano(null)).toBe("confere");
    expect(tierDoPlano("valor-que-nao-existe")).toBe("confere");
  });
});

describe("tierMinimoDaRota", () => {
  it("nega por padrão: rota não listada exige controle", () => {
    expect(tierMinimoDaRota("/rota-inventada")).toBe("controle");
  });

  it("casa prefixo com subrota, mas não com nome parecido", () => {
    expect(tierMinimoDaRota("/pedidos/123")).toBe("vitrine");
    expect(tierMinimoDaRota("/planejamentos-secretos")).toBe("controle");
  });
});

describe("rotaLiberada", () => {
  it("libera tudo pra beta", () => {
    expect(rotaLiberada("/financeiro", "beta")).toBe(true);
  });

  it("libera rota confere pra todo mundo, até pra conta sem plano", () => {
    expect(rotaLiberada("/configuracoes", "confere")).toBe(true);
    expect(rotaLiberada("/chamados", null)).toBe(true);
    expect(rotaLiberada("/como-usar/pedidos", "cancelada")).toBe(true);
  });

  it("conta sem plano (fim do Grátis, PAY-57) fica travada", () => {
    for (const rota of ["/painel", "/produtos", "/pedidos", "/calculadora", "/metas", "/aimer"]) {
      expect(rotaLiberada(rota, "confere")).toBe(false);
      expect(rotaLiberada(rota, "cancelada")).toBe(false);
    }
    expect(temPlanoAtivo("confere")).toBe(false);
    expect(temPlanoAtivo("cancelada")).toBe(false);
    expect(temPlanoAtivo(null)).toBe(false);
    expect(temPlanoAtivo("vitrine")).toBe(true);
    expect(temPlanoAtivo("beta")).toBe(true);
  });

  it("o Vitrine abre Painel, Vitrine online, Produtos, Pedidos e Calculadora, e o resto tem cadeado", () => {
    for (const rota of ["/painel", "/catalogo", "/produtos", "/pedidos", "/calculadora"]) {
      expect(recursoLiberado(rota, "vitrine")).toBe(true);
    }
    for (const rota of [
      "/metas",
      "/aimer",
      "/vendas",
      "/financeiro",
      "/clientes",
      "/calendario",
      "/raiox",
    ]) {
      expect(recursoLiberado(rota, "vitrine")).toBe(false);
    }
    expect(temVitrine("vitrine")).toBe(true);
  });

  it("bloqueia rota paga no confere", () => {
    expect(rotaLiberada("/financeiro", "confere")).toBe(false);
    expect(rotaLiberada("/clientes", "cancelada")).toBe(false);
  });

  // COPY-03 (03/09/2026): o card do Confere promete "até 3 metas acompanhadas".
  // Enquanto /metas exigia Controle, a promessa entregava zero.
  it("Metas começa no Premium desde o fim do Grátis", () => {
    expect(rotaLiberada("/metas", "controle")).toBe(true);
    expect(tierMinimoDaRota("/metas")).toBe("controle");
  });

  // A Calculadora virou ferramenta própria e abre no plano Grátis: calcular não
  // gasta cota, só guardar como produto (cota do catálogo, em /produtos).
  it("abre /calculadora a partir do Vitrine", () => {
    expect(rotaLiberada("/calculadora", "vitrine")).toBe(true);
    expect(recursoLiberado("/calculadora", "vitrine")).toBe(true);
    expect(tierMinimoDaRota("/calculadora")).toBe("vitrine");
  });

  // COPY-04 (03/09/2026): o registro de entrada/saída abriu pro Confere por um
  // modal no Painel, mas a TELA /financeiro (histórico, filtros, os três
  // números do mês, resumo pro contador) segue sendo do Controle.
  it("mantém a tela /financeiro fechada no confere mesmo com o registro aberto", () => {
    expect(rotaLiberada("/financeiro", "confere")).toBe(false);
    expect(recursoLiberado("/financeiro", "confere")).toBe(false);
    expect(tierMinimoDaRota("/financeiro")).toBe("controle");
  });
});

describe("temProjete", () => {
  it("vale pro projete e pro beta", () => {
    expect(temProjete("projete")).toBe(true);
    expect(temProjete("beta")).toBe(true);
  });

  it("não vale pro controle nem pro confere", () => {
    expect(temProjete("controle")).toBe(false);
    expect(temProjete("confere")).toBe(false);
    expect(temProjete(null)).toBe(false);
  });
});

describe("ehRotaProjete", () => {
  it("reconhece as rotas exclusivas, inclusive subrota", () => {
    expect(ehRotaProjete("/raiox", NOV)).toBe(true);
    expect(ehRotaProjete("/projecao", NOV)).toBe(true);
    expect(ehRotaProjete("/catalogo")).toBe(false);
    expect(ehRotaProjete("/plano-conteudo")).toBe(false);
    expect(ehRotaProjete("/raiox/2026-07", NOV)).toBe(true);
  });

  it("não pega rota de Controle", () => {
    expect(ehRotaProjete("/financeiro")).toBe(false);
    expect(ehRotaProjete("/painel")).toBe(false);
  });
});

describe("recursoLiberado", () => {
  // Este bloco existe por causa de um bug real: a barra lateral usava só a
  // trava de rota, e como Raio-x/Projeção/Catálogo são tier "controle",
  // a usuária do Controle via os três SEM cadeado e só descobria que eram pagos
  // depois de clicar e bater no portão de dentro da página. Depois da virada, só
  // a Agenda das redes segue no Pro (a Vitrine desceu pro Premium em 22/11/2026).
  it("nega rota Projete pra quem está no Controle, mesmo a rota passando no guard", () => {
    expect(rotaLiberada("/agenda-redes", "controle")).toBe(true);
    expect(recursoLiberado("/agenda-redes", "controle")).toBe(false);
    expect(recursoLiberado("/catalogo", "controle")).toBe(true);
    expect(recursoLiberado("/raiox", "controle")).toBe(true);
    expect(recursoLiberado("/projecao", "controle")).toBe(true);
  });

  it("libera rota Projete pro projete e pro beta", () => {
    expect(recursoLiberado("/raiox", "projete")).toBe(true);
    expect(recursoLiberado("/raiox", "beta")).toBe(true);
  });

  it("mantém o comportamento das demais rotas", () => {
    expect(recursoLiberado("/painel", "vitrine")).toBe(true);
    expect(recursoLiberado("/financeiro", "vitrine")).toBe(false);
    expect(recursoLiberado("/financeiro", "controle")).toBe(true);
  });

  it("no confere a rota Projete é barrada já pelo tier", () => {
    expect(recursoLiberado("/raiox", "confere")).toBe(false);
  });
});

describe("tierPagoDaRota", () => {
  it("nomeia o plano certo pra tela de upgrade", () => {
    expect(tierPagoDaRota("/catalogo")).toBe("vitrine");
    expect(tierPagoDaRota("/pedidos")).toBe("vitrine");
    expect(tierPagoDaRota("/agenda-redes")).toBe("projete");
    expect(tierPagoDaRota("/raiox")).toBe("controle");
    expect(tierPagoDaRota("/financeiro")).toBe("controle");
  });
});

describe("ehBeta", () => {
  it("só o literal beta", () => {
    expect(ehBeta("beta")).toBe(true);
    expect(ehBeta("Beta")).toBe(false);
    expect(ehBeta(undefined)).toBe(false);
  });
});

describe("valorDoPlano", () => {
  it("devolve o preço cobrado de cada plano pago", () => {
    expect(valorDoPlano("controle_mensal")).toBe(39.9);
    expect(valorDoPlano("controle_anual")).toBe(399);
    expect(valorDoPlano("projete_mensal")).toBe(69.9);
    expect(valorDoPlano("projete_anual")).toBe(699);
    expect(valorDoPlano("vitrine_mensal")).toBe(19.9);
    expect(valorDoPlano("vitrine_anual")).toBe(199);
  });

  it("chave desconhecida ou vazia volta null", () => {
    expect(valorDoPlano("confere")).toBeNull();
    expect(valorDoPlano("controle_semanal")).toBeNull();
    expect(valorDoPlano(undefined)).toBeNull();
  });
});

import {
  BENEFICIOS_GRATIS,
  VIRADA_PRECOS,
  beneficiosNaOrdem,
  depoisDaVirada,
  seloDoBeneficio,
  temNumerosDoMes,
  tierDosNumeros,
  tiersPagos,
  tiersPagosDeFundadora,
  type Beneficio,
} from "./planos";

describe("seloDoBeneficio (selos Novo e Em breve da lista de planos)", () => {
  const novo: Beneficio = { id: "x", texto: "X", novoAte: "2026-11-22" };

  it("mostra Novo até o dia de novoAte, inclusive, no horário de Brasília", () => {
    expect(seloDoBeneficio(novo, new Date("2026-11-22T12:00:00-03:00"))).toBe("novo");
    // 22/11 às 23h em Brasília já é 23/11 em UTC: ainda é Novo.
    expect(seloDoBeneficio(novo, new Date("2026-11-23T02:00:00Z"))).toBe("novo");
  });

  it("o Novo vence sozinho no dia seguinte", () => {
    expect(seloDoBeneficio(novo, new Date("2026-11-23T08:00:00-03:00"))).toBeNull();
  });

  it("Em breve ganha de Novo e não vence", () => {
    const b: Beneficio = { id: "y", texto: "Y", emBreve: true, novoAte: "2000-01-01" };
    expect(seloDoBeneficio(b, new Date("2030-01-01"))).toBe("em-breve");
  });

  it("item sem marcação não tem selo", () => {
    expect(seloDoBeneficio({ id: "z", texto: "Z" })).toBeNull();
  });
});

describe("beneficiosNaOrdem", () => {
  const lista: Beneficio[] = [
    { id: "a", texto: "A" },
    { id: "breve", texto: "Breve", emBreve: true },
    { id: "b", texto: "B" },
    { id: "c", texto: "C" },
  ];

  it("põe os escolhidos na frente e os Em breve por último", () => {
    expect(beneficiosNaOrdem(lista, ["c"]).map((b) => b.id)).toEqual(["c", "a", "b", "breve"]);
  });

  it("id que não existe é ignorado", () => {
    expect(beneficiosNaOrdem(lista, ["nao-existe"]).map((b) => b.id)).toEqual([
      "a",
      "b",
      "c",
      "breve",
    ]);
  });
});

// Um segundo antes e o primeiro segundo da virada (os nomes ficaram da data antiga).
const NOV = Date.parse(VIRADA_PRECOS) - 1000;
const DEZ = Date.parse(VIRADA_PRECOS);

describe("lista de benefícios dos planos", () => {
  const todas = [
    BENEFICIOS_GRATIS,
    ...[NOV, DEZ].flatMap((t) => [
      tiersPagos(t).controle.beneficios,
      tiersPagos(t).projete.beneficios,
    ]),
  ];

  it("ids únicos dentro de cada plano (a landing escolhe a ordem pelo id)", () => {
    for (const lista of todas) {
      expect(new Set(lista.map((b) => b.id)).size).toBe(lista.length);
    }
  });

  it("o Grátis não promete nada Em breve", () => {
    expect(BENEFICIOS_GRATIS.some((b) => b.emBreve)).toBe(false);
  });

  it("o teste do Pro é só pra visitante e só no Grátis (a /assinar logada filtra)", () => {
    expect(BENEFICIOS_GRATIS.find((b) => b.id === "teste-pro")?.soParaVisitante).toBe(true);
    for (const lista of todas.slice(1)) {
      expect(lista.some((b) => b.soParaVisitante)).toBe(false);
    }
  });
});

describe("abas do app Android (AND-07)", () => {
  it("Hoje abre no Vitrine e Mais até sem plano; o cadeado fica em cada tela listada", () => {
    expect(rotaLiberada("/hoje", "vitrine")).toBe(true);
    expect(rotaLiberada("/mais", "confere")).toBe(true);
    expect(rotaLiberada("/vendas", "confere")).toBe(false);
  });
});

describe("virada de preços, antecipada pra 06/11/2026 (PAY-43/44/45)", () => {
  it("vira no primeiro minuto de 06/11 em Brasília", () => {
    expect(VIRADA_PRECOS).toBe("2026-11-06T00:00:00-03:00");
    expect(depoisDaVirada(NOV)).toBe(false);
    expect(depoisDaVirada(DEZ)).toBe(true);
  });

  it("preços: 29,90/299 e 47,90/479 antes da virada; 39,90/399 e 69,90/699 depois (PAY-57)", () => {
    const nov = tiersPagos(NOV);
    const dez = tiersPagos(DEZ);
    expect([nov.controle.precoMensal, nov.controle.precoAnual]).toEqual([29.9, 299]);
    expect([nov.projete.precoMensal, nov.projete.precoAnual]).toEqual([47.9, 479]);
    expect([dez.controle.precoMensal, dez.controle.precoAnual]).toEqual([39.9, 399]);
    expect([dez.projete.precoMensal, dez.projete.precoAnual]).toEqual([69.9, 699]);
    expect([dez.vitrine.precoMensal, dez.vitrine.precoAnual]).toEqual([19.9, 199]);
  });

  it("o preço de antes da virada segue disponível em qualquer data", () => {
    expect(tiersPagosDeFundadora().controle.precoMensal).toBe(29.9);
    expect(tiersPagosDeFundadora().projete.precoMensal).toBe(47.9);
  });

  it("Raio-x, Projeção, Resumo e Encomenda saem do Pro e entram no Premium", () => {
    const quatro = ["raiox", "projecao", "resumo-contador", "encomenda"];
    const ids = (l: Beneficio[]) => l.map((b) => b.id);
    for (const id of quatro) {
      expect(ids(tiersPagos(NOV).projete.beneficios)).toContain(id);
      expect(ids(tiersPagos(NOV).controle.beneficios)).not.toContain(id);
      expect(ids(tiersPagos(DEZ).controle.beneficios)).toContain(id);
      expect(ids(tiersPagos(DEZ).projete.beneficios)).not.toContain(id);
    }
    // O Pro continua com o que é canal e automação.
    expect(ids(tiersPagos(DEZ).projete.beneficios)).toEqual(
      expect.arrayContaining(["assistente", "marketplaces"]),
    );
  });

  it("temNumerosDoMes: Premium só a partir da virada; Pro e beta sempre; Grátis nunca", () => {
    expect(temNumerosDoMes("controle", NOV)).toBe(false);
    expect(temNumerosDoMes("controle", DEZ)).toBe(true);
    for (const t of [NOV, DEZ]) {
      expect(temNumerosDoMes("projete", t)).toBe(true);
      expect(temNumerosDoMes("beta", t)).toBe(true);
      expect(temNumerosDoMes("confere", t)).toBe(false);
      expect(temNumerosDoMes("cancelada", t)).toBe(false);
    }
    expect(tierDosNumeros(NOV)).toBe("projete");
    expect(tierDosNumeros(DEZ)).toBe("controle");
  });

  it("Raio-x e Projeção deixam de ser rota do Pro; a Vitrine também (22/11/2026)", () => {
    expect(ehRotaProjete("/raiox", NOV)).toBe(true);
    expect(ehRotaProjete("/projecao", NOV)).toBe(true);
    expect(ehRotaProjete("/raiox", DEZ)).toBe(false);
    expect(ehRotaProjete("/projecao", DEZ)).toBe(false);
    expect(tierPagoDaRota("/raiox", DEZ)).toBe("controle");
    expect(ehRotaProjete("/catalogo", DEZ)).toBe(false);
  });

  it("recursoLiberado segue a data de hoje (sem cadeado do Raio-x pro Premium depois da virada)", () => {
    const esperado = depoisDaVirada();
    expect(recursoLiberado("/raiox", "controle")).toBe(esperado);
    expect(recursoLiberado("/catalogo", "controle")).toBe(true);
    expect(recursoLiberado("/catalogo", "confere")).toBe(false);
  });
});

describe("Planejamento fora da lista dos planos (31/10/2026)", async () => {
  const { BENEFICIOS_GRATIS, tiersPagos, tiersPagosDeFundadora } = await import("./planos");
  const NOV = Date.parse("2026-11-15T12:00:00-03:00");
  const DEZ = Date.parse("2026-12-02T12:00:00-03:00");

  it("nenhum plano vende o Planejamento, os documentos de Marca e Mercado nem a IA dele", () => {
    const listas = [
      BENEFICIOS_GRATIS,
      ...Object.values(tiersPagos(NOV)).map((t) => t.beneficios),
      ...Object.values(tiersPagos(DEZ)).map((t) => t.beneficios),
      ...Object.values(tiersPagosDeFundadora()).map((t) => t.beneficios),
    ];
    for (const lista of listas) {
      for (const b of lista) {
        expect(b.texto, b.id).not.toMatch(/Planejamento|Marca e Mercado|rascunho/);
        expect(["planejamento", "documentos", "ia"]).not.toContain(b.id);
      }
    }
  });
});
