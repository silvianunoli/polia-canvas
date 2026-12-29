import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => {
    let validator: (i: unknown) => unknown = (i) => i;
    const builder = {
      inputValidator(v: (i: unknown) => unknown) {
        validator = v;
        return builder;
      },
      middleware: () => builder,
      handler:
        (fn: (ctx: { data: unknown; context: unknown }) => unknown) =>
        async (opts?: { data?: unknown; context?: unknown }) =>
          fn({ data: validator(opts?.data), context: opts?.context }),
    };
    return builder;
  },
}));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));

const banco = vi.hoisted(() => ({
  vinculos: { data: [] as unknown[], error: null as unknown },
  filtros: [] as unknown[][],
  apagou: 0,
  rpc: vi.fn(),
}));
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: {
    rpc: banco.rpc,
    from: () => {
      const q: Record<string, unknown> = {
        then: (ok: (v: unknown) => unknown) => Promise.resolve(banco.vinculos).then(ok),
      };
      for (const m of ["select", "eq", "in"])
        q[m] = (...a: unknown[]) => {
          banco.filtros.push([m, ...a]);
          return q;
        };
      q.delete = () => {
        banco.apagou++;
        return q;
      };
      return q;
    },
  },
}));
const api = vi.hoisted(() => ({
  centralDoVendedor: () => "https://central",
  detalhesAnuncios: vi.fn(),
  enviarFoto: vi.fn(),
  escreverShopee: vi.fn(),
  lerShopee: vi.fn(),
  shopeeAbertaPara: vi.fn(),
  variacoesAnuncio: vi.fn(),
}));
vi.mock("./shopeeApi", () => api);
const acesso = vi.hoisted(() => ({ obterAcessoShopee: vi.fn() }));
vi.mock("./shopeeAcesso.server", () => acesso);
const comum = vi.hoisted(() => ({ temPro: vi.fn(), salvarVinculos: vi.fn() }));
vi.mock("./canalVinculos.server", () => comum);
const produto = vi.hoisted(() => ({
  CANAL: "shopee",
  baixarDoCadastro: vi.fn(),
  carregarProdutoShopee: vi.fn(),
  fiscalDaMarca: vi.fn(),
  produtosParaShopee: vi.fn(),
  urlDaFoto: (c: string) => `https://s/${c}`,
}));
vi.mock("./shopeeProduto.server", () => produto);
const memoria = vi.hoisted(() => ({
  categoriaGuardada: vi.fn(),
  dadosParaPreencher: vi.fn(),
  guardarRespostas: vi.fn(),
}));
vi.mock("./fichaAnuncio.server", () => memoria);

import {
  atualizarAnuncioShopee,
  criarAnuncioShopee,
  desligarAnuncioShopee,
  prepararAtualizacaoShopee,
} from "./shopeePublicar.functions";

type Chamavel = (opts: { data: unknown; context: unknown }) => Promise<unknown>;
const P = "22222222-2222-2222-2222-222222222222";
const A = "11111111-1111-1111-1111-111111111111";
const B = "33333333-3333-3333-3333-333333333333";
const update = vi.fn();
const context = {
  userId: "u-1",
  supabase: {
    from: () => ({
      update: (v: unknown) => {
        update(v);
        return { eq: () => ({ eq: async () => ({ error: null }) }) };
      },
    }),
  },
};
const itemBase = { codigo: null, variacao: null, opcoes: [], preco: 20, quantidade: 2 };
const cadastro = {
  nome: "Caderno",
  descricao: "",
  pacote: {},
  fotos: ["u-1/a.jpg"],
  eixos: [] as string[],
  itens: [{ ...itemBase, skuId: A as string | null, temMovimento: false }],
  prazoDias: 0,
  fiscal: {},
};
const comVariacoes = {
  ...cadastro,
  eixos: ["Cor"],
  itens: [
    { ...itemBase, skuId: A, variacao: "Azul", opcoes: ["Azul"], temMovimento: false },
    { ...itemBase, skuId: B, variacao: "Rosa", opcoes: ["Rosa"], temMovimento: false },
  ],
};
const envio = {
  produtoId: P,
  titulo: "Caderno costurado",
  descricao: "Feito à mão",
  categoriaId: "100",
  pacote: { pesoKg: 0.2, alturaCm: 10, larguraCm: 5, comprimentoCm: 15 },
  prazoDias: 0,
  itens: [{ skuId: A as string | null, preco: 25, quantidade: 4 }],
  respostas: [],
};
const fiscal = {
  ncm: "48201000",
  cest: "",
  cfopInterno: "5102",
  cfopExterno: "6102",
  csosn: "102",
  origem: "0",
  unidade: "UN",
};
const duas = {
  ...envio,
  itens: [envio.itens[0], { skuId: B, preco: 26, quantidade: 1 }],
};
const criar = (data: unknown = envio) =>
  (criarAnuncioShopee as unknown as Chamavel)({ data, context }) as Promise<{
    ok: boolean;
    error?: string;
    ligado?: boolean;
  }>;
