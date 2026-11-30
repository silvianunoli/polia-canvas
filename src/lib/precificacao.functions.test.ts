import { describe, it, expect } from "vitest";
import {
  calcularTaxas,
  calcularQuantoSobra,
  calcularSobraPct,
  calcularPrecoComLucro,
  calcularPrecoSugerido,
  calcularEncomenda,
  taxasDoBreakdown,
  simularDesconto,
  sobraDoProduto,
  custoNaPeca,
  somarInsumos,
  maoDeObraPorPeca,
  custoDiretoDoProduto,
  type CalculadoraBreakdown,
  type EncomendaInput,
} from "./precificacao.functions";

describe("calcularPrecoSugerido", () => {
  it("com só taxa+imposto (sem margem) dá o piso — preço mínimo sem lucro", () => {
    const piso = calcularPrecoSugerido(100, 10); // 10% de taxa+imposto, sem margem
    expect(piso).toBeCloseTo(111.11, 2);
  });

  it("com taxa+imposto+margem dá o preço sugerido, sempre >= o piso", () => {
    const piso = calcularPrecoSugerido(100, 10);
    const sugerido = calcularPrecoSugerido(100, 10 + 20); // + 20% de margem
    expect(sugerido).toBeGreaterThan(piso);
    expect(sugerido).toBeCloseTo(100 / 0.7, 5); // 100 / (1 - 0.30)
  });

  it("retorna o próprio custo quando os percentuais somam 100% ou mais (evita divisão por zero/negativa)", () => {
    expect(calcularPrecoSugerido(100, 100)).toBe(100);
    expect(calcularPrecoSugerido(100, 150)).toBe(100);
  });
});

// 30/11/2026, print da Sil: custo R$ 130,15, 4,77% de taxa e imposto e 95%
// de lucro davam R$ 56.586,96 (lucro "por dentro"). Sobre o custo, ~R$ 266,50.
describe("calcularPrecoComLucro (lucro sobre o custo)", () => {
  it("95% sobre R$ 130,15 com 4,77% de taxas dá ~R$ 266,50 e R$ 123,64 de lucro", () => {
    const preco = calcularPrecoComLucro(130.15, 4.77, 95);
    expect(preco).toBeCloseTo(266.5, 1);
    const lucro = preco - 130.15 - preco * 0.0477;
    expect(lucro).toBeCloseTo(123.64, 2);
  });

  it("100% dobra o custo quando não tem taxa", () => {
    expect(calcularPrecoComLucro(50, 0, 100)).toBe(100);
  });

  it("lucro alto não explode o preço (o problema do 95% por dentro)", () => {
    expect(calcularPrecoComLucro(100, 10, 300)).toBeCloseTo(400 / 0.9, 5);
  });

  it("sem lucro dá o piso", () => {
    expect(calcularPrecoComLucro(100, 10, 0)).toBeCloseTo(calcularPrecoSugerido(100, 10), 10);
  });
});

describe("sobraDoProduto.pctSobreCusto", () => {
  it("mostra a mesma % que foi digitada no Quanto quer lucrar", () => {
    const preco = calcularPrecoComLucro(130.15, 4.77, 95);
    const s = sobraDoProduto({
      precoVenda: preco,
      precoCusto: 130.15,
      breakdown: { perfil: "produto", valores: { taxaVenda: "4,77", impostos: "0" } },
    });
    expect(s?.pctSobreCusto).toBe(95);
  });

  it("custo zero não tem % sobre o custo", () => {
    const s = sobraDoProduto({ precoVenda: 50, precoCusto: 0, breakdown: null });
    expect(s?.pctSobreCusto).toBeNull();
  });
});

