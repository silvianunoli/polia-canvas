import { describe, expect, it } from "vitest";
import {
  atributosObrigatorios,
  atributosSemResposta,
  chaveDoEnvio,
  corpoDoRascunho,
  depositoDeVenda,
  filtrarCategorias,
  descricaoHtml,
  problemasDoRascunho,
  type ItemRascunho,
} from "./tiktokShopPublicar";

const item: ItemRascunho = {
  skuId: null,
  codigo: null,
  variacao: null,
  preco: 24.9,
  quantidade: 3,
};
const pacote = { pesoKg: 0.08, alturaCm: 4.2, larguraCm: 10, comprimentoCm: 12 };
const base = {
  titulo: "Chaveiro",
  descricao: "Feito em 3D.",
  categoriaId: "600001",
  fotos: 1,
  pacote,
  itens: [item],
};

describe("descricaoHtml", () => {
  it("escapa o que ela escreveu e separa parágrafos", () => {
    expect(descricaoHtml("a <b> & c\nd\n\ne")).toBe("<p>a &lt;b&gt; &amp; c<br>d</p><p>e</p>");
  });
});

describe("atributosObrigatorios", () => {
  it("fica só com a ficha obrigatória, lendo o nome torto da API", () => {
    const r = atributosObrigatorios([
      {
        id: "1",
        name: "Material",
        type: "PRODUCT_PROPERTY",
        is_requried: true,
        values: [{ id: "9", name: "PLA" }],
      },
      { id: "2", name: "Cor", type: "SALES_PROPERTY", is_requried: true },
      { id: "3", name: "Ocasião", type: "PRODUCT_PROPERTY", is_requried: false },
    ]);
    expect(r).toEqual([
      { id: "1", nome: "Material", opcoes: [{ id: "9", nome: "PLA" }], texto: false },
    ]);
    expect(atributosSemResposta(r, [])).toEqual(["Material"]);
    expect(atributosSemResposta(r, [{ id: "1", texto: "PETG" }])).toEqual(["Material"]);
    expect(atributosSemResposta(r, [{ id: "1", valorId: "9" }])).toEqual([]);
  });
});

describe("problemasDoRascunho", () => {
  it("libera o envio com tudo preenchido", () => {
    expect(problemasDoRascunho(base)).toEqual([]);
  });
  it("aponta o que falta", () => {
    const faltas = problemasDoRascunho({
      ...base,
      titulo: " ",
      categoriaId: null,
      fotos: 0,
      pacote: {},
      itens: [{ ...item, preco: 0, quantidade: 1.5 }],
    });
    expect(faltas).toHaveLength(7);
  });
  it("avisa quando o peso vem em gramas", () => {
    expect(problemasDoRascunho({ ...base, pacote: { ...pacote, pesoKg: 200 } })).toEqual([
      "O peso é em quilos: 200 gramas se escreve 0,2.",
    ]);
  });
  it("pede nome em cada variação", () => {
    expect(problemasDoRascunho({ ...base, itens: [item, item] })).toEqual([
      "Dê um nome a cada variação no cadastro do produto.",
    ]);
  });
});

describe("corpoDoRascunho", () => {
  const entrada = {
    ...base,
    imagens: ["uri-1"],
    nomeDoEixo: "Modelo",
    depositoId: "77",
    atributos: [],
    respostas: [],
    chave: "abc",
  };
  it("vai sempre como rascunho, em reais, quilos e centímetros inteiros", () => {
    const c = corpoDoRascunho(entrada);
    expect(c.save_mode).toBe("AS_DRAFT");
    expect(c.package_weight).toEqual({ value: "0.08", unit: "KILOGRAM" });
    expect(c.package_dimensions.height).toBe("5");
    expect(c.skus).toEqual([
      {
        price: { amount: "24.90", currency: "BRL" },
        inventory: [{ warehouse_id: "77", quantity: 3 }],
      },
    ]);
    expect(c).not.toHaveProperty("product_attributes");
  });
  it("manda as variações com o nome do eixo", () => {
    const c = corpoDoRascunho({
      ...entrada,
      itens: [
        { ...item, variacao: "Ovo", codigo: "OVO" },
        { ...item, variacao: "Pão" },
      ],
    });
    expect(c.skus[0]).toMatchObject({
      seller_sku: "OVO",
      sales_attributes: [{ name: "Modelo", value_name: "Ovo" }],
    });
  });
});

describe("depositoDeVenda", () => {
  it("prefere o padrão ativo e ignora o de devolução", () => {
    expect(
      depositoDeVenda([
        { id: "1", type: "RETURN_WAREHOUSE", is_default: true },
        { id: "2", type: "SALES_WAREHOUSE" },
        { id: "3", type: "SALES_WAREHOUSE", is_default: true },
      ]),
    ).toBe("3");
    expect(depositoDeVenda([{ id: "4", effect_status: "DISABLED" }])).toBeNull();
  });
});

describe("chaveDoEnvio", () => {
  it("repete para o mesmo envio e muda quando algo muda", async () => {
    const a = await chaveDoEnvio({ titulo: "a" });
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
    expect(await chaveDoEnvio({ titulo: "a" })).toBe(a);
    expect(await chaveDoEnvio({ titulo: "b" })).not.toBe(a);
  });
});

describe("filtrarCategorias", () => {
  const arvore = [
    { id: "1", local_name: "Papelaria", is_leaf: false },
    { id: "2", parent_id: "1", local_name: "Cadernos", is_leaf: true },
    { id: "3", parent_id: "1", local_name: "Canetas", is_leaf: true },
    {
      id: "4",
      parent_id: "1",
      local_name: "Caderno raro",
      is_leaf: true,
      permission_statuses: ["INVITE_ONLY"],
    },
  ];
  it("acha pela folha ou pelo caminho, sem ligar pra acento, e tira a de convite", () => {
    expect(filtrarCategorias(arvore, "cadérno")).toEqual([
      { id: "2", nome: "Papelaria > Cadernos" },
    ]);
    expect(filtrarCategorias(arvore, "papelaria").map((c) => c.id)).toEqual(["2", "3"]);
    expect(filtrarCategorias(arvore, " ")).toEqual([]);
  });
});
