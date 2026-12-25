import { describe, expect, it } from "vitest";
import {
  taxaDoExtrato,
  taxasPrevistas,
} from "../../supabase/functions/_shared/taxaInformadaTiktok.ts";

// Pedido real de 24/12/2026: 49,90 - 4,99 - 4,00 - 2,99 - 2,12 = 35,80.
const real = {
  type: "ORDER",
  order_id: "1",
  est_revenue_amount: "49.90",
  est_settlement_amount: "35.80",
  est_fee_tax_amount: "-14.10",
  est_shipping_cost_amount: "0",
};

describe("taxasPrevistas (VND-50)", () => {
  it("lê a taxa do pedido real, com o sinal negativo", () => {
    expect(taxasPrevistas([real]).get("1")).toEqual({ receita: 49.9, taxa: 14.1, custoEnvio: 0 });
  });

  it("aceita a taxa positiva, se a conta fechar", () => {
    const r = taxasPrevistas([{ ...real, est_fee_tax_amount: "14.10" }]).get("1");
    expect(r?.taxa).toBe(14.1);
  });

  it("separa o frete que ficou com a vendedora", () => {
    const r = taxasPrevistas([
      { ...real, est_settlement_amount: "25.80", est_shipping_cost_amount: "-10" },
    ]).get("1");
    expect(r).toEqual({ receita: 49.9, taxa: 14.1, custoEnvio: 10 });
  });

  it("subsídio de frete abate a taxa", () => {
    const r = taxasPrevistas([
      { ...real, est_settlement_amount: "37.80", est_shipping_cost_amount: "2" },
    ]).get("1");
    expect(r).toEqual({ receita: 49.9, taxa: 12.1, custoEnvio: 0 });
  });

  it("frete vazio antes da entrega conta zero", () => {
    expect(taxasPrevistas([{ ...real, est_shipping_cost_amount: "" }]).get("1")?.taxa).toBe(14.1);
  });

  it("ignora conta que não fecha, taxa ausente e o que não é pedido", () => {
    expect(taxasPrevistas([{ ...real, est_settlement_amount: "30" }]).size).toBe(0);
    expect(taxasPrevistas([{ ...real, est_fee_tax_amount: undefined }]).size).toBe(0);
    expect(taxasPrevistas([{ ...real, type: "CHARGE_BACK" }]).size).toBe(0);
  });

  it("soma o pedido que vem em mais de uma linha", () => {
    expect(taxasPrevistas([real, real]).get("1")).toEqual({
      receita: 99.8,
      taxa: 28.2,
      custoEnvio: 0,
    });
  });
});

describe("taxaDoExtrato (VND-50)", () => {
  it("soma as taxas de cada item", () => {
    expect(
      taxaDoExtrato({
        order_id: "1",
        revenue_amount: "200",
        settlement_amount: "115",
        shipping_cost_amount: "-70",
        sku_transactions: [{ fee_tax_amount: "-10" }, { fee_tax_amount: "-5" }],
      }),
    ).toEqual({ receita: 200, taxa: 15, custoEnvio: 70 });
  });

  it("sem extrato ainda, não inventa valor", () => {
    expect(taxaDoExtrato(null)).toBeNull();
    expect(taxaDoExtrato({ order_id: "1", sku_transactions: [] })).toBeNull();
    expect(
      taxaDoExtrato({
        revenue_amount: "10",
        settlement_amount: "10",
        sku_transactions: [{}],
      }),
    ).toBeNull();
  });
});
