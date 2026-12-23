import { describe, expect, it } from "vitest";
import {
  codigosParaSalvar,
  completarCodigos,
  eanInterno,
  eanValido,
  gerarEan,
  gerarSku,
  gerarSkuDaVariacao,
  problemaDosCodigos,
  SKU_MAX,
  type CodigosEmUso,
} from "./codigosProduto";

const uso = (skus: string[] = [], eans: string[] = []): CodigosEmUso => ({
  skus: new Set(skus),
  eans: new Set(eans),
});

describe("eanValido", () => {
  it.each(["4006381333931", "96385074", "036000291452", "14006381333938", "4006381 333931"])(
    "aceita %s",
    (e) => expect(eanValido(e)).toBe(true),
  );
  it.each(["4006381333932", "123", "0000000000000", "7.89E+12", "abc", ""])("recusa %s", (e) =>
    expect(eanValido(e)).toBe(false),
  );
});

describe("gerarEan", () => {
  it("sai válido e na faixa de uso interno, nunca com prefixo de empresa", () => {
    const u = uso();
    for (let i = 0; i < 300; i++) {
      const e = gerarEan(u);
      expect(eanValido(e)).toBe(true);
      expect(eanInterno(e)).toBe(true);
    }
    expect(u.eans.size).toBe(300);
  });
  it("sorteia de novo quando o código já existe", () => {
    const zeros = gerarEan(uso(), () => 0);
    let n = 0;
    expect(gerarEan(uso([], [zeros]), () => (n++ < 11 ? 0 : 1))).not.toBe(zeros);
  });
});

describe("SKU", () => {
  it("usa o nome, sem acento e sem palavra de ligação", () => {
    expect(gerarSku("Caneca de Lua Azul", uso(), () => 0)).toBe("CAN-LUA-AAAA");
    expect(gerarSku("Pão", uso(), () => 0)).toBe("PAO-AAAA");
    expect(gerarSku("✿", uso(), () => 0)).toBe("PRO-AAAA");
  });
  it("não repete, nem mudando maiúscula", () => {
    let n = 0;
    expect(gerarSku("Vela", uso(["vel-aaaa"]), () => (n++ < 4 ? 0 : 1))).toBe("VEL-BBBB");
  });
  it("variação leva o código do produto, e o nome parecido ganha número", () => {
    const u = uso();
    expect(gerarSkuDaVariacao("CAN", "Azul / P", u)).toBe("CAN-AZU-P");
    expect(gerarSkuDaVariacao("CAN", "Azulão / P", u)).toBe("CAN-AZU-P-2");
    expect(gerarSkuDaVariacao("X".repeat(60), "Azul / P", u).length).toBeLessThanOrEqual(SKU_MAX);
  });
});

describe("completarCodigos", () => {
  it("só preenche o vazio", () => {
    const r = completarCodigos(
      { nome: "Caneca", sku: "MEU-1", ean: "" },
      [
        { nome: "Azul", sku: "", ean: "4006381333931" },
        { nome: "Rosa", sku: "R", ean: "" },
      ],
      uso(),
    );
    expect(r.produto.sku).toBe("MEU-1");
    expect(eanValido(r.produto.ean)).toBe(true);
    expect(r.variacoes[0]).toMatchObject({ sku: "MEU-1-AZU", ean: "4006381333931" });
    expect(r.variacoes[1].sku).toBe("R");
  });
  it("gera só o que foi pedido", () => {
    const r = completarCodigos({ nome: "Vela", sku: "", ean: "" }, [], uso(), {
      sku: true,
      ean: false,
    });
    expect(r.produto.sku).not.toBe("");
    expect(r.produto.ean).toBe("");
  });
});

describe("problemaDosCodigos", () => {
  it("vazio passa: nada é obrigatório", () => {
    expect(
      problemaDosCodigos({ sku: "", ean: "" }, [
        { nome: "Azul", sku: "", ean: "" },
        { nome: "Rosa", sku: "", ean: "" },
      ]),
    ).toBeNull();
  });
  it("EAN errado diz de quem é; SKU repetido não passa", () => {
    expect(
      problemaDosCodigos({ sku: "", ean: "" }, [{ nome: "Azul", sku: "", ean: "1" }]),
    ).toContain("Azul");
    expect(
      problemaDosCodigos({ sku: "a", ean: "" }, [{ nome: "Azul", sku: "A ", ean: "" }]),
    ).toContain("repetido");
  });
  it("vai limpo pro banco", () => {
    expect(codigosParaSalvar({ sku: " A ", ean: "4006381-333931" })).toEqual({
      sku: "A",
      ean: "4006381333931",
    });
    expect(codigosParaSalvar({ sku: " ", ean: "" })).toEqual({ sku: null, ean: null });
  });
});
