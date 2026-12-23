import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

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
const banco = vi.hoisted(() => ({
  tabelas: {} as Record<string, unknown>,
  atualizou: [] as unknown[],
}));
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: {
    from: (tabela: string) => {
      const r = { data: null, error: null, ...(banco.tabelas[tabela] as object) };
      const q: Record<string, unknown> = {
        maybeSingle: async () => r,
        then: (ok: (v: unknown) => unknown) => Promise.resolve(r).then(ok),
        update: (v: unknown) => {
          banco.atualizou.push([tabela, v]);
          return q;
        },
      };
      for (const m of ["select", "eq", "in"]) q[m] = () => q;
      return q;
    },
  },
}));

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

import {
  listarAnunciosShopee,
  salvarVinculosShopee,
  trazerDetalhesShopee,
} from "./shopeeAnuncios.functions";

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

describe("preço do produto novo", () => {
  const item = { produtoExternoId: "2", skuExternoId: "2", destino: "novo", preco: 140 };
  it("sai sem o acréscimo; sem conseguir ler o acréscimo, não grava", async () => {
    vinculos.salvarVinculos.mockResolvedValue({ ok: true });
    banco.tabelas = { custos_marca: { data: { acrescimo_canais: { shopee: 40 } } } };
    await salvar({ data: { itens: [item] }, context });
    expect(vinculos.salvarVinculos.mock.calls[0][0].itens[0].preco).toBe(100);
    banco.tabelas = { custos_marca: { error: { message: "fora" } } };
    expect(await salvar({ data: { itens: [item] }, context })).toMatchObject({ ok: false });
    expect(vinculos.salvarVinculos).toHaveBeenCalledTimes(1);
  });
});

describe("trazerDetalhesShopee", () => {
  const produtoId = "22222222-2222-2222-2222-222222222222";
  const upload = vi.fn();
  const update = vi.fn();
  const sessao = {
    userId: "u-1",
    supabase: {
      storage: {
        from: () => ({
          upload,
          remove: vi.fn(),
          getPublicUrl: (c: string) => ({ data: { publicUrl: `https://s/${c}` } }),
        }),
      },
      from: () => ({
        insert: async () => ({ error: null }),
        update: (v: unknown) => {
          update(v);
          return { eq: () => ({ eq: async () => ({ error: null }) }) };
        },
      }),
    },
  };
  const trazer = () =>
    (trazerDetalhesShopee as unknown as Chamavel)({ data: { produtoId }, context: sessao });
  const vazio = { descricao: null, foto_url: null, preco_venda: 20, peso_kg: null };

  beforeEach(() => {
    upload.mockReset().mockResolvedValue({ error: null });
    update.mockReset();
    banco.atualizou = [];
    banco.tabelas = {
      produtos: { data: vazio },
      produto_skus: {
        data: [
          { id: "a", preco_venda: null },
          { id: "b", preco_venda: null },
        ],
      },
      anuncio_vinculos: {
        data: [
          { produto_externo_id: "2", sku_externo_id: "2:7", sku_id: "a" },
          { produto_externo_id: "2", sku_externo_id: "2:8", sku_id: "b" },
        ],
      },
      produto_fotos: { count: 0 },
    };
    api.detalhesAnuncios.mockResolvedValue({
      itens: [
        {
          item_id: 2,
          has_model: true,
          description: "Do anúncio",
          weight: "0.2",
          image: { image_url_list: ["https://cf.shopee.com.br/file/1"] },
        },
      ],
      error: null,
    });
    api.variacoesAnuncio.mockResolvedValue({
      variacoes: {
        model: [
          { model_id: 7, price_info: [{ original_price: 20 }] },
          { model_id: 8, price_info: [{ original_price: 35 }] },
        ],
      },
      error: null,
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("img", { headers: { "content-type": "image/jpeg" } })),
    );
  });
  afterEach(() => vi.unstubAllGlobals());

  it("preenche o vazio, guarda a foto na pasta da dona e o preço que difere", async () => {
    expect(await trazer()).toEqual({ ok: true, error: null });
    const caminho = upload.mock.calls[0][0] as string;
    expect(caminho.startsWith(`u-1/${produtoId}-shopee-`)).toBe(true);
    expect(update).toHaveBeenCalledWith({
      descricao: "Do anúncio",
      peso_kg: 0.2,
      foto_url: `https://s/${caminho}`,
    });
    expect(banco.atualizou).toEqual([["produto_skus", { preco_venda: 35 }]]);
  });

  it("preço da variação entra sem o acréscimo do canal, e redirecionamento não é seguido", async () => {
    banco.tabelas.custos_marca = { data: { acrescimo_canais: { shopee: 40 } } };
    await trazer();
    expect(banco.atualizou).toEqual([
      ["produto_skus", { preco_venda: 14.29 }],
      ["produto_skus", { preco_venda: 25 }],
    ]);
    // O Worker só conhece "follow" e "manual".
    expect(vi.mocked(fetch).mock.calls[0][1]).toMatchObject({ redirect: "manual" });
  });

  it("não troca o que ela já escreveu", async () => {
    banco.tabelas.produtos = {
      data: { ...vazio, descricao: "Minha", foto_url: "x", peso_kg: 1 },
    };
    banco.tabelas.produto_skus = { data: [{ id: "b", preco_venda: 50 }] };
    await trazer();
    expect(update).not.toHaveBeenCalled();
    expect(upload).not.toHaveBeenCalled();
    expect(banco.atualizou).toEqual([]);
  });

  it("produto sem anúncio ligado não chama a Shopee", async () => {
    banco.tabelas.anuncio_vinculos = { data: [] };
    expect(await trazer()).toMatchObject({ ok: false });
    expect(api.detalhesAnuncios).not.toHaveBeenCalled();
  });

  it("resposta que não é imagem não sobe, e o restante entra", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("<html>", { headers: { "content-type": "text/html" } })),
    );
    expect(await trazer()).toMatchObject({ ok: false });
    expect(upload).not.toHaveBeenCalled();
    expect(update).toHaveBeenCalledWith({ descricao: "Do anúncio", peso_kg: 0.2 });
  });
});
