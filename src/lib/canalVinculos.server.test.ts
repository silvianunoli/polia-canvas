import { beforeEach, describe, expect, it, vi } from "vitest";

const banco = vi.hoisted(() => ({ ligou: [] as unknown[] }));
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: {
    from: (tabela: string) => {
      const r = {
        error: null,
        data: {
          profiles: { plano: "projete" },
          canal_conexoes: { status: "conectada" },
          produto_skus: [{ id: "sku-1", variacao: null, sku: "A1" }],
        }[tabela],
      };
      const q: Record<string, unknown> = {
        maybeSingle: async () => r,
        then: (ok: (v: unknown) => unknown) => Promise.resolve(r).then(ok),
        upsert: async (v: unknown) => {
          banco.ligou.push(v);
          return { error: null };
        },
      };
      for (const m of ["select", "eq", "in"]) q[m] = () => q;
      return q;
    },
  },
}));

import { salvarVinculos } from "./canalVinculos.server";

/** Cliente da sessão: cria o produto p-1, e o estoque responde o que o teste pedir. */
function sessao(erroEstoque: unknown, erroApagar: unknown = null) {
  const filtros: unknown[] = [];
  const apagar = {
    eq: (c: string, v: string) => {
      filtros.push([c, v]);
      return apagar;
    },
    then: (ok: (v: unknown) => unknown) => Promise.resolve({ error: erroApagar }).then(ok),
  };
  const supabase = {
    from: () => ({
      insert: () => ({
        select: () => ({ single: async () => ({ data: { id: "p-1" }, error: null }) }),
      }),
      delete: () => apagar,
    }),
    rpc: async () => ({ error: erroEstoque }),
  };
  return { filtros, supabase };
}

const criar = (supabase: unknown) =>
  salvarVinculos({
    userId: "u-1",
    supabase: supabase as never,
    canal: "shopee",
    nomeCanal: "Shopee",
    artigo: "a",
    itens: [
      { produtoExternoId: "9", skuExternoId: "9", destino: "novo", titulo: "Bolsa", codigo: "A1" },
    ],
  });

beforeEach(() => {
  banco.ligou.length = 0;
});

describe("salvarVinculos: produto novo", () => {
  it("cria, liga e devolve o produto para a tela completar", async () => {
    const { supabase, filtros } = sessao(null);
    expect(await criar(supabase)).toMatchObject({
      ligados: 1,
      criados: 1,
      avisos: [],
      produtosCriados: ["p-1"],
    });
    expect(filtros).toEqual([]);
  });

  it("código repetido: desfaz o produto, explica e não liga nada", async () => {
    const { supabase, filtros } = sessao({ code: "23505" });
    const r = await criar(supabase);
    expect(r).toMatchObject({ ok: true, ligados: 0, criados: 0, produtosCriados: [] });
    expect(r.avisos[0]).toContain("já está em outro produto");
    expect(filtros).toEqual([
      ["id", "p-1"],
      ["user_id", "u-1"],
    ]);
    expect(banco.ligou).toEqual([]);
  });

  it("outra falha não culpa o código; sem conseguir desfazer, manda conferir", async () => {
    expect((await criar(sessao({ code: "XX000" }).supabase)).avisos[0]).toContain("Tenta de novo");
    expect((await criar(sessao({ code: "23505" }, { message: "x" }).supabase)).avisos[0]).toContain(
      "foi criado",
    );
  });
});
