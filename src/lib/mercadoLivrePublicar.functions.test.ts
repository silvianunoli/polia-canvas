import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => {
    let validar: (i: unknown) => unknown = (i) => i;
    const b = {
      inputValidator(v: (i: unknown) => unknown) {
        validar = v;
        return b;
      },
      middleware: () => b,
      handler: (fn: (c: unknown) => unknown) => async (o?: { data?: unknown; context?: unknown }) =>
        fn({ data: validar(o?.data), context: o?.context }),
    };
    return b;
  },
}));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));

const AIMER = "6ac87988-fdf7-4c2f-92b0-03a707f23218";
const P = "22222222-2222-2222-2222-222222222222";
const SKU = "11111111-1111-1111-1111-111111111111";
const SKU2 = "33333333-3333-3333-3333-333333333333";

const banco = vi.hoisted(() => ({
  tabelas: {} as Record<string, unknown>,
  filtros: [] as string[],
  rpc: vi.fn(),
}));
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: {
    rpc: banco.rpc,
    storage: {
      from: () => ({ getPublicUrl: (c: string) => ({ data: { publicUrl: `https://s/${c}` } }) }),
    },
    from: (tabela: string) => {
      const r = { data: banco.tabelas[tabela] ?? null, error: null };
      const um = { data: Array.isArray(r.data) ? (r.data[0] ?? null) : r.data, error: null };
      const q: Record<string, unknown> = {
        eq: (coluna: string, valor: unknown) => {
          banco.filtros.push(`${tabela}.${coluna}=${String(valor)}`);
          return q;
        },
        maybeSingle: async () => um,
        then: (ok: (v: unknown) => unknown) => Promise.resolve(r).then(ok),
      };
      for (const m of ["select", "in", "order", "limit"]) q[m] = () => q;
      return q;
    },
  },
}));

const api = vi.hoisted(() => ({
  anuncioCompleto: vi.fn(),
  anunciosComCodigo: vi.fn(),
  atributosDaCategoria: vi.fn(),
  contaUsaFamilia: vi.fn(),
  criarAnuncio: vi.fn(),
  detalhesAnuncios: vi.fn(),
  gravarDescricao: vi.fn(),
  pausarAnuncio: vi.fn(),
  sugerirCategorias: vi.fn(),
  tarifaEstimada: vi.fn(),
  validarAnuncio: vi.fn(),
}));
vi.mock("./mercadoLivreApi", () => api);
const acesso = vi.hoisted(() => ({ obterAcessoMercadoLivre: vi.fn() }));
vi.mock("./mercadoLivreAcesso.server", () => acesso);
const vinculos = vi.hoisted(() => ({ temPro: vi.fn(), salvarVinculos: vi.fn() }));
vi.mock("./canalVinculos.server", () => vinculos);

const memoria = vi.hoisted(() => ({
  categoriaGuardada: vi.fn(),
  dadosParaPreencher: vi.fn(),
  guardarRespostas: vi.fn(),
}));
vi.mock("./fichaAnuncio.server", () => memoria);

import { fichaVazia } from "./fichaAnuncio";
import {
  criarAnuncioMl,
  fichaDaCategoriaMl,
  prepararAnuncioMl,
} from "./mercadoLivrePublicar.functions";

type Fn = (o: { data?: unknown; context?: unknown }) => Promise<Record<string, unknown>>;
const criar = criarAnuncioMl as unknown as Fn;
const preparar = prepararAnuncioMl as unknown as Fn;
const atualizar = vi.fn();
const contexto = (userId = AIMER) => ({
  userId,
  supabase: {
    from: () => ({
      update: (v: unknown) => {
        atualizar(v);
        return { eq: () => ({ eq: async () => ({ error: null }) }) };
      },
    }),
  },
});
const envio = {
  produtoId: P,
  titulo: "Caneca",
  descricao: "Feita à mão",
  categoriaId: "MLB1",
  tipo: "gold_special",
  preco: 50,
  quantidade: 3,
  prazoDias: 0,
  pacote: { pesoKg: 0.2, alturaCm: 10, larguraCm: 10, comprimentoCm: 10 },
  respostas: [],
  ligar: true,
};
const enviar = (troca = {}, userId?: string) =>
  criar({ data: { ...envio, ...troca }, context: contexto(userId) });