describe("calcularEncomenda", () => {
  function base(overrides: Partial<EncomendaInput> = {}): EncomendaInput {
    return {
      itensMaterial: [],
      horas: 0,
      valorHora: 0,
      itensExtras: [],
      taxaVendaPct: 0,
      impostosPct: 0,
      quantoSobraPct: 0,
      ...overrides,
    };
  }

  it("soma vários materiais (quantidade x custo unitário), trabalho e extras no custo total", () => {
    const r = calcularEncomenda(
      base({
        itensMaterial: [
          { quantidade: 2, custoUnitario: 8 }, // 16
          { quantidade: 1, custoUnitario: 30 }, // 30
        ],
        horas: 3,
        valorHora: 25, // 75
        itensExtras: [{ valor: 10 }, { valor: 5 }], // 15
      }),
    );
    expect(r.custoMaterial).toBe(46);
    expect(r.custoTrabalho).toBe(75);
    expect(r.custoExtras).toBe(15);
    expect(r.custoTotal).toBe(136);
  });

  it("o piso bate com o custo total inflado só por taxa+imposto (sem a margem desejada)", () => {
    const r = calcularEncomenda(
      base({
        itensMaterial: [{ quantidade: 1, custoUnitario: 100 }],
        taxaVendaPct: 5,
        impostosPct: 5,
        quantoSobraPct: 30,
      }),
    );
    // custoTotal = 100; piso = 100 / (1 - 0.10) = 111.11...
    expect(r.piso).toBeCloseTo(100 / 0.9, 5);
    expect(r.precoSugerido).toBeGreaterThan(r.piso);
  });

  it("quantoSobraPct negativo derruba o preço sugerido abaixo do piso (prejuízo)", () => {
    const r = calcularEncomenda(
      base({
        itensMaterial: [{ quantidade: 1, custoUnitario: 100 }],
        taxaVendaPct: 5,
        impostosPct: 5,
        quantoSobraPct: -20,
      }),
    );
    expect(r.precoSugerido).toBeLessThan(r.piso);
  });

  it("o lucro da encomenda é sobre o custo e 95% não trava a conta", () => {
    const r = calcularEncomenda(
      base({
        itensMaterial: [{ quantidade: 1, custoUnitario: 100 }],
        taxaVendaPct: 5,
        impostosPct: 5,
        quantoSobraPct: 95,
      }),
    );
    expect(r.invalido).toBe(false);
    expect(r.precoSugerido).toBeCloseTo(195 / 0.9, 5);
    expect(r.lucroReais).toBeCloseTo(95, 5);
  });

  it("só taxa e imposto somando 100% travam a conta", () => {
    const r = calcularEncomenda(
      base({
        itensMaterial: [{ quantidade: 1, custoUnitario: 100 }],
        taxaVendaPct: 60,
        impostosPct: 40,
      }),
    );
    expect(r.invalido).toBe(true);
  });

  it("sem valor-hora definido, horas não entram no custo (custoTrabalho = 0)", () => {
    const r = calcularEncomenda(base({ horas: 4, valorHora: 0 }));
    expect(r.custoTrabalho).toBe(0);
  });

  it("encomenda totalmente vazia não quebra e devolve tudo zerado", () => {
    const r = calcularEncomenda(base());
    expect(r.custoTotal).toBe(0);
    expect(r.piso).toBe(0);
    expect(r.precoSugerido).toBe(0);
  });

  // Revisão de 24/11/2026: a Encomenda ignorava o aluguel e saía mais barata
  // que a mesma peça no Produto.
  it("rateia os custos fixos do mês entre as encomendas", () => {
    const r = calcularEncomenda(
      base({
        itensMaterial: [{ quantidade: 1, custoUnitario: 100 }],
        custosFixosMes: 600,
        qtdMes: 30,
      }),
    );
    expect(r.rateioFixos).toBe(20);
    expect(r.custoTotal).toBe(120);
  });

  it("sem custos fixos, nada muda (breakdown antigo)", () => {
    const r = calcularEncomenda(base({ itensMaterial: [{ quantidade: 1, custoUnitario: 100 }] }));
    expect(r.rateioFixos).toBe(0);
    expect(r.custoTotal).toBe(100);
  });
});

describe("custoDiretoDoProduto na Encomenda com custos fixos", () => {
  const bk: CalculadoraBreakdown = {
    perfil: "encomenda",
    valores: {
      itensMaterial: JSON.stringify([{ quantidade: "2", custoUnitario: "10" }]),
      valorHora: "30",
      horas: "2",
      itensExtras: JSON.stringify([{ valor: "5" }]),
      despesasFixas: "600",
      qtdEncomendas: "30",
    },
  };

  it("tira o rateio do custo salvo pela calculadora (a Projeção soma o fixo à parte)", () => {
    // direto = 20 + 60 + 5 = 85; rateio = 20; salvo = 105
    expect(custoDiretoDoProduto(105, bk)).toBe(85);
  });

  it("custo editado à mão depois fica como está", () => {
    expect(custoDiretoDoProduto(90, bk)).toBe(90);
  });
});

