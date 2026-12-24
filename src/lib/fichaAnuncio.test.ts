import { describe, expect, it } from "vitest";
import { eanOficial } from "./codigosProduto";
import {
  fichaParaSalvar,
  fichaVazia,
  lerFichaAnuncio,
  preencherFicha,
  problemaDaFicha,
  problemaDoEnvio,
  type CampoComum,
  type DadosParaPreencher,
} from "./fichaAnuncio";

const campo = (id: string, nome: string, troca: Partial<CampoComum> = {}): CampoComum => ({
  id,
  nome,
  opcoes: [],
  texto: true,
  unidades: [],
  ...troca,
});
const dados = (troca: Partial<DadosParaPreencher> = {}): DadosParaPreencher => ({
  ficha: fichaVazia(),
  detalhes: [],
  marcaPadrao: "",
  doProduto: [],
  daCategoria: [],
  ...troca,
});
const ficha = (troca: object) => ({ ...fichaVazia(), ...troca });

describe("preencherFicha", () => {
  it("usa a opção da lista sem ligar para acento, e escreve quando a lista não tem", () => {
    const cor = campo("COLOR", "Cor", { opcoes: [{ id: "5", nome: "Amarelo" }] });
    expect(preencherFicha([cor], dados({ ficha: ficha({ cor: " AMARELO" }) }))).toEqual([
      { id: "COLOR", valorId: "5" },
    ]);
    expect(preencherFicha([cor], dados({ ficha: ficha({ cor: "Mostarda" }) }))).toEqual([
      { id: "COLOR", texto: "Mostarda" },
    ]);
    const soLista = { ...cor, texto: false };
    expect(preencherFicha([soLista], dados({ ficha: ficha({ cor: "Mostarda" }) }))).toEqual([]);
  });

  it("acha pelo nome em outro marketplace e converte a medida", () => {
    const d = dados({
      ficha: ficha({ alturaCm: "10,5", extras: [{ nome: "Capacidade", valor: "325 ml" }] }),
    });
    expect(
      preencherFicha(
        [
          campo("77", "Altura", { unidades: ["mm"] }),
          campo("78", "capacidade", { unidades: ["mL"] }),
          campo("79", "Capacidade", { unidades: ["kg"] }),
        ],
        d,
      ),
    ).toEqual([
      { id: "77", texto: "105", unidade: "mm" },
      { id: "78", texto: "325", unidade: "mL" },
    ]);
  });

  it("cadastro vence o guardado; o de outro produto não passa cor nem modelo", () => {
    const campos = [
      campo("BRAND", "Marca"),
      campo("MODEL", "Modelo"),
      campo("COLOR", "Cor"),
      campo("EMPTY_GTIN_REASON", "Motivo de GTIN vazio", {
        texto: false,
        opcoes: [{ id: "7", nome: "Artesanal" }],
      }),
    ];
    expect(
      preencherFicha(
        campos,
        dados({
          ficha: ficha({ modelo: "A5" }),
          marcaPadrao: "Aimer",
          doProduto: [{ id: "MODEL", texto: "Velho" }],
          daCategoria: [
            { id: "COLOR", texto: "Azul" },
            { id: "EMPTY_GTIN_REASON", valorId: "7" },
          ],
        }),
      ),
    ).toEqual([
      { id: "BRAND", texto: "Aimer" },
      { id: "MODEL", texto: "A5" },
      { id: "EMPTY_GTIN_REASON", valorId: "7" },
    ]);
  });

  it("opção guardada que saiu da lista não volta", () => {
    expect(
      preencherFicha(
        [campo("X", "Tipo", { texto: false, opcoes: [{ id: "1", nome: "A" }] })],
        dados({ doProduto: [{ id: "X", valorId: "2" }] }),
      ),
    ).toEqual([]);
  });

  it("formato de venda sai das unidades", () => {
    const f = campo("SALE_FORMAT", "Formato de venda", {
      opcoes: [
        { id: "u", nome: "Unidade" },
        { id: "k", nome: "Kit" },
      ],
    });
    const com = (unidades: string) => preencherFicha([f], dados({ ficha: ficha({ unidades }) }));
    expect(com("1")).toEqual([{ id: "SALE_FORMAT", valorId: "u" }]);
    expect(com("3")).toEqual([{ id: "SALE_FORMAT", valorId: "k" }]);
    expect(com("")).toEqual([]);
  });
});

describe("cadastro", () => {
  it("lê só o conhecido e grava só o preenchido", () => {
    const lida = lerFichaAnuncio({ marca: "Aimer", x: 1, cor: 3, extras: [{ nome: "a" }, null] });
    expect(lida.marca).toBe("Aimer");
    expect(lida.cor).toBe("");
    expect(fichaParaSalvar(lida)).toEqual({ marca: "Aimer" });
    expect(fichaParaSalvar(fichaVazia())).toEqual({});
  });
  it("confere os números e a linha pela metade", () => {
    expect(problemaDaFicha(fichaVazia())).toBeNull();
    expect(problemaDaFicha(ficha({ alturaCm: "dez" }))).toMatch(/medidas/);
    expect(problemaDaFicha(ficha({ unidades: "1,5" }))).toMatch(/inteiro/);
    expect(problemaDaFicha(ficha({ extras: [{ nome: "Folhas", valor: "" }] }))).toMatch(/linha/);
    const envio = { pesoKg: "0,2", alturaCm: "10", larguraCm: "", comprimentoCm: "", prazo: "" };
    expect(problemaDoEnvio(envio)).toBeNull();
    expect(problemaDoEnvio({ ...envio, pesoKg: "200" })).toMatch(/quilos/);
    expect(problemaDoEnvio({ ...envio, prazo: "0" })).toMatch(/prazo/);
  });
});

it("EAN de uso interno não vai para marketplace", () => {
  expect(eanOficial("7891000315507")).toBe("7891000315507");
  expect(eanOficial("2000000000008")).toBeNull();
  expect(eanOficial("7891000315500")).toBeNull();
  expect(eanOficial(null)).toBeNull();
});