beforeEach(() => {
  for (const f of [...Object.values(api), ...Object.values(acesso), ...Object.values(vinculos)])
    f.mockReset();
  atualizar.mockReset();
  memoria.categoriaGuardada.mockReset().mockResolvedValue(null);
  memoria.guardarRespostas.mockReset().mockResolvedValue(undefined);
  memoria.dadosParaPreencher.mockReset().mockResolvedValue({
    ficha: { ...fichaVazia(), modelo: "A5" },
    detalhes: [],
    marcaPadrao: "Aimer",
    doProduto: [],
    daCategoria: [],
  });
  banco.filtros = [];
  banco.tabelas = {
    produtos: { nome: "Caneca", descricao: "", foto_url: null, preco_venda: 50 },
    produto_skus: [{ id: SKU, sku: "CAN", preco_venda: 50 }],
    produto_fotos: [{ path: `${AIMER}/1.jpg` }],
  };
  banco.rpc.mockReset().mockResolvedValue({ data: "dono", error: null });
  vinculos.temPro.mockResolvedValue(true);
  vinculos.salvarVinculos.mockResolvedValue({ ok: true, ligados: 1 });
  acesso.obterAcessoMercadoLivre.mockResolvedValue({
    acesso: { conexaoId: "c", accessToken: "at", vendedoraId: "1" },
    error: null,
  });
  api.anunciosComCodigo.mockResolvedValue({ ids: [], error: null });
  api.detalhesAnuncios.mockResolvedValue({ anuncios: [], error: null });
  api.atributosDaCategoria.mockResolvedValue({ atributos: [], error: null });
  api.contaUsaFamilia.mockResolvedValue(true);
  api.validarAnuncio.mockResolvedValue({ ok: true, error: null });
  api.criarAnuncio.mockResolvedValue({ id: "MLB9", link: "l", status: 201, error: null });
  api.pausarAnuncio.mockResolvedValue({ pausado: true, error: null });
  api.gravarDescricao.mockResolvedValue({ error: null });
  api.sugerirCategorias.mockResolvedValue({ categorias: [], error: null });
});