describe("taxasDoBreakdown", () => {
  it("lê taxaVendaE/impostosE do breakdown de perfil 'encomenda'", () => {
    const r = taxasDoBreakdown({
      perfil: "encomenda",
      valores: { taxaVendaE: "5", impostosE: "6" },
    });
    expect(r).toEqual({ taxaVendaPct: 5, impostosPct: 6 });
  });

  it("continua lendo taxaVenda/impostos do perfil 'produto' (regressão)", () => {
    const r = taxasDoBreakdown({
      perfil: "produto",
      valores: { taxaVenda: "3", impostos: "4" },
    });
    expect(r).toEqual({ taxaVendaPct: 3, impostosPct: 4 });
  });

  it("continua lendo taxaVendaS/impostosS do perfil 'servico' (regressão)", () => {
    const r = taxasDoBreakdown({
      perfil: "servico",
      valores: { taxaVendaS: "7", impostosS: "8" },
    });
    expect(r).toEqual({ taxaVendaPct: 7, impostosPct: 8 });
  });

  it("devolve zero quando não há breakdown", () => {
    expect(taxasDoBreakdown(null)).toEqual({ taxaVendaPct: 0, impostosPct: 0 });
  });
});

describe("calcularTaxas / calcularQuantoSobra / calcularSobraPct (regressão)", () => {
  it("calculam consistentemente pra um caso simples conhecido", () => {
    const input = { precoVenda: 100, precoCusto: 50, taxaVendaPct: 5, impostosPct: 5 };
    expect(calcularTaxas(input)).toBe(10);
    expect(calcularQuantoSobra(input)).toBe(40);
    expect(calcularSobraPct(input)).toBe(40);
  });
});

describe("simularDesconto (QA-26)", () => {
  // Caderno A5 da landing: preço 49, custo 26,95, maquininha 5%.
  const base = { precoVenda: 49, precoCusto: 26.95, taxaVendaPct: 5, impostosPct: 0 };

  it("desconto pequeno: preço cai, taxa cai junto, sobra positiva sem prejuízo", () => {
    const r = simularDesconto({ ...base, descontoPct: 15 })!;
    expect(r.precoComDesconto).toBeCloseTo(41.65, 2);
    // 41,65 - 26,95 - 5% de 41,65 (2,0825) = 12,6175
    expect(r.sobra).toBeCloseTo(12.6175, 4);
    expect(r.prejuizo).toBe(false);
  });

  it("desconto que passa do custo dá prejuízo (bate com a frase da landing, 45%)", () => {
    const r = simularDesconto({ ...base, descontoPct: 45 })!;
    expect(r.precoComDesconto).toBeCloseTo(26.95, 2);
    expect(r.sobra).toBeCloseTo(-1.3475, 4);
    expect(r.prejuizo).toBe(true);
  });

  it("100% de desconto: preço zero, o custo inteiro vira prejuízo (antes dava sobra 0 sem aviso)", () => {
    const r = simularDesconto({ ...base, descontoPct: 100 })!;
    expect(r.precoComDesconto).toBe(0);
    expect(r.sobra).toBeCloseTo(-26.95, 2);
    expect(r.prejuizo).toBe(true);
  });

  it("mais de 100%: preço não fica negativo e o prejuízo continua sendo o custo", () => {
    const r = simularDesconto({ ...base, descontoPct: 150 })!;
    expect(r.precoComDesconto).toBe(0);
    expect(r.sobra).toBeCloseTo(-26.95, 2);
    expect(r.prejuizo).toBe(true);
  });

  it("desconto vazio, zero ou negativo não simula", () => {
    expect(simularDesconto({ ...base, descontoPct: 0 })).toBeNull();
    expect(simularDesconto({ ...base, descontoPct: -10 })).toBeNull();
    expect(simularDesconto({ ...base, descontoPct: Number.NaN })).toBeNull();
  });

  it("sobra que arredonda pra zero centavo não é prejuízo", () => {
    const r = simularDesconto({
      precoVenda: 100,
      precoCusto: 50.004,
      descontoPct: 50,
    })!;
    expect(r.prejuizo).toBe(false);
  });
});

