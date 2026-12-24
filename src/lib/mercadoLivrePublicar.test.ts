import { describe, expect, it } from "vitest";
import {
  camposDaFicha,
  codigoDoAnuncio,
  corpoDoAnuncio,
  fichaSemResposta,
  motivoDaRecusa,
  problemasDoAnuncio,
  recusouOModelo,
  soAvisos,
} from "./mercadoLivrePublicar";

const pacote = { pesoKg: 0.2, alturaCm: 10.2, larguraCm: 12, comprimentoCm: 15 };
const base = {
  titulo: "Caneca",
  descricao: "Feita à mão",
  categoriaId: "MLB1",
  fotos: 1,
  pacote,
  preco: 50,
  quantidade: 3,
  prazoDias: 5,
};

describe("problemasDoAnuncio", () => {
  it("completo não tem falta", () => expect(problemasDoAnuncio(base)).toEqual([]));
  it.each([
    [{ titulo: "a".repeat(61) }, /título/],
    [{ descricao: " " }, /descrição/],
    [{ categoriaId: null }, /categoria/],
    [{ fotos: 0 }, /foto/],
    [{ pacote: { ...pacote, pesoKg: 200 } }, /quilos/],
    [{ pacote: { ...pacote, alturaCm: NaN } }, /altura/],
    [{ preco: NaN }, /preço/],
    [{ quantidade: 0 }, /quantidade/],
    [{ quantidade: 1.5 }, /quantidade/],
    [{ prazoDias: 46 }, /prazo/],
  ])("%o acusa a falta", (troca, frase) => {
    const faltas = problemasDoAnuncio({ ...base, ...troca });
    expect(faltas).toHaveLength(1);
    expect(faltas[0]).toMatch(frase);
  });
});

const atributos = [
  { id: "BRAND", name: "Marca", tags: { required: true }, value_type: "string" },
  {
    id: "MATERIAL",
    name: "Material",
    tags: ["catalog_required"],
    value_type: "list",
    values: [{ id: "9", name: "Cerâmica" }],
  },
  {
    id: "CAPACITY",
    name: "Capacidade",
    tags: { required: true },
    value_type: "number_unit",
    default_unit: "mL",
  },
  { id: "GTIN", name: "Código", tags: { conditional_required: true } },
  {
    id: "EMPTY_GTIN_REASON",
    name: "Motivo de não ter código",
    value_type: "list",
    values: [{ id: "7", name: "Artesanal" }],
  },
  { id: "COLOR", name: "Cor", tags: {}, value_type: "string" },
  { id: "OCULTO", name: "x", tags: { hidden: true }, value_type: "string" },
  { id: "SELLER_PACKAGE_WEIGHT", tags: { required: true } },
  { id: "FIXO", tags: { required: true, read_only: true } },
];

describe("ficha", () => {
  const campos = camposDaFicha(atributos);
  it("obrigatórios primeiro, opcionais depois, e o motivo só para quem não tem EAN", () => {
    expect(campos.map((c) => c.id)).toEqual([
      "BRAND",
      "MATERIAL",
      "CAPACITY",
      "EMPTY_GTIN_REASON",
      "COLOR",
    ]);
    expect(campos.find((c) => c.id === "COLOR")?.obrigatorio).toBe(false);
    expect(camposDaFicha(atributos, true).map((c) => c.id)).not.toContain("EMPTY_GTIN_REASON");
    expect(camposDaFicha(atributos.filter((a) => a.id !== "GTIN")).map((c) => c.id)).not.toContain(
      "EMPTY_GTIN_REASON",
    );
  });
  it("opção inventada e medida sem número contam como vazias", () => {
    expect(
      fichaSemResposta(campos, [
        { id: "BRAND", texto: "Aimer" },
        { id: "MATERIAL", valorId: "999" },
        { id: "CAPACITY", texto: "grande" },
        { id: "EMPTY_GTIN_REASON", valorId: "7" },
      ]),
    ).toEqual(["Material", "Capacidade"]);
  });
  it("monta o corpo nos dois modelos, com medidas arredondadas para cima", () => {
    const p = {
      titulo: " Caneca ",
      categoriaId: "MLB1",
      tipo: "gold_special" as const,
      preco: 49.999,
      quantidade: 3,
      prazoDias: 5,
      fotos: ["https://x/1.jpg"],
      codigo: "CAN",
      pacote,
      campos,
      respostas: [
        { id: "BRAND", texto: "Aimer" },
        { id: "MATERIAL", valorId: "9" },
        { id: "CAPACITY", texto: "0,3" },
        { id: "INVENTADO", texto: "x" },
      ],
    };
    const corpo = corpoDoAnuncio({ ...p, modo: "familia" });
    expect(corpo).toMatchObject({ family_name: "Caneca", price: 50, available_quantity: 3 });
    expect(corpo).not.toHaveProperty("title");
    expect(corpo.attributes).toEqual([
      { id: "BRAND", value_name: "Aimer" },
      { id: "MATERIAL", value_id: "9", value_name: "Cerâmica" },
      { id: "CAPACITY", value_name: "0.3 mL" },
      { id: "SELLER_SKU", value_name: "CAN" },
      { id: "SELLER_PACKAGE_WEIGHT", value_name: "200 g" },
      { id: "SELLER_PACKAGE_HEIGHT", value_name: "11 cm" },
      { id: "SELLER_PACKAGE_WIDTH", value_name: "12 cm" },
      { id: "SELLER_PACKAGE_LENGTH", value_name: "15 cm" },
    ]);
    const antigo = corpoDoAnuncio({ ...p, modo: "titulo", prazoDias: 0 });
    expect(antigo).toMatchObject({ title: "Caneca" });
    expect(antigo).not.toHaveProperty("family_name");
    expect(antigo).not.toHaveProperty("sale_terms");
  });
});

it("recusa: aviso não conta e o modelo do nome é reconhecido", () => {
  const causas = [
    { type: "warning", message: "aviso" },
    { type: "error", message: "Falta a marca" },
  ];
  expect(motivoDaRecusa(causas, "Validation error")).toBe("Falta a marca");
  expect(motivoDaRecusa([], "Validation error")).toBe("Validation error");
  expect(recusouOModelo([{ message: "The field family_name is required" }], null)).toBe(true);
  expect(recusouOModelo(causas, "Validation error")).toBe(false);
});

it("sem código no cadastro usa um fixo do produto", () => {
  const id = "12345678-abcd-1111-1111-111111111111";
  expect(codigoDoAnuncio(" A1 ", id)).toBe("A1");
  expect(codigoDoAnuncio(null, id)).toBe("POLIA-12345678-ABCD");
});

it("recusa sem frase de erro: mostra o código, ou o aviso, nunca só o genérico", () => {
  expect(motivoDaRecusa([{ code: "item.price.invalid" }], "Validation error")).toBe(
    "item.price.invalid",
  );
  const aviso = [{ type: "warning", message: "Foto pequena" }];
  expect(motivoDaRecusa(aviso, "Validation error")).toBe("Foto pequena");
  expect(soAvisos(aviso)).toBe(true);
  expect(soAvisos([...aviso, { type: "error", message: "x" }])).toBe(false);
  expect(soAvisos([])).toBe(false);
});

it("conta sem permissão: diz a pendência em português, ou onde procurar", () => {
  expect(motivoDaRecusa([{ code: "address_pending" }], "seller.unable_to_list")).toMatch(
    /falta completar o endereço/,
  );
  const semCausa = motivoDaRecusa([], "seller.unable_to_list");
  expect(semCausa).toMatch(/endereço, telefone/);
  expect(semCausa).not.toMatch(/unable_to_list/);
});