describe("criarAnuncioMl", () => {
  it("confere, cria, pausa, descreve e liga, nessa ordem", async () => {
    expect(await enviar()).toEqual({
      ok: true,
      itemId: "MLB9",
      link: "l",
      pausado: true,
      avisos: [],
    });
    const ordem = [
      api.validarAnuncio,
      api.criarAnuncio,
      api.pausarAnuncio,
      api.gravarDescricao,
      vinculos.salvarVinculos,
    ].map((f) => f.mock.invocationCallOrder[0]);
    expect(ordem).toEqual([...ordem].sort((a, b) => a - b));
    expect(vinculos.salvarVinculos.mock.calls[0][0].itens).toEqual([
      { produtoExternoId: "MLB9", skuExternoId: "MLB9", destino: `sku:${SKU}`, quantidade: 3 },
    ]);
    expect(banco.filtros).toContain(`produtos.user_id=${AIMER}`);
    expect(banco.rpc).toHaveBeenLastCalledWith("soltar_trava_com_dono", expect.anything());
  });

  it("produto sem linha de estoque leva o SKU do cadastro, e o EAN só se for oficial", async () => {
    banco.tabelas.produto_skus = [];
    const produto = banco.tabelas.produtos as Record<string, unknown>;
    Object.assign(produto, { sku: "CAD-1", ean: "7891000315507" });
    api.atributosDaCategoria.mockResolvedValue({ atributos: [{ id: "GTIN" }], error: null });
    const atributos = async () => {
      expect((await enviar()).ok).toBe(true);
      return api.criarAnuncio.mock.lastCall![0].corpo.attributes;
    };
    expect(await atributos()).toEqual(
      expect.arrayContaining([
        { id: "SELLER_SKU", value_name: "CAD-1" },
        { id: "GTIN", value_name: "7891000315507" },
      ]),
    );
    produto.ean = "2000000000008";
    expect((await atributos()).map((a: { id: string }) => a.id)).not.toContain("GTIN");
  });

  it("guarda as respostas para o próximo; se não der, o anúncio segue", async () => {
    memoria.guardarRespostas.mockRejectedValue(new Error("fora"));
    expect((await enviar({ categoriaNome: "Canecas" })).ok).toBe(true);
    expect(memoria.guardarRespostas.mock.calls[0][0]).toMatchObject({
      userId: AIMER,
      canal: "mercado_livre",
      categoria: { id: "MLB1", nome: "Canecas" },
    });
  });

  it("qualquer conta do Pro anuncia", async () => {
    expect((await enviar({}, "outra")).ok).toBe(true);
  });

  it("fechado pela chave, ou sem Pro, não chega ao Mercado Livre", async () => {
    vi.stubEnv("MERCADO_LIVRE_ANUNCIAR_ABERTO", "0");
    expect((await enviar()).error).toMatch(/fora do ar/);
    vi.unstubAllEnvs();
    vinculos.temPro.mockResolvedValue(false);
    expect((await enviar()).error).toMatch(/Pro/);
    expect(acesso.obterAcessoMercadoLivre).not.toHaveBeenCalled();
  });

  it("envio em andamento não cria outro", async () => {
    banco.rpc.mockResolvedValue({ data: null, error: null });
    expect((await enviar()).error).toMatch(/já está sendo enviado/);
    expect(api.criarAnuncio).not.toHaveBeenCalled();
  });

  it("anúncio com o mesmo código barra; encerrado não conta", async () => {
    api.anunciosComCodigo.mockResolvedValue({ ids: ["MLB5"], error: null });
    api.detalhesAnuncios.mockResolvedValue({
      anuncios: [{ id: "MLB5", status: "paused" }],
      error: null,
    });
    expect((await enviar()).error).toMatch(/MLB5/);
    expect(api.criarAnuncio).not.toHaveBeenCalled();
    api.detalhesAnuncios.mockResolvedValue({
      anuncios: [{ id: "MLB5", status: "closed" }],
      error: null,
    });
    expect((await enviar()).ok).toBe(true);
  });

  it("recusado na conferência: nada é criado e o motivo aparece", async () => {
    api.validarAnuncio.mockResolvedValue({
      ok: false,
      error: "Validation error",
      causas: [{ type: "error", message: "Falta a marca" }],
    });
    expect((await enviar()).error).toMatch(/Falta a marca/);
    expect(api.validarAnuncio).toHaveBeenCalledTimes(1);
    expect(api.criarAnuncio).not.toHaveBeenCalled();
  });

  it("conferência só com avisos não barra: quem decide é a criação", async () => {
    api.validarAnuncio.mockResolvedValue({
      ok: false,
      error: "Validation error",
      causas: [{ type: "warning", message: "Foto pequena" }],
    });
    expect((await enviar()).ok).toBe(true);
    expect(api.criarAnuncio).toHaveBeenCalledTimes(1);
    expect(api.pausarAnuncio).toHaveBeenCalled();
  });

  it("produto que não controla estoque liga sem passar a controlar", async () => {
    await enviar();
    expect(vinculos.salvarVinculos.mock.calls[0][0].semEstoque).toBe(true);
    (banco.tabelas.produtos as Record<string, unknown>).controla_estoque = true;
    await enviar();
    expect(vinculos.salvarVinculos.mock.calls[1][0].semEstoque).toBe(false);
  });

  it("recusa pelo modelo do nome tenta uma vez no outro", async () => {
    api.validarAnuncio
      .mockResolvedValueOnce({ ok: false, error: "family_name is invalid", causas: [] })
      .mockResolvedValueOnce({ ok: true, error: null });
    expect((await enviar()).ok).toBe(true);
    expect(api.criarAnuncio.mock.calls[0][0].corpo).toHaveProperty("title", "Caneca");
  });

  it("pausa não confirmada tenta de novo e avisa", async () => {
    api.pausarAnuncio.mockResolvedValue({ pausado: false, error: "fora" });
    expect(await enviar()).toMatchObject({ ok: true, pausado: false });
    expect(api.pausarAnuncio).toHaveBeenCalledTimes(2);
  });

  it("sem resposta ao criar: acha o anúncio pelo código e pausa", async () => {
    vi.useFakeTimers();
    try {
      api.criarAnuncio.mockResolvedValue({ id: null, link: null, status: 0, error: "timeout" });
      api.anunciosComCodigo
        .mockResolvedValueOnce({ ids: [], error: null })
        .mockResolvedValueOnce({ ids: ["MLB7"], error: null });
      api.detalhesAnuncios.mockResolvedValue({
        anuncios: [{ id: "MLB7", status: "active" }],
        error: null,
      });
      const r = enviar();
      await vi.advanceTimersByTimeAsync(3000);
      expect(await r).toMatchObject({ ok: true, itemId: "MLB7" });
      expect(api.pausarAnuncio.mock.calls[0][0].itemId).toBe("MLB7");
    } finally {
      vi.useRealTimers();
    }
  });

  it("ligação que falha vira aviso, não erro; sem ligar não mexe no estoque", async () => {
    vinculos.salvarVinculos.mockRejectedValue(new Error("fora"));
    const r = await enviar();
    expect(r.ok).toBe(true);
    expect((r.avisos as string[])[0]).toMatch(/não ficou ligado/);
    vinculos.salvarVinculos.mockClear();
    await enviar({ ligar: false });
    expect(vinculos.salvarVinculos).not.toHaveBeenCalled();
  });
});

