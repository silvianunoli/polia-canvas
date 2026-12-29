import { describe, expect, it } from "vitest";
import { fiscalVazio, UNIDADES } from "./dadosFiscais";
import {
  sugerirNaArvore,
  camposDaFicha,
  camposVisiveis,
  canaisDeEnvio,
  corpoDaAtualizacao,
  fiscalDoCorpo,
  problemasDoFiscal,
  corpoDasVariacoes,
  corpoDoAnuncio,
  corpoDoPreco,
  fichaSemResposta,
  limitesDaCategoria,
  opcoesDoProduto,
  problemasDaAtualizacao,
  problemasDoAnuncio,
  skusCriados,
  type ItemShopee,
} from "./shopeePublicar";

const item = (p: Partial<ItemShopee> = {}): ItemShopee => ({
  skuId: "s",
  codigo: null,
  variacao: null,
  opcoes: [],
  preco: 20,
  quantidade: 3,
  temMovimento: false,
  ...p,
});
const pacote = { pesoKg: 0.2, alturaCm: 10.2, larguraCm: 5, comprimentoCm: 15 };
const limites = limitesDaCategoria({
  item_name_length_limit: { min_limit: 5, max_limit: 60 },
  tier_variation_name_length_limit: { min_limit: 1, max_limit: 14 },
  dts_limit: { non_pre_order_days_to_ship: 2, days_to_ship_limit: { min_limit: 5, max_limit: 15 } },
});
const base = {
  titulo: "Caderno costurado",
  descricao: "Feito à mão",
  categoriaId: "100",
  fotos: 1,
  pacote,
  eixos: [] as string[],
  itens: [item()],
  prazoDias: 0,
  limites,
};
const cores = [
  item({ skuId: "a", opcoes: ["Azul", "P"] }),
  item({ skuId: "b", opcoes: ["Rosa", "P"], codigo: "R-P" }),
  item({ skuId: "c", opcoes: ["Azul", "G"], preco: 30 }),
];

describe("problemasDoAnuncio", () => {
  it("libera o que está completo", () => expect(problemasDoAnuncio(base)).toEqual([]));

  it("usa os limites da categoria", () => {
    const erros = problemasDoAnuncio({ ...base, titulo: "Oi", categoriaId: null, fotos: 0 });
    expect(erros).toHaveLength(3);
    expect(erros[0]).toContain("5 a 60");
  });

  it("prazo: pronta entrega, encomenda dentro da faixa e fora dela", () => {
    expect(problemasDoAnuncio({ ...base, prazoDias: 7 })).toEqual([]);
    expect(problemasDoAnuncio({ ...base, prazoDias: 4 })[0]).toContain("5 a 15");
    expect(problemasDoAnuncio({ ...base, prazoDias: NaN })).toHaveLength(1);
    const sem = limitesDaCategoria({ dts_limit: { support_pre_order: false } });
    expect(problemasDoAnuncio({ ...base, limites: sem, prazoDias: 7 })[0]).toContain("só aceita");
  });

  it("variação repetida ou com nome comprido não passa", () => {
    const eixos = ["Cor"];
    const itens = [item({ opcoes: ["Azul"] }), item({ opcoes: ["azul"] })];
    expect(problemasDoAnuncio({ ...base, eixos, itens })[0]).toContain("iguais");
    itens[1].opcoes = ["x".repeat(21)];
    expect(problemasDoAnuncio({ ...base, eixos, itens })[0]).toContain("20 letras");
  });
});

describe("opcoesDoProduto", () => {
  it("usa os eixos do cadastro; sem eles, o nome da variação vira uma opção", () => {
    const skus = [
      { variacao: "Azul, P", opcoes: { Cor: "Azul", Tamanho: "P" } },
      { variacao: "Rosa, P", opcoes: { Cor: "Rosa", Tamanho: "P" } },
    ];
    expect(opcoesDoProduto(["Cor", "Tamanho"], skus)).toEqual({
      eixos: ["Cor", "Tamanho"],
      valores: [
        ["Azul", "P"],
        ["Rosa", "P"],
      ],
    });
    expect(opcoesDoProduto([], skus)).toEqual({
      eixos: ["Opção"],
      valores: [["Azul, P"], ["Rosa, P"]],
    });
    expect(opcoesDoProduto(["A", "B", "C"], skus)).toBeNull();
    expect(opcoesDoProduto(["Cor"], [skus[0]])).toEqual({ eixos: [], valores: [[]] });
  });
});

