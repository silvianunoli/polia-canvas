import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => {
    const builder = {
      inputValidator: () => builder,
      middleware: () => builder,
      handler:
        (fn: (ctx: { data: unknown; context: unknown }) => unknown) =>
        async (opts?: { data?: unknown; context?: unknown }) =>
          fn({ data: opts?.data, context: opts?.context }),
    };
    return builder;
  },
}));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));

const tabelas = vi.hoisted(() => ({}) as Record<string, unknown>);
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: {
    from: (tabela: string) => {
      const r = { data: tabelas[tabela] ?? null, error: null };
      const q: Record<string, unknown> = {
        then: (ok: (v: unknown) => unknown) => Promise.resolve(r).then(ok),
      };
      for (const m of ["select", "eq", "in", "not"]) q[m] = () => q;
      return q;
    },
  },
}));

const vinculos = vi.hoisted(() => ({ salvar: vi.fn(), detalhe: vi.fn() }));
vi.mock("./canalVinculos.server", () => ({
  temPro: async () => true,
  salvarVinculos: vinculos.salvar,
}));
vi.mock("./tiktokShopApi", () => ({
  tiktokAbertoPara: () => true,
  detalheProduto: vinculos.detalhe,
}));
vi.mock("./tiktokShopAcesso.server", () => ({
  obterAcessoTiktok: async () => ({ acesso: { accessToken: "t", shopCipher: "c" }, error: null }),
}));

import { ligarPendentesTiktok } from "./tiktokShopPublicar.functions";

const ligar = ligarPendentesTiktok as unknown as (opts: unknown) => Promise<unknown>;
const rodar = (pular = 0) => ligar({ data: { pular }, context: { userId: "u-1", supabase: {} } });
const enviado = (id: string, controla: boolean) => ({
  id,
  tiktok_produto_id: `tt-${id}`,
  controla_estoque: controla,
});
const anuncio = (skus: string[]) => ({
  produto: {
    id: "tt",
    status: "DRAFT",
    skus: skus.map((id) => ({ id, inventory: [{ quantity: 3 }] })),
  },
  error: null,
});

beforeEach(() => {
  for (const k of Object.keys(tabelas)) delete tabelas[k];
  vinculos.salvar.mockReset().mockImplementation(async (p: { itens: unknown[] }) => ({
    ligados: p.itens.length,
  }));
  vinculos.detalhe.mockReset().mockResolvedValue(anuncio(["sku-tt"]));
});

describe("ligarPendentesTiktok", () => {
  it("peça sem controle de estoque é ligada sem passar a controlar", async () => {
    tabelas.produtos = [enviado("a", false)];
    expect(await rodar()).toEqual({ ok: true, tentados: 1, ligados: 1, restam: 0 });
    expect(vinculos.salvar).toHaveBeenCalledTimes(1);
    expect(vinculos.salvar.mock.calls[0][0]).toMatchObject({
      canal: "tiktok_shop",
      semEstoque: true,
      itens: [{ skuExternoId: "sku-tt", destino: "produto:a", quantidade: 3 }],
    });
  });

  it("quem controla estoque e já tem a linha é ligado nela", async () => {
    tabelas.produtos = [enviado("a", true)];
    tabelas.produto_skus = [{ id: "linha", produto_id: "a" }];
    await rodar();
    expect(vinculos.salvar.mock.calls[0][0]).toMatchObject({
      semEstoque: false,
      itens: [{ destino: "sku:linha" }],
    });
  });

  it("anúncio com várias variações ou produto com várias linhas fica de fora", async () => {
    tabelas.produtos = [enviado("a", false), enviado("b", false)];
    tabelas.produto_skus = [
      { id: "1", produto_id: "b" },
      { id: "2", produto_id: "b" },
    ];
    vinculos.detalhe.mockResolvedValue(anuncio(["x", "y"]));
    expect(await rodar()).toEqual({ ok: true, tentados: 2, ligados: 0, restam: 0 });
    expect(vinculos.salvar).not.toHaveBeenCalled();
  });

  it("liga no máximo 4 por chamada, para não passar do teto do Worker", async () => {
    tabelas.produtos = ["a", "b", "c", "d", "e", "f"].map((id) => enviado(id, false));
    expect(await rodar()).toEqual({ ok: true, tentados: 4, ligados: 4, restam: 2 });
    expect(await rodar(4)).toEqual({ ok: true, tentados: 2, ligados: 2, restam: 0 });
  });
});