describe("prepararAnuncioMl", () => {
  it("a ficha já vem com o cadastro, e a categoria do último envio vem primeiro", async () => {
    api.atributosDaCategoria.mockResolvedValue({
      atributos: [
        { id: "BRAND", name: "Marca", tags: { required: true }, value_type: "string" },
        { id: "MODEL", name: "Modelo", tags: {}, value_type: "string" },
      ],
      error: null,
    });
    const ficha = await (fichaDaCategoriaMl as unknown as Fn)({
      data: { categoriaId: "MLB1", produtoId: P },
      context: contexto(),
    });
    expect(ficha.sugeridas).toEqual([
      { id: "BRAND", texto: "Aimer" },
      { id: "MODEL", texto: "A5" },
    ]);
    memoria.categoriaGuardada.mockResolvedValue({ id: "MLB2", nome: "B" });
    api.sugerirCategorias.mockResolvedValue({
      categorias: [
        { id: "MLB1", nome: "A" },
        { id: "MLB2", nome: "B" },
      ],
      error: null,
    });
    const r = await preparar({ data: { produtoId: P }, context: contexto() });
    expect((r.anuncio as { categorias: { id: string }[] }).categorias.map((c) => c.id)).toEqual([
      "MLB2",
      "MLB1",
    ]);
  });

  it("devolve as variações com o preço de cada uma e o do produto na que não tem", async () => {
    banco.tabelas.produto_skus = [
      { id: SKU, variacao: "Azul", preco_venda: 12 },
      { id: SKU2, variacao: "Rosa", preco_venda: null },
    ];
    const r = await preparar({ data: { produtoId: P }, context: contexto() });
    const a = r.anuncio as { eixos: string[]; variacoes: { preco: number }[]; umPrecoSo: boolean };
    expect(a.eixos).toEqual(["Versão"]);
    expect(a.variacoes.map((v) => v.preco)).toEqual([12, 50]);
    expect(a.umPrecoSo).toBe(false);
  });

  it("aplica o acréscimo do canal no preço", async () => {
    banco.tabelas.custos_marca = { acrescimo_canais: { mercado_livre: 40 } };
    const r = await preparar({ data: { produtoId: P }, context: contexto() });
    expect((r.anuncio as { preco: number }).preco).toBe(70);
  });
});

