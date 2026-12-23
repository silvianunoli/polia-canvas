import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => {
    let validator: (i: unknown) => unknown = (i) => i;
    const builder = {
      inputValidator(v: (i: unknown) => unknown) {
        validator = v;
        return builder;
      },
      middleware() {
        return builder;
      },
      handler(fn: (ctx: { data: unknown; context: unknown }) => unknown) {
        return async (opts?: { data?: unknown; context?: unknown }) =>
          fn({ data: validator(opts?.data), context: opts?.context });
      },
    };
    return builder;
  },
}));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: {} }));

const api = vi.hoisted(() => ({
  buscarIdsAnuncios: vi.fn(),
  detalhesAnuncios: vi.fn(),
  variacoesAnuncio: vi.fn(),
}));
vi.mock("./shopeeApi", () => api);
const acesso = vi.hoisted(() => ({ obterAcessoShopee: vi.fn() }));
vi.mock("./shopeeAcesso.server", () => acesso);
const vinculos = vi.hoisted(() => ({
  temPro: vi.fn(),
  montarPrevia: vi.fn(),
  salvarVinculos: vi.fn(),
}));
vi.mock("./canalVinculos.server", async (original) => ({
  ...(await original<typeof import("./canalVinculos.server")>()),
  ...vinculos,
}));

import { listarAnunciosShopee, salvarVinculosShopee } from "./shopeeAnuncios.functions";

type Chamavel = (opts?: { data?: unknown; context?: unknown }) => Promise<unknown>;
const listar = listarAnunciosShopee as unknown as Chamavel;
const salvar = salvarVinculosShopee as unknown as Chamavel;
const context = { userId: "u-1", supabase: { sessao: true } };
const ACESSO = { conexaoId: "c-1", accessToken: "at", shopId: "99" };

beforeEach(() => {
  for (const fn of [...Object.values(api), ...Object.values(acesso), ...Object.values(vinculos)])
    fn.mockReset();
  vinculos.temPro.mockResolvedValue(true);
  acesso.obterAcessoShopee.mockResolvedValue({ acesso: ACESSO, error: null });
  vinculos.montarPrevia.mockResolvedValue({ linhas: [], skus: [], produtosSemEstoque: [] });
});

const pagina = (ids: string[], proximo: number | null = null) => ({ ids, proximo, error: null });

describe("listarAnunciosShopee", () => {
  it("fora do Pro ou sem acesso, não chama a Shopee", async () => {
    vinculos.temPro.mockResolvedValueOnce(false);
    expect(await listar({ context })).toMatchObject({ ok: false });
    acesso.obterAcessoShopee.mockResolvedValue({ acesso: null, error: "venceu" });
    expect(await listar({ context })).toEqual({ ok: false, error: "venceu" });
    expect(api.buscarIdsAnuncios).not.toHaveBeenCalled();
  });

  it("junta ativos e pausados e só busca variação de quem tem", async () => {
    api.buscarIdsAnuncios
      .mockResolvedValueOnce(pagina(["1"], 100))
      .mockResolvedValueOnce(pagina(["2"]))
      .mockResolvedValueOnce(pagina(["3"]));
    api.detalhesAnuncios.mockResolvedValue({
      itens: [{ item_id: 1 }, { item_id: 2, has_model: true }, { item_id: 3 }],
      error: null,
    });
    api.variacoesAnuncio.mockResolvedValue({
      variacoes: { model: [{ model_id: 7 }, { model_id: 8 }] },
      error: null,
    });
    expect(await listar({ context })).toMatchObject({ ok: true, incompleto: false });
    expect(api.buscarIdsAnuncios.mock.calls.map((c) => [c[0].status, c[0].offset])).toEqual([
      ["NORMAL", 0],
      ["NORMAL", 100],
      ["UNLIST", 0],
    ]);
    expect(api.variacoesAnuncio).toHaveBeenCalledTimes(1);
    const [, canal, linhas] = vinculos.montarPrevia.mock.calls[0];
    expect(canal).toBe("shopee");
    expect((linhas as { skuExternoId: string }[]).map((l) => l.skuExternoId)).toEqual([
      "1",
      "2:7",
      "2:8",
      "3",
    ]);
  });

  it("variação que não veio para tudo, em vez de ligar o estoque errado", async () => {
    api.buscarIdsAnuncios.mockResolvedValue(pagina(["2"]));
    api.detalhesAnuncios.mockResolvedValue({
      itens: [{ item_id: 2, has_model: true }],
      error: null,
    });
    api.variacoesAnuncio.mockResolvedValue({ variacoes: null, error: "HTTP 500" });
    expect(await listar({ context })).toMatchObject({ ok: false });
    expect(vinculos.montarPrevia).not.toHaveBeenCalled();
  });

  it("mais de 500: para nos 500 e avisa", async () => {
    api.buscarIdsAnuncios.mockImplementation(async ({ offset }: { offset: number }) =>
      pagina(
        Array.from({ length: 100 }, (_, i) => String(offset + i)),
        offset + 100,
      ),
    );
    api.detalhesAnuncios.mockResolvedValue({ itens: [], error: null });
    expect(await listar({ context })).toMatchObject({ ok: true, incompleto: true });
    expect(api.buscarIdsAnuncios).toHaveBeenCalledTimes(5);
    expect(api.detalhesAnuncios).toHaveBeenCalledTimes(10);
  });
});

describe("salvarVinculosShopee", () => {
  it("grava pelo módulo comum, no feminino", async () => {
    vinculos.salvarVinculos.mockResolvedValue({ ok: true });
    const item = { produtoExternoId: "2", skuExternoId: "2:7", destino: "nenhum" };
    await salvar({ data: { itens: [item] }, context });
    expect(vinculos.salvarVinculos).toHaveBeenCalledWith({
      userId: "u-1",
      supabase: context.supabase,
      canal: "shopee",
      nomeCanal: "Shopee",
      artigo: "a",
      itens: [item],
    });
  });
});