const ok = (data: unknown) => ({ data, error: null, semResposta: false });
const escritas: Record<string, unknown> = {};
const caminhos = () => api.escreverShopee.mock.calls.map((c) => String(c[1]).split("/").pop());

beforeEach(() => {
  for (const g of [api, acesso, comum, produto])
    for (const f of Object.values(g)) if (vi.isMockFunction(f)) f.mockReset();
  update.mockReset();
  memoria.guardarRespostas.mockReset().mockResolvedValue(undefined);
  Object.assign(banco, { vinculos: { data: [], error: null }, filtros: [], apagou: 0 });
  banco.rpc.mockReset().mockResolvedValue({ data: "dono", error: null });
  comum.temPro.mockResolvedValue(true);
  comum.salvarVinculos.mockImplementation(async (p: { itens: unknown[] }) => ({
    ok: true,
    ligados: p.itens.length,
  }));
  api.shopeeAbertaPara.mockReturnValue(true);
  acesso.obterAcessoShopee.mockResolvedValue({
    acesso: { accessToken: "at", shopId: "99" },
    error: null,
  });
  produto.carregarProdutoShopee.mockResolvedValue({ produto: cadastro, error: null });
  produto.fiscalDaMarca.mockResolvedValue({ fiscal: {}, fiscalSugerido: false });
  produto.baixarDoCadastro.mockResolvedValue(new Blob(["x"]));
  api.enviarFoto.mockResolvedValue({ imagemId: "img", error: null });
  api.lerShopee.mockImplementation(async (_l: unknown, path: string) =>
    ok(
      path.endsWith("get_channel_list")
        ? { logistics_channel_list: [{ logistics_channel_id: 5, enabled: true }] }
        : {},
    ),
  );
  for (const k of Object.keys(escritas)) delete escritas[k];
  escritas.add_item = ok({ item_id: 9 });
  escritas.delete_item = ok(null);
  api.escreverShopee.mockImplementation(
    async (_l: unknown, path: string) => escritas[path.split("/").pop()!] ?? ok({}),
  );
});