describe("criarAnuncioMl com variações", () => {
  const variacoes = (a = 12, b = 20) => [
    { skuId: SKU, preco: a, quantidade: 2 },
    { skuId: SKU2, preco: b, quantidade: 4 },
  ];
  beforeEach(() => {
    banco.tabelas.produto_skus = [
      { id: SKU, variacao: "Azul", sku: "CH-AZ" },
      { id: SKU2, variacao: "Rosa", sku: "CH-RO" },
    ];
    vinculos.salvarVinculos.mockResolvedValue({ ok: true, ligados: 2 });
    api.criarAnuncio
      .mockResolvedValueOnce({ id: "MLB1", link: "l1", status: 201, error: null })
      .mockResolvedValueOnce({ id: "MLB2", link: "l2", status: 201, error: null });
  });

  it("família: confere todos antes, cria um por variação e liga cada um no seu", async () => {
    const r = await enviar({ variacoes: variacoes() });
    expect(r).toMatchObject({ ok: true, quantos: 2, itemId: "MLB1, MLB2", avisos: [] });
    expect(api.validarAnuncio.mock.invocationCallOrder[1]).toBeLessThan(
      api.criarAnuncio.mock.invocationCallOrder[0],
    );
    const corpos = api.criarAnuncio.mock.calls.map((c) => c[0].corpo);
    expect(corpos.map((c) => c.price)).toEqual([12, 20]);
    expect(corpos[1].attributes).toContainEqual({ name: "Versão", value_name: "Rosa" });
    expect(
      vinculos.salvarVinculos.mock.calls[0][0].itens.map((i: { destino: string }) => i.destino),
    ).toEqual([`sku:${SKU}`, `sku:${SKU2}`]);
  });

  it("modelo antigo com preços diferentes não cria nada", async () => {
    api.contaUsaFamilia.mockResolvedValue(false);
    const r = await enviar({ variacoes: variacoes() });
    expect(r.error).toMatch(/um preço só/);
    expect(api.criarAnuncio).not.toHaveBeenCalled();
  });

  it("modelo antigo: um anúncio com a lista, ligado variação a variação", async () => {
    api.contaUsaFamilia.mockResolvedValue(false);
    api.anuncioCompleto.mockResolvedValue({
      anuncio: {
        id: "MLB1",
        variations: [
          { id: 7, attributes: [{ id: "SELLER_SKU", value_name: "CH-AZ" }] },
          { id: 8, attributes: [{ id: "SELLER_SKU", value_name: "CH-RO" }] },
        ],
      },
      error: null,
    });
    const r = await enviar({ variacoes: variacoes(15, 15) });
    expect(r).toMatchObject({ ok: true, quantos: 1, avisos: [] });
    const corpo = api.criarAnuncio.mock.calls[0][0].corpo;
    expect(corpo.variations.map((v: { price: number }) => v.price)).toEqual([15, 15]);
    expect(corpo).not.toHaveProperty("available_quantity");
    expect(
      vinculos.salvarVinculos.mock.calls[0][0].itens.map(
        (i: { skuExternoId: string }) => i.skuExternoId,
      ),
    ).toEqual(["MLB1:7", "MLB1:8"]);
  });

  it("o segundo recusado não apaga o primeiro e avisa", async () => {
    api.criarAnuncio
      .mockReset()
      .mockResolvedValueOnce({ id: "MLB1", link: "l1", status: 201, error: null })
      .mockResolvedValueOnce({ id: null, status: 400, error: "preço", causas: [] });
    vinculos.salvarVinculos.mockResolvedValue({ ok: true, ligados: 1 });
    const r = await enviar({ variacoes: variacoes() });
    expect(r).toMatchObject({ ok: true, quantos: 1 });
    expect((r.avisos as string[])[0]).toMatch(/Rosa não entrou/);
  });

  it("lista da tela diferente do cadastro não envia", async () => {
    const r = await enviar({ variacoes: variacoes().slice(0, 1) });
    expect(r.error).toMatch(/mudaram/);
    expect(api.criarAnuncio).not.toHaveBeenCalled();
  });
});