describe("sobraDoProduto (QA-27)", () => {
  it("devolve valor e % com sinal quando o produto dá prejuízo (calcularSobraPct escondia em 0%)", () => {
    const r = sobraDoProduto({ precoVenda: 50, precoCusto: 80, breakdown: null })!;
    expect(r.valor).toBe(-30);
    expect(r.pct).toBe(-60);
    expect(r.pctBarra).toBe(0);
    expect(r.prejuizo).toBe(true);
    // a função antiga continua presa em 0 (é só pra barra)
    expect(calcularSobraPct({ precoVenda: 50, precoCusto: 80 })).toBe(0);
  });

  it("caso normal bate com calcularQuantoSobra, com taxa do breakdown", () => {
    const r = sobraDoProduto({
      precoVenda: 100,
      precoCusto: 50,
      breakdown: { perfil: "produto", valores: { taxaVenda: "5", impostos: "5" } },
    })!;
    expect(r.valor).toBe(40);
    expect(r.pct).toBe(40);
    expect(r.pctBarra).toBe(40);
    expect(r.prejuizo).toBe(false);
  });

  it("sem custo cadastrado não inventa custo zero: devolve null", () => {
    expect(sobraDoProduto({ precoVenda: 49, precoCusto: null, breakdown: null })).toBeNull();
  });

  it("sem preço de venda (produto do Planejamento, 'preço a definir') devolve null", () => {
    expect(sobraDoProduto({ precoVenda: 0, precoCusto: 10, breakdown: null })).toBeNull();
  });

  it("custo zero cadastrado é custo conhecido (não é o mesmo que sem custo)", () => {
    const r = sobraDoProduto({ precoVenda: 30, precoCusto: 0, breakdown: null })!;
    expect(r.valor).toBe(30);
    expect(r.pct).toBe(100);
  });
});

describe("custo direto detalhado (09/10/2026)", () => {
  it("material de pacote: R$ 40 em 500 folhas, 40 por peça = R$ 3,20", () => {
    expect(custoNaPeca({ pago: 40, rende: 500, usoPorPeca: 40 })).toBeCloseTo(3.2, 10);
  });

  it("'veio quanto' vazio conta como 1: o preço já é de uma unidade", () => {
    expect(custoNaPeca({ pago: 2.5, rende: 0, usoPorPeca: 2 })).toBe(5);
  });

  it("sem uso por peça ou sem preço, a linha não entra na conta", () => {
    expect(custoNaPeca({ pago: 40, rende: 500, usoPorPeca: 0 })).toBe(0);
    expect(custoNaPeca({ pago: 0, rende: 500, usoPorPeca: 40 })).toBe(0);
  });

  it("soma as linhas", () => {
    expect(
      somarInsumos([
        { pago: 40, rende: 500, usoPorPeca: 40 },
        { pago: 18, rende: 100, usoPorPeca: 0.5 },
      ]),
    ).toBeCloseTo(3.29, 10);
  });

  it("mão de obra pelo tempo: 45 min a R$ 40/h = R$ 30", () => {
    expect(maoDeObraPorPeca(45, 40)).toBe(30);
    expect(maoDeObraPorPeca(45, 0)).toBe(0);
    expect(maoDeObraPorPeca(0, 40)).toBe(0);
  });

  it("custo direto salvo com 4 casas bate com o preco_custo e a Projeção tira o rateio", () => {
    const bk: CalculadoraBreakdown = {
      perfil: "produto",
      valores: {
        materiaPrima: "3.2867", // detalhado: 3,28666...
        embalagem: "1.3333",
        maoObra: "30",
        despesasFixas: "300",
        qtd: "50",
        materiaPrimaDetalhada: "1",
        maoObraDetalhada: "1",
      },
    };
    const custoSalvo = Math.round((3.286666 + 1.333333 + 30 + 6) * 100) / 100;
    expect(custoDiretoDoProduto(custoSalvo, bk)).toBeCloseTo(34.62, 2);
  });
});