describe("variações", () => {
  it("cada variação aponta para a posição da opção, e volta a ser achada por ela", () => {
    const corpo = corpoDasVariacoes("9", ["Cor", "Tamanho"], cores);
    expect(corpo.model.map((m) => m.tier_index)).toEqual([
      [0, 0],
      [1, 0],
      [0, 1],
    ]);
    expect(corpo.model[1]).toMatchObject({ model_sku: "R-P", seller_stock: [{ stock: 3 }] });
    const modelos = [
      { model_id: 33, tier_index: [0, 1] },
      { model_id: 11, tier_index: [0, 0] },
      { model_id: 22, tier_index: [1, 0] },
    ];
    expect(skusCriados("9", ["Cor", "Tamanho"], cores, modelos)).toEqual(["9:11", "9:22", "9:33"]);
    expect(skusCriados("9", ["Cor", "Tamanho"], cores, modelos.slice(1))).toBeNull();
    expect(skusCriados("9", [], [item()], [])).toEqual(["9"]);
  });
});

describe("ficha da categoria", () => {
  const campos = camposDaFicha([
    { attribute_id: 1, mandatory: false, name: "Opcional" },
    {
      attribute_id: 2,
      mandatory: true,
      name: "Material",
      multi_lang: [{ language: "pt-BR", value: "Material (pt)" }],
      attribute_info: { input_type: 1 },
      attribute_value_list: [
        {
          value_id: 20,
          name: "Papel",
          child_attribute_list: [
            {
              attribute_id: 3,
              mandatory: true,
              name: "Gramatura",
              attribute_info: { input_type: 3, format_type: 2, attribute_unit_list: ["g", "kg"] },
            },
          ],
        },
        { value_id: 21, name: "Couro" },
      ],
    },
  ]);

  it("mostra só o obrigatório, em português, e abre o campo da opção escolhida", () => {
    expect(campos.map((c) => c.nome)).toEqual(["Material (pt)"]);
    expect(camposVisiveis(campos, [{ id: "2", valorId: "21" }])).toHaveLength(1);
    expect(fichaSemResposta(campos, [{ id: "2", valorId: "20" }])).toEqual(["Gramatura"]);
    expect(fichaSemResposta(campos, [{ id: "2", valorId: "999" }])).toEqual(["Material (pt)"]);
  });

  it("número com unidade precisa das duas coisas", () => {
    const com = (texto: string, unidade: string | null) =>
      fichaSemResposta(campos, [
        { id: "2", valorId: "20" },
        { id: "3", texto, unidade },
      ]);
    expect(com("1,5", "g")).toEqual([]);
    expect(com("1,5", null)).toEqual(["Gramatura"]);
    expect(com("muito", "g")).toEqual(["Gramatura"]);
  });

  it("o anúncio nasce pausado, com a ficha no formato da Shopee", () => {
    const corpo = corpoDoAnuncio({
      ...base,
      imagens: ["i1"],
      campos,
      respostas: [
        { id: "2", valorId: "20" },
        { id: "3", texto: "1,5", unidade: "g" },
      ],
      canais: [{ id: 5, nome: "Envio" }],
      prazoDias: 7,
      fiscal: fiscalVazio(),
    });
    expect(corpo).not.toHaveProperty("tax_info");
    expect(corpo).toMatchObject({
      item_status: "UNLIST",
      category_id: 100,
      dimension: { package_height: 11, package_width: 5, package_length: 15 },
      logistic_info: [{ logistic_id: 5, enabled: true }],
      pre_order: { is_pre_order: true, days_to_ship: 7 },
      attribute_list: [
        { attribute_id: 2, attribute_value_list: [{ value_id: 20 }] },
        {
          attribute_id: 3,
          attribute_value_list: [{ value_id: 0, original_value_name: "1.5", value_unit: "g" }],
        },
      ],
    });
  });
});

