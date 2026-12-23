import { beforeEach, describe, expect, it, vi } from "vitest";

const banco = vi.hoisted(() => ({ tabelas: {} as Record<string, unknown> }));
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: {
    from: (tabela: string) => {
      const r = { data: null, error: null, ...(banco.tabelas[tabela] as object) };
      const q: Record<string, unknown> = {
        maybeSingle: async () => r,
        then: (ok: (v: unknown) => unknown) => Promise.resolve(r).then(ok),
      };
      for (const m of ["select", "eq", "in", "order", "limit"]) q[m] = () => q;
      return q;
    },
  },
}));

import { carregarProdutoShopee } from "./shopeeProduto.server";

const sku = (id: string, variacao: string | null) => ({
  id,
  variacao,
  sku: null,
  preco_venda: null,
});

beforeEach(() => {
  banco.tabelas = {
    produtos: { data: { nome: "Bolsa", preco_venda: 100, pronta_entrega: true } },
    produto_skus: { data: [sku("a", "Azul"), sku("b", "Rosa"), sku("p", null)] },
    custos_marca: { data: { acrescimo_canais: { shopee: 40 } } },
    estoque_saldos: { data: [{ sku_id: "a", saldo: 3 }] },
    estoque_movimentos: { data: [] },
  };
});

describe("carregarProdutoShopee", () => {
  it("foto fora da pasta da dona, subindo pasta ou em formato recusado não entra", async () => {
    banco.tabelas.produto_fotos = {
      data: [
        "u-1/a.jpg",
        "u-1/../../privado/x.jpg",
        "u-1/%2e%2e/x.jpg",
        "u-2/a.jpg",
        "u-1/b.webp",
      ].map((path) => ({ path })),
    };
    expect((await carregarProdutoShopee("u-1", "x")).produto?.fotos).toEqual(["u-1/a.jpg"]);
  });

  it("preço com o acréscimo, saldo de cada variação e sem a linha padrão antiga", async () => {
    const { produto } = await carregarProdutoShopee("u-1", "x");
    expect(produto?.itens.map((i) => [i.variacao, i.preco, i.quantidade])).toEqual([
      ["Azul", 140, 3],
      ["Rosa", 140, 0],
    ]);
  });

  it.each(["produto_fotos", "custos_marca", "estoque_saldos"])(
    "sem conseguir ler %s, não monta o anúncio pela metade",
    async (tabela) => {
      banco.tabelas[tabela] = { error: { message: "fora" } };
      expect((await carregarProdutoShopee("u-1", "x")).produto).toBeNull();
    },
  );
});
