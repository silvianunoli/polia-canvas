import { describe, expect, it } from "vitest";
import {
  faltamNoFiscal,
  fiscalParaSalvar,
  fiscalVazio,
  lerFiscal,
  linhasDoFiscal,
  problemaDoFiscal,
} from "./dadosFiscais";

describe("dados fiscais", () => {
  it("vazio não é erro e grava {}", () => {
    expect(problemaDoFiscal(fiscalVazio())).toBeNull();
    expect(fiscalParaSalvar(fiscalVazio())).toEqual({});
    expect(faltamNoFiscal(fiscalVazio())).toHaveLength(6);
  });
  it("confere o formato do que foi preenchido", () => {
    expect(problemaDoFiscal({ ...fiscalVazio(), ncm: "4820.10.00" })).toBeNull();
    expect(problemaDoFiscal({ ...fiscalVazio(), ncm: "4820" })).toBe("O NCM tem 8 números.");
    expect(problemaDoFiscal({ ...fiscalVazio(), cfopInterno: "6102" })).toMatch(/começa com 5/);
    expect(problemaDoFiscal({ ...fiscalVazio(), cfopExterno: "6.102" })).toBeNull();
    expect(problemaDoFiscal({ ...fiscalVazio(), aliquota: "abc" })).not.toBeNull();
  });
  it("ignora chave e valor estranhos do banco", () => {
    const f = lerFiscal({ ncm: "48201000", natureza: ["venda", "x"], origem: 0, outra: "1" });
    expect(f.natureza).toEqual(["venda"]);
    expect(f.origem).toBe("");
    expect(linhasDoFiscal(f).map((l) => l.rotulo)).toEqual(["NCM", "Natureza da operação"]);
  });
});