describe("dados fiscais", () => {
  const cheio = {
    ...fiscalVazio(),
    ncm: "4820.10.00",
    cfopInterno: "5.102",
    cfopExterno: "6102",
    csosn: "102",
    origem: "0",
    unidade: "PAR",
  };

  it("vão com os nomes e a unidade da Shopee, e sem CEST vira 00", () => {
    expect(fiscalDoCorpo(cheio)).toEqual({
      ncm: "48201000",
      same_state_cfop: "5102",
      diff_state_cfop: "6102",
      csosn: "102",
      origin: "0",
      cest: "00",
      measure_unit: "PARES",
    });
    expect(fiscalDoCorpo({ ...cheio, cest: "28.038.00", aliquota: "4,5" })).toMatchObject({
      cest: "2803800",
      federal_state_taxes: "4.50",
    });
  });

  it("toda unidade da Pólia tem nome na Shopee", () => {
    for (const unidade of UNIDADES) expect(problemasDoFiscal({ ...cheio, unidade })).toEqual([]);
  });

  it("todos ou nenhum: em branco passa, pela metade não", () => {
    expect(problemasDoFiscal(fiscalVazio())).toEqual([]);
    expect(fiscalDoCorpo(fiscalVazio())).toBeNull();
    const semNcm = { ...cheio, ncm: "", unidade: "" };
    expect(problemasDoFiscal(semNcm)).toEqual(["Falta nos dados fiscais: NCM, Unidade de medida."]);
    expect(fiscalDoCorpo(semNcm)).toBeNull();
    expect(problemasDoFiscal({ ...cheio, cfopInterno: "6102" })[0]).toMatch(/começa com 5/);
  });

  it("na atualização, só vão se marcados, e marcado em branco não envia", () => {
    const partes = { preco: false, texto: false, fotos: false, pacote: false, fiscal: true };
    const p = { titulo: "T", descricao: "D", imagens: [], pacote, itemId: "9", fiscal: cheio };
    expect(corpoDaAtualizacao({ ...p, partes })).toEqual({
      item_id: 9,
      tax_info: fiscalDoCorpo(cheio),
    });
    const v = { titulo: "", descricao: "", fotos: 0, pacote: {}, precos: [], limites, partes };
    expect(problemasDaAtualizacao({ ...v, fiscal: fiscalVazio() })).toEqual([
      "Preencha os dados fiscais.",
    ]);
  });
});

describe("canaisDeEnvio", () => {
  it("só os ligados na loja, de checkout, que aceitam o pacote em qualquer posição", () => {
    const canal = (id: number, p = {}) => ({ logistics_channel_id: id, enabled: true, ...p });
    const ids = canaisDeEnvio(
      [
        canal(1),
        canal(2, { enabled: false }),
        canal(3, { mask_channel_id: 1 }),
        canal(4, { weight_limit: { item_max_weight: 0.1 } }),
        canal(5, { item_max_dimension: { height: 15, width: 11, length: 5 } }),
        canal(6, { item_max_dimension: { height: 14, width: 14, length: 14 } }),
        canal(7, { item_max_dimension: { dimension_sum: 30 } }),
        canal(8, { fee_type: "CUSTOM_PRICE" }),
        canal(9, { item_max_dimension: { height: 0, width: 0, length: 0, dimension_sum: 0 } }),
      ],
      pacote,
    ).map((c) => c.id);
    expect(ids).toEqual([1, 5, 9]);
  });
});

describe("atualização", () => {
  const partes = { preco: false, texto: false, fotos: false, pacote: false, fiscal: false };
  const fiscal = fiscalVazio();
  const p = { titulo: "T", descricao: "D", imagens: ["i"], pacote, itemId: "9", fiscal };

  it("manda só o que ela marcou", () => {
    expect(corpoDaAtualizacao({ ...p, partes: { ...partes, preco: true } })).toBeNull();
    expect(corpoDaAtualizacao({ ...p, partes: { ...partes, texto: true } })).toEqual({
      item_id: 9,
      item_name: "T",
      description: "D",
    });
  });

  it("nada marcado não envia, e só confere o que foi marcado", () => {
    const v = { titulo: "", descricao: "", fotos: 0, pacote: {}, precos: [20], limites, fiscal };
    expect(problemasDaAtualizacao({ ...v, partes })).toHaveLength(1);
    expect(problemasDaAtualizacao({ ...v, partes: { ...partes, preco: true } })).toEqual([]);
    expect(problemasDaAtualizacao({ ...v, partes: { ...partes, pacote: true } })).toHaveLength(2);
  });

  it("preço por variação, ou zero quando o anúncio não tem", () => {
    expect(corpoDoPreco("9", new Map([["9:11", 20]])).price_list[0].model_id).toBe(11);
    expect(corpoDoPreco("9", new Map([["9", 20]])).price_list[0].model_id).toBe(0);
  });
});

it("preenche também o campo que a opção escolhida abre", () => {
  const base = { opcoes: [], texto: true, tipo: "texto" as const, unidades: [] };
  const filho = { ...base, id: "2", nome: "Filho" };
  const pai = {
    ...base,
    id: "1",
    nome: "Pai",
    opcoes: [{ id: "9", nome: "Sim", filhos: [filho] }],
  };
  const respostas = sugerirNaArvore([pai], (campos) =>
    campos.map((c) => (c.id === "1" ? { id: "1", valorId: "9" } : { id: c.id, texto: "ok" })),
  );
  expect(respostas).toEqual([
    { id: "1", valorId: "9" },
    { id: "2", texto: "ok" },
  ]);
});