describe("criarAnuncioShopee", () => {
  it("fora do Pro, fora do teste ou sem conexão, não chega na Shopee", async () => {
    comum.temPro.mockResolvedValueOnce(false);
    expect(await criar()).toMatchObject({ ok: false });
    api.shopeeAbertaPara.mockReturnValueOnce(false);
    expect(await criar()).toMatchObject({ ok: false });
    acesso.obterAcessoShopee.mockResolvedValueOnce({ acesso: null, error: "venceu" });
    expect(await criar()).toEqual({ ok: false, error: "venceu" });
    expect(api.escreverShopee).not.toHaveBeenCalled();
  });

  it("cria pausado, guarda as medidas, liga e solta a trava", async () => {
    expect(await criar()).toMatchObject({ ok: true, ligado: true });
    expect(api.escreverShopee.mock.calls[0][2]).toMatchObject({
      item_status: "UNLIST",
      original_price: 25,
      image: { image_id_list: ["img"] },
    });
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({ peso_kg: 0.2, descricao: "Feito à mão" }),
    );
    expect(comum.salvarVinculos.mock.calls[0][0]).toMatchObject({
      userId: "u-1",
      itens: [{ produtoExternoId: "9", skuExternoId: "9", destino: `sku:${A}`, quantidade: 4 }],
    });
    expect(banco.rpc.mock.calls.map((c) => c[0])).toEqual([
      "pegar_trava_com_dono",
      "soltar_trava_com_dono",
    ]);
  });

  it("leva os dados fiscais e guarda no produto, sem apagar o resto do cadastro", async () => {
    produto.carregarProdutoShopee.mockResolvedValue({
      produto: { ...cadastro, fiscal: { natureza: ["venda"], ncm: "11111111" } },
      error: null,
    });
    expect(await criar({ ...envio, fiscal })).toMatchObject({ ok: true });
    expect(api.escreverShopee.mock.calls[0][2]).toMatchObject({
      tax_info: { ncm: "48201000", same_state_cfop: "5102", cest: "00" },
    });
    expect(update.mock.calls[0][0].fiscal).toMatchObject({ natureza: ["venda"], ncm: "48201000" });
  });

  it("dado fiscal pela metade não chega na Shopee; a recusa por falta dele explica", async () => {
    expect((await criar({ ...envio, fiscal: { ...fiscal, ncm: "" } })).error).toMatch(/NCM/);
    expect(api.escreverShopee).not.toHaveBeenCalled();
    escritas.add_item = { data: null, error: "tax info is required", semResposta: false };
    expect((await criar()).error).toMatch(/precisa dos dados fiscais/);
    expect(update).not.toHaveBeenCalled();
  });

  it("produto sem estoque ligado passa pelo produto", async () => {
    const semSku = { ...cadastro, itens: [{ ...cadastro.itens[0], skuId: null }] };
    produto.carregarProdutoShopee.mockResolvedValue({ produto: semSku, error: null });
    await criar({ ...envio, itens: [{ ...envio.itens[0], skuId: null }] });
    expect(comum.salvarVinculos.mock.calls[0][0].itens[0].destino).toBe(`produto:${P}`);
  });

  it("segundo clique, produto já ligado ou variação trocada não criam outro", async () => {
    banco.rpc.mockResolvedValueOnce({ data: null, error: null });
    expect((await criar()).error).toMatch(/já está sendo enviado/);
    expect((await criar({ ...envio, itens: [{ ...envio.itens[0], skuId: B }] })).error).toMatch(
      /variações do produto mudaram/,
    );
    banco.vinculos = { data: [{ sku_id: A }], error: null };
    expect((await criar()).error).toMatch(/já tem anúncio/);
    banco.vinculos = { data: [], error: { message: "fora" } };
    expect((await criar()).error).toMatch(/conferir as ligações/);
    expect(api.escreverShopee).not.toHaveBeenCalled();
  });

  it("sem resposta não é recusa: manda conferir antes de repetir", async () => {
    escritas.add_item = { data: null, error: "sem resposta", semResposta: true };
    expect((await criar()).error).toMatch(/Antes de enviar de novo/);
    escritas.add_item = { data: null, error: "Título repetido", semResposta: false };
    expect((await criar()).error).toMatch(/Título repetido/);
  });

  it("liga cada variação pela posição que a Shopee devolveu", async () => {
    produto.carregarProdutoShopee.mockResolvedValue({ produto: comVariacoes, error: null });
    escritas.init_tier_variation = ok({
      model: [
        { model_id: 72, tier_index: [1] },
        { model_id: 71, tier_index: [0] },
      ],
    });
    expect(await criar(duas)).toMatchObject({ ok: true, ligado: true });
    expect(
      comum.salvarVinculos.mock.calls[0][0].itens.map((i: Record<string, unknown>) => [
        i.destino,
        i.skuExternoId,
      ]),
    ).toEqual([
      [`sku:${A}`, "9:71"],
      [`sku:${B}`, "9:72"],
    ]);
  });

  it("variações recusadas: apaga o anúncio que acabou de criar", async () => {
    produto.carregarProdutoShopee.mockResolvedValue({ produto: comVariacoes, error: null });
    escritas.init_tier_variation = { data: null, error: "Opção inválida", semResposta: false };
    expect((await criar(duas)).error).toMatch(/Opção inválida/);
    expect(caminhos()).toEqual(["add_item", "init_tier_variation", "delete_item"]);
    expect(api.escreverShopee.mock.calls[2][2]).toEqual({ item_id: 9 });
    escritas.delete_item = { data: null, error: "x", semResposta: false };
    expect((await criar(duas)).error).toMatch(/anúncio 9 ficou pausado/);
  });

  it("variações sem resposta que entraram mesmo assim não são apagadas", async () => {
    produto.carregarProdutoShopee.mockResolvedValue({ produto: comVariacoes, error: null });
    escritas.init_tier_variation = { data: null, error: "sem resposta", semResposta: true };
    const antes = api.lerShopee.getMockImplementation()!;
    api.lerShopee.mockImplementation(async (l: unknown, path: string) =>
      path.endsWith("get_model_list")
        ? ok({
            model: [
              { model_id: 71, tier_index: [0] },
              { model_id: 72, tier_index: [1] },
            ],
          })
        : antes(l, path),
    );
    expect(await criar(duas)).toMatchObject({ ok: true, ligado: true });
    expect(caminhos()).not.toContain("delete_item");
  });
});

