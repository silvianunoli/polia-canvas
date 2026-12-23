import { describe, expect, it } from "vitest";
import {
  casarSkus,
  corpoDaAtualizacao,
  corpoDoPreco,
  podeReenviar,
  situacaoDoAnuncio,
  modoDeSalvar,
  problemasDaAtualizacao,
  type SkuNoTiktok,
} from "./tiktokShopAtualizar";

const nada = { preco: false, texto: false, fotos: false, pacote: false };
const item = (skuId: string | null, variacao: string | null = null) => ({
  skuId,
  codigo: null,
  variacao,
  preco: 10,
  quantidade: 0,
});
const sku = (id: string, valor?: string): SkuNoTiktok => ({
  id,
  price: { sale_price: "9.90" },
  inventory: [{ warehouse_id: "w1", quantity: 3 }],
  sales_attributes: valor ? [{ id: "1", name: "Cor", value_id: "2", value_name: valor }] : [],
});

describe("atualizar anúncio do TikTok", () => {
  it("rascunho continua rascunho e os outros status não mexem", () => {
    expect(modoDeSalvar("DRAFT")).toBe("AS_DRAFT");
    expect(modoDeSalvar("ACTIVATE")).toBe("LISTING");
    expect(modoDeSalvar("PENDING")).toBeNull();
    expect(modoDeSalvar(undefined)).toBeNull();
  });

  it("só casa preço quando todas as variações têm par", () => {
    const skus = [sku("a", "Azul"), sku("b", "Rosa")];
    expect(casarSkus(skus, [item("1", "Azul"), item("2", "Rosa")], new Map())?.size).toBe(2);
    expect(casarSkus(skus, [item("1", "Azul")], new Map())).toBeNull();
    expect(casarSkus([sku("a")], [item(null)], new Map())?.size).toBe(1);
  });

  it("não casa variação ligada a outro produto nem um item em duas variações", () => {
    const skus = [sku("a", "Azul"), sku("b", "Azul")];
    expect(casarSkus(skus, [item("1", "Azul")], new Map())).toBeNull();
    expect(casarSkus([sku("a")], [item("1")], new Map([["a", "9"]]))).toBeNull();
  });

  it("no ar o preço vai à parte; no rascunho exige o estoque completo", () => {
    const corpo = corpoDaAtualizacao({
      modo: "LISTING",
      partes: { ...nada, preco: true },
      titulo: "x",
      descricao: "y",
      imagens: [],
      pacote: {},
      skus: [sku("a")],
      precos: new Map([["a", 12.5]]),
    });
    expect(Object.keys(corpo)).toEqual(["save_mode"]);
    expect(corpoDoPreco(new Map([["a", 12.5]]))).toEqual({
      skus: [{ id: "a", price: { amount: "12.50", currency: "BRL" } }],
    });
    expect(podeReenviar([sku("a")])).toBe(true);
    expect(podeReenviar([{ id: "a", inventory: [{ warehouse_id: "w1" }] }])).toBe(false);
  });

  it("diz a situação do anúncio e o motivo da reprovação", () => {
    expect(situacaoDoAnuncio({ status: "DRAFT" })).toEqual({
      rotulo: "rascunho no TikTok",
      motivo: null,
    });
    expect(
      situacaoDoAnuncio({ status: "FAILED", audit_failed_reasons: [{ reasons: ["Foto ruim."] }] }),
    ).toEqual({ rotulo: "reprovado pelo TikTok", motivo: "Foto ruim." });
    expect(situacaoDoAnuncio({ status: "OUTRO" })).toBeNull();
  });

  it("manda só o que foi marcado", () => {
    const corpo = corpoDaAtualizacao({
      modo: "AS_DRAFT",
      partes: { ...nada, preco: true },
      titulo: "x",
      descricao: "y",
      imagens: ["i"],
      pacote: {},
      skus: [sku("a", "Azul")],
      precos: new Map([["a", 12.5]]),
    });
    expect(Object.keys(corpo)).toEqual(["save_mode", "skus"]);
    expect(corpo.skus![0]).toMatchObject({
      id: "a",
      price: { amount: "12.50", currency: "BRL" },
      inventory: [{ warehouse_id: "w1", quantity: 3 }],
      sales_attributes: [{ id: "1", value_id: "2", value_name: "Azul" }],
    });
  });

  it("recusa sem nada marcado e sem medidas", () => {
    const base = { titulo: "t", descricao: "d", fotos: 1, pacote: {}, precos: [] };
    expect(problemasDaAtualizacao({ ...base, partes: nada })).toHaveLength(1);
    expect(problemasDaAtualizacao({ ...base, partes: { ...nada, pacote: true } })).toHaveLength(1);
  });
});