describe("atualizar e desligar", () => {
  const partes = { preco: true, texto: false, fotos: false, pacote: false };
  const atualizar = (data: Record<string, unknown> = {}) =>
    (atualizarAnuncioShopee as unknown as Chamavel)({
      data: {
        produtoId: P,
        titulo: "",
        descricao: "",
        partes,
        precos: [{ skuExternoId: "9", preco: 30 }],
        ...data,
      },
      context,
    });
  beforeEach(() => {
    banco.vinculos = {
      data: [{ produto_externo_id: "9", sku_externo_id: "9", sku_id: A }],
      error: null,
    };
    api.detalhesAnuncios.mockResolvedValue({
      itens: [{ item_id: 9, item_status: "UNLIST", item_name: "Na loja" }],
      error: null,
    });
  });

  it("só preço marcado: não mexe no resto", async () => {
    expect(await atualizar()).toEqual({ ok: true });
    expect(caminhos()).toEqual(["update_price"]);
    expect(api.escreverShopee.mock.calls[0][2]).toEqual({
      item_id: 9,
      price_list: [{ model_id: 0, original_price: 30 }],
    });
  });

  it("só dados fiscais marcados: vão no update_item e ficam no produto", async () => {
    const so = { preco: false, texto: false, fotos: false, pacote: false, fiscal: true };
    expect(await atualizar({ partes: so, precos: [], fiscal })).toEqual({ ok: true });
    expect(caminhos()).toEqual(["update_item"]);
    expect(api.escreverShopee.mock.calls[0][2]).toMatchObject({ tax_info: { csosn: "102" } });
    expect(update.mock.calls[0][0].fiscal).toMatchObject({ cfopExterno: "6102" });
  });

  it("anúncio que não é deste produto não recebe preço", async () => {
    expect(await atualizar({ precos: [{ skuExternoId: "8", preco: 30 }] })).toMatchObject({
      ok: false,
    });
    expect(api.escreverShopee).not.toHaveBeenCalled();
  });

  it("preço recusado dentro de resposta sem erro aparece", async () => {
    escritas.update_price = ok({ failure_list: [{ failed_reason: "Em promoção" }] });
    expect(await atualizar()).toMatchObject({ error: expect.stringMatching(/Em promoção/) });
  });

  it("preços distantes entre variações: a recusa explica o provável motivo", async () => {
    banco.vinculos = {
      data: [
        { produto_externo_id: "9", sku_externo_id: "9:1", sku_id: A },
        { produto_externo_id: "9", sku_externo_id: "9:2", sku_id: B },
      ],
      error: null,
    };
    produto.carregarProdutoShopee.mockResolvedValue({ produto: comVariacoes, error: null });
    api.detalhesAnuncios.mockResolvedValue({
      itens: [{ item_id: 9, item_status: "UNLIST", item_name: "Na loja", has_model: true }],
      error: null,
    });
    api.variacoesAnuncio.mockResolvedValue({
      variacoes: { model: [{ model_id: 1 }, { model_id: 2 }] },
      error: null,
    });
    escritas.update_price = ok({ failure_list: [{ failed_reason: "try later" }] });
    const precos = (segundo: number) => [
      { skuExternoId: "9:1", preco: 50 },
      { skuExternoId: "9:2", preco: segundo },
    ];
    expect(await atualizar({ precos: precos(1500) })).toMatchObject({
      error: expect.stringMatching(/muito distantes/),
    });
    expect(await atualizar({ precos: precos(60) })).toMatchObject({
      error: expect.not.stringMatching(/muito distantes/),
    });
  });

  it("anúncio apagado avisa que sumiu; falha da Shopee não", async () => {
    const preparar = () =>
      (prepararAtualizacaoShopee as unknown as Chamavel)({ data: { produtoId: P }, context });
    api.detalhesAnuncios.mockResolvedValue({
      itens: [{ item_id: 9, item_status: "SELLER_DELETE" }],
      error: null,
    });
    expect(await preparar()).toMatchObject({ ok: false, sumiu: true });
    api.detalhesAnuncios.mockResolvedValue({ itens: [], error: "HTTP 500" });
    expect(await preparar()).toMatchObject({ ok: false, sumiu: false });
  });

  it("desligar apaga só a ligação da dona, neste canal", async () => {
    expect(
      await (desligarAnuncioShopee as unknown as Chamavel)({ data: { produtoId: P }, context }),
    ).toEqual({ ok: true });
    expect(banco.apagou).toBe(1);
    const depois = banco.filtros.slice(-3);
    expect(depois).toEqual([
      ["eq", "user_id", "u-1"],
      ["eq", "canal", "shopee"],
      ["in", "sku_id", [A]],
    ]);
  });
});
