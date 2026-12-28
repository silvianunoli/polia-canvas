import { beforeEach, describe, expect, it, vi } from "vitest";

// O shopee-sync inteiro, com o banco e a Shopee de mentira: confere o que chega
// nas RPCs de venda e como a fila fica depois.

type Linha = Record<string, unknown>;
const estado = vi.hoisted(() => ({
  tabelas: {} as Record<string, Linha[]>,
  updates: [] as { tabela: string; valores: Linha; filtros: Linha }[],
  upserts: [] as Linha[],
  rpcs: [] as { nome: string; args: Linha }[],
  segredoOk: true,
  erroVinculos: null as { message: string } | null,
  erroEntrega: null as { message: string } | null,
  /** Pedidos ainda na fila quando o estoque vai subir. */
  abertos: [] as Linha[],
}));

vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({
    rpc: async (nome: string, args: Linha) => {
      estado.rpcs.push({ nome, args });
      if (nome === "conferir_segredo_shopee_sync") return { data: estado.segredoOk, error: null };
      if (nome === "entregar_venda_canal") return { data: true, error: estado.erroEntrega };
      if (nome === "pegar_trava_com_dono") return { data: "dono", error: null };
      if (nome === "canal_token_ler")
        return {
          data: [
            { access_token: "tok", refresh_token: "r", access_expira_em: "2999-01-01T00:00:00Z" },
          ],
          error: null,
        };
      return { data: null, error: null };
    },
    from: (tabela: string) => {
      const filtros: Linha = {};
      let valores: Linha | null = null;
      const linhas = () =>
        (estado.tabelas[tabela] ?? []).filter((l) =>
          Object.entries(filtros).every(([k, v]) => !(k in l) || l[k] === v),
        );
      const fim = () => {
        if (valores) {
          estado.updates.push({ tabela, valores, filtros });
          return { data: null, error: null };
        }
        if (tabela === "anuncio_vinculos" && estado.erroVinculos)
          return { data: null, error: estado.erroVinculos };
        return { data: linhas(), error: null };
      };
      const q: Record<string, unknown> = {};
      for (const m of ["select", "is", "lt", "order"]) q[m] = () => q;
      q.in = () => q;
      q.limit = (n: number) => {
        if (tabela !== "canal_eventos" || n !== 1) return q;
        return Promise.resolve({ data: estado.abertos, error: null });
      };
      q.eq = (k: string, v: unknown) => ((filtros[k] = v), q);
      q.update = (v: Linha) => ((valores = v), q);
      q.upsert = async (v: Linha[]) => (estado.upserts.push(...v), { error: null });
      q.maybeSingle = async () => ({ data: linhas()[0] ?? null, error: null });
      q.then = (ok: (v: unknown) => unknown) => Promise.resolve(fim()).then(ok);
      return q;
    },
  }),
}));

let atender: (req: Request) => Promise<Response>;
const api: Record<string, unknown> = {};
const ESTOQUE = "/api/v2/product/update_stock";
type Envio = { item_id: number; stock_list: { model_id: number; seller_stock: Linha[] }[] };
let envios: Envio[] = [];
/** Resposta da lista de pedidos por status (reserva); sem entrada, lista vazia. */
let porStatus: Record<string, unknown> = {};
let recusar: ((corpo: Envio) => unknown) | null = null;

const rodar = () =>
  atender(new Request("https://x/", { method: "POST", headers: { "x-shopee-sync-secret": "s" } }));
const vendas = () =>
  estado.rpcs.filter((r) => r.nome === "registrar_venda_canal").map((r) => r.args);
const fila = () => estado.updates.filter((u) => u.tabela === "canal_eventos");

beforeEach(async () => {
  vi.resetModules();
  Object.assign(estado, {
    updates: [],
    upserts: [],
    rpcs: [],
    segredoOk: true,
    erroVinculos: null,
    erroEntrega: null,
    abertos: [],
  });
  const agora = new Date().toISOString();
  estado.tabelas = {
    canal_conexoes: [
      {
        id: "c1",
        user_id: "u1",
        shop_id: "99",
        canal: "shopee",
        status: "conectada",
        created_at: "2025-01-01T00:00:00Z",
        ultimo_sync: agora,
        varredura_tentada_em: agora,
      },
    ],
    profiles: [{ id: "u1", plano: "projete" }],
    canal_eventos: [{ id: 1, shop_id: "99", id_externo: "P1", tentativas: 0 }],
    anuncio_vinculos: [{ sku_externo_id: "10", sku_id: "sku-a" }],
    taxas_recebimento: [],
    vendas: [],
  };
  api["/api/v2/order/get_order_list"] = { more: false, order_list: [{ order_sn: "P9" }] };
  api["/api/v2/order/get_order_detail"] = {
    order_list: [
      {
        order_sn: "P1",
        order_status: "READY_TO_SHIP",
        create_time: 1766491200,
        item_list: [
          {
            item_id: 10,
            model_id: 0,
            item_name: "Lisa",
            model_quantity_purchased: 2,
            model_discounted_price: 50,
          },
        ],
      },
    ],
  };
  api["/api/v2/payment/get_escrow_detail"] = { order_income: { escrow_amount: 78.5 } };
  envios = [];
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    const caminho = new URL(url).pathname;
    const status = new URL(url).searchParams.get("order_status");
    if (status)
      return new Response(
        JSON.stringify(porStatus[status] ?? { error: "", response: { order_list: [] } }),
      );
    if (caminho === ESTOQUE) {
      const corpo = JSON.parse(String(init?.body));
      envios.push(corpo);
      return new Response(JSON.stringify(recusar?.(corpo) ?? { error: "", response: {} }));
    }
    return new Response(JSON.stringify({ error: "", response: api[caminho] }));
  });
  recusar = null;
  porStatus = {};
  vi.stubGlobal("Deno", {
    env: { get: (n: string) => ({ SHOPEE_PARTNER_ID: "1", SHOPEE_PARTNER_KEY: "k" })[n] ?? "" },
    serve: (f: typeof atender) => (atender = f),
  });
  // Caminho em variável: a função é Deno, e o tsc do site não deve checar.
  const funcao = "../../supabase/functions/shopee-sync/index.ts";
  await import(/* @vite-ignore */ funcao);
});

describe("shopee-sync", () => {
  it("sem o segredo do cron, recusa", async () => {
    estado.segredoOk = false;
    expect((await rodar()).status).toBe(401);
  });

  it("pedido pago vira venda com a taxa do repasse e sai da fila", async () => {
    expect((await rodar()).status).toBe(200);
    expect(vendas()).toHaveLength(1);
    expect(vendas()[0]).toMatchObject({
      p_user_id: "u1",
      p_canal: "shopee",
      p_id_externo: "P1",
      p_taxa_canal: 21.5,
    });
    expect(vendas()[0].p_itens).toMatchObject([
      { sku_id: "sku-a", quantidade: 2, preco_unitario: 50 },
    ]);
    expect(fila()[0].valores).toMatchObject({ erro: null });
    expect(estado.rpcs.at(-1)?.nome).toBe("soltar_trava_com_dono");
  });

  it("já registrado não chama a venda de novo", async () => {
    estado.tabelas.vendas = [{ id: "v1", id_externo: "P1", taxa_origem: "real" }];
    await rodar();
    expect(vendas()).toHaveLength(0);
    expect(fila()[0].valores).toMatchObject({ erro: null });
  });

  it("sem repasse espera; depois entra com a regra dela e diz que é estimada", async () => {
    api["/api/v2/payment/get_escrow_detail"] = {};
    await rodar();
    expect(vendas()).toHaveLength(0);
    expect(fila()[0].valores).toMatchObject({ tentativas: 1, processado_em: null });

    estado.tabelas.canal_eventos[0].tentativas = 2;
    estado.tabelas.taxas_recebimento = [{ percentual: "20", fixo: "4" }];
    await rodar();
    expect(vendas()[0]).toMatchObject({ p_taxa_canal: 24 });
    expect(vendas()[0].p_observacao).toContain("estimada");
  });

  it("cancelado cancela; não pago só sai da fila", async () => {
    const pedido = (api["/api/v2/order/get_order_detail"] as { order_list: Linha[] }).order_list[0];
    pedido.order_status = "CANCELLED";
    await rodar();
    expect(estado.rpcs.some((r) => r.nome === "cancelar_venda_canal")).toBe(true);
    estado.rpcs = [];
    pedido.order_status = "UNPAID";
    await rodar();
    expect(estado.rpcs.some((r) => /venda_canal/.test(r.nome))).toBe(false);
  });

  it("falha ao ler as ligações não registra venda sem baixar estoque", async () => {
    estado.erroVinculos = { message: "fora" };
    await rodar();
    expect(vendas()).toHaveLength(0);
    expect(fila()[0].valores).toMatchObject({ tentativas: 1 });
  });

  it("pedido pago antes da conexão não vira venda", async () => {
    estado.tabelas.canal_conexoes[0].created_at = "2026-12-22T00:00:00Z";
    await rodar();
    expect(vendas()).toHaveLength(0);
    expect(fila()[0].valores).toMatchObject({ erro: null });
  });

  it("Shopee fora do ar não gasta tentativa", async () => {
    vi.stubGlobal("fetch", async () => new Response("", { status: 503 }));
    await rodar();
    expect(vendas()).toHaveLength(0);
    expect(fila()[0].valores).not.toHaveProperty("tentativas");
    expect(fila()[0].valores).not.toHaveProperty("processado_em");
  });

  it("só fecha o evento que leu: aviso novo no meio continua na fila", async () => {
    await rodar();
    expect(fila()[0].filtros).toHaveProperty("recebido_em");
  });

  it("sem Pro não busca nada", async () => {
    estado.tabelas.profiles[0].plano = "controle";
    await rodar();
    expect(vendas()).toHaveLength(0);
    expect(fila()[0].valores.erro).toContain("sem acesso");
  });

  it("varredura põe na fila e, em loja parada há muito tempo, anda só 14 dias", async () => {
    const c = estado.tabelas.canal_conexoes[0];
    const parada = Date.now() - 40 * 86_400_000;
    c.ultimo_sync = new Date(parada).toISOString();
    c.varredura_tentada_em = null;
    await rodar();
    expect(estado.upserts).toMatchObject([{ canal: "shopee", shop_id: "99", id_externo: "P9" }]);
    const novo = estado.updates.find((u) => "ultimo_sync" in u.valores)!.valores
      .ultimo_sync as string;
    expect(Date.parse(novo) - parada).toBeCloseTo(14 * 86_400_000 - 300_000, -4);
  });
});

describe("pedido entregue na Shopee", () => {
  const entregas = () =>
    estado.rpcs.filter((r) => r.nome === "entregar_venda_canal").map((r) => r.args);
  const pedido = () =>
    (api["/api/v2/order/get_order_detail"] as { order_list: Linha[] }).order_list[0];

  it.each(["TO_CONFIRM_RECEIVE", "COMPLETED"])("%s leva o cartão para Entregue", async (s) => {
    estado.tabelas.vendas = [{ id: "v1", id_externo: "P1", taxa_origem: "prevista" }];
    pedido().order_status = s;
    await rodar();
    expect(entregas()).toEqual([{ p_user_id: "u1", p_canal: "shopee", p_id_externo: "P1" }]);
    expect(fila()[0].valores).toMatchObject({ erro: null });
  });

  it("venda que já chega entregue é registrada antes de mudar de coluna", async () => {
    pedido().order_status = "TO_CONFIRM_RECEIVE";
    await rodar();
    const nomes = estado.rpcs.map((r) => r.nome);
    expect(nomes.indexOf("registrar_venda_canal")).toBeGreaterThan(-1);
    expect(nomes.indexOf("entregar_venda_canal")).toBeGreaterThan(
      nomes.indexOf("registrar_venda_canal"),
    );
  });

  it.each(["READY_TO_SHIP", "SHIPPED", "TO_RETURN", "CANCELLED", "UNPAID"])(
    "%s não mexe no cartão",
    async (s) => {
      pedido().order_status = s;
      await rodar();
      expect(entregas()).toHaveLength(0);
    },
  );

  it("banco falhou ao mudar a coluna: o pedido volta para a fila", async () => {
    estado.erroEntrega = { message: "fora" };
    pedido().order_status = "COMPLETED";
    await rodar();
    expect(fila()[0].valores).toMatchObject({ tentativas: 1, processado_em: null });
  });
});

describe("taxa que a Shopee informa", () => {
  const ajustes = () =>
    estado.rpcs.filter((r) => r.nome === "ajustar_taxa_venda_canal").map((r) => r.args);
  const pedido = () =>
    (api["/api/v2/order/get_order_detail"] as { order_list: Linha[] }).order_list[0];
  const renda = (r: Linha, resto: Linha = {}) =>
    (api["/api/v2/payment/get_escrow_detail"] = { order_income: r, ...resto });

  it("venda nova entra como prevista", async () => {
    await rodar();
    expect(ajustes()).toMatchObject([{ p_taxa: 21.5, p_receita: 100, p_origem: "prevista" }]);
  });

  it("concluído vira a taxa final, com o ajuste da Shopee", async () => {
    estado.tabelas.vendas = [{ id: "v1", id_externo: "P1", taxa_origem: "prevista" }];
    pedido().order_status = "COMPLETED";
    renda({ escrow_amount: 80, total_adjustment_amount: -5, escrow_amount_after_adjustment: 75 });
    await rodar();
    expect(vendas()).toHaveLength(0);
    expect(ajustes()).toMatchObject([{ p_taxa: 25, p_origem: "real", p_custo_envio: 0 }]);
  });

  it("com devolução, não confunde dinheiro devolvido com taxa", async () => {
    estado.tabelas.vendas = [{ id: "v1", id_externo: "P1", taxa_origem: "prevista" }];
    renda({ escrow_amount: 30 }, { return_order_sn_list: ["R1"] });
    await rodar();
    renda({ escrow_amount: 30, seller_return_refund: -50 });
    await rodar();
    expect(ajustes()).toHaveLength(0);
    expect(fila().at(-1)?.valores).toMatchObject({ erro: null });
  });

  it("Shopee fora do ar na conferência volta para a fila sem gastar tentativa", async () => {
    estado.tabelas.vendas = [{ id: "v1", id_externo: "P1", taxa_origem: null }];
    const normal = globalThis.fetch;
    vi.stubGlobal("fetch", async (url: string) =>
      url.includes("get_escrow_detail") ? new Response("", { status: 503 }) : normal(url),
    );
    await rodar();
    expect(fila()[0].valores).not.toHaveProperty("tentativas");
    estado.tabelas.vendas = [];
    estado.updates = [];
    await rodar();
    expect(fila()[0].valores).toMatchObject({ tentativas: 1 });
  });
});

describe("estoque da Pólia para a Shopee", () => {
  const linhas = () => estado.updates.filter((u) => u.tabela === "canal_fila_estoque");
  const item = (sku_id: string) => ({
    user_id: "u1",
    sku_id,
    pedido_em: "2026-12-27T10:00:00Z",
    tentativas: 0,
  });

  beforeEach(() => {
    estado.tabelas.canal_eventos = [];
    estado.tabelas.canal_conexoes[0].cuida_estoque = true;
    estado.tabelas.canal_fila_estoque = [item("a"), item("b")];
    estado.tabelas.anuncio_vinculos = [
      { sku_externo_id: "10:1", sku_id: "a", sincroniza_estoque: true },
      { sku_externo_id: "10:2", sku_id: "b", sincroniza_estoque: true },
      { sku_externo_id: "20", sku_id: "a", sincroniza_estoque: true },
    ];
    estado.tabelas.estoque_saldos = [
      { sku_id: "a", saldo: "7" },
      { sku_id: "b", saldo: "-2" },
    ];
  });

  it("manda o saldo por anúncio, negativo vira zero, e fecha só o que leu", async () => {
    await rodar();
    expect(envios).toEqual([
      {
        item_id: 10,
        stock_list: [
          { model_id: 1, seller_stock: [{ stock: 7 }] },
          { model_id: 2, seller_stock: [{ stock: 0 }] },
        ],
      },
      { item_id: 20, stock_list: [{ model_id: 0, seller_stock: [{ stock: 7 }] }] },
    ]);
    expect(linhas()).toHaveLength(2);
    expect(linhas()[0].valores).toMatchObject({ pendente: false, erro: null });
    expect(linhas()[0].filtros).toMatchObject({ sku_id: "a", pedido_em: item("a").pedido_em });
  });

  it("chave desligada não manda nada", async () => {
    estado.tabelas.canal_conexoes[0].cuida_estoque = false;
    await rodar();
    expect(envios).toHaveLength(0);
  });

  it("com pedido ainda na fila, espera para não devolver a peça vendida", async () => {
    estado.abertos = [{ id: 9 }];
    await rodar();
    expect(envios).toHaveLength(0);
    expect(linhas()).toHaveLength(0);
  });

  const lista = (...ids: string[]) => ({
    error: "",
    response: { more: false, order_list: ids.map((order_sn) => ({ order_sn })) },
  });
  const aberto = (order_sn: string, order_status: string, item: Linha) => ({
    order_sn,
    order_status,
    item_list: [{ model_quantity_purchased: 2, model_discounted_price: 50, ...item }],
  });
  const quantidades = () =>
    envios.flatMap((e) =>
      e.stock_list.map((s) => [e.item_id, s.model_id, s.seller_stock[0].stock]),
    );

  it("varre os pedidos antes de mandar, mesmo com a loja sincronizada agora", async () => {
    await rodar();
    expect(estado.upserts).toMatchObject([{ id_externo: "P9" }]);
    expect(envios.length).toBeGreaterThan(0);
  });

  it("sem conseguir ler os pedidos novos, não manda nem gasta tentativa", async () => {
    const normal = globalThis.fetch;
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) =>
      url.includes("get_order_list") ? new Response("", { status: 503 }) : normal(url, init),
    );
    await rodar();
    expect(envios).toHaveLength(0);
    expect(linhas()[0].valores.erro).toContain("pedidos novos");
    expect(linhas()[0].valores).not.toHaveProperty("tentativas");
  });

  it("loja parada há mais de 14 dias só manda depois de alcançar hoje", async () => {
    estado.tabelas.canal_conexoes[0].ultimo_sync = new Date(
      Date.now() - 40 * 86_400_000,
    ).toISOString();
    await rodar();
    expect(envios).toHaveLength(0);
  });

  it("desconta o pedido não pago de todos os anúncios da mesma peça", async () => {
    porStatus.UNPAID = lista("N1");
    porStatus.IN_CANCEL = lista("N2");
    api["/api/v2/order/get_order_detail"] = {
      order_list: [
        aberto("N1", "UNPAID", { item_id: 20, model_id: 0 }),
        aberto("N2", "IN_CANCEL", { item_id: 10, model_id: 1, model_quantity_purchased: 1 }),
      ],
    };
    await rodar();
    expect(quantidades()).toEqual([
      [10, 1, 4],
      [10, 2, 0],
      [20, 0, 4],
    ]);
  });

  it("pedido em aberto que já é venda na Pólia não desconta duas vezes", async () => {
    porStatus.IN_CANCEL = lista("N2");
    estado.tabelas.vendas = [{ id: "v", id_externo: "N2" }];
    api["/api/v2/order/get_order_detail"] = {
      order_list: [aberto("N2", "IN_CANCEL", { item_id: 20, model_id: 0 })],
    };
    await rodar();
    expect(quantidades()).toContainEqual([20, 0, 7]);
  });

  it("anúncio que não sincroniza não recebe, mas a reserva dele conta", async () => {
    estado.tabelas.anuncio_vinculos[2].sincroniza_estoque = false;
    porStatus.UNPAID = lista("N1");
    api["/api/v2/order/get_order_detail"] = {
      order_list: [aberto("N1", "UNPAID", { item_id: 20, model_id: 0 })],
    };
    await rodar();
    expect(quantidades()).toEqual([
      [10, 1, 5],
      [10, 2, 0],
    ]);
  });

  it("lista de abertos com erro, incompleta ou sem detalhe não manda nada", async () => {
    for (const ruim of [
      { error: "error_server", message: "x" },
      { error: "", response: { more: true, next_cursor: "", order_list: [{ order_sn: "N1" }] } },
      lista("SEM_DETALHE"),
    ]) {
      estado.updates = [];
      porStatus.UNPAID = ruim;
      await rodar();
      expect(envios).toHaveLength(0);
      expect(linhas()[0].valores.erro).toContain("pedidos abertos");
      expect(linhas()[0].valores).not.toHaveProperty("tentativas");
    }
  });

  it("variação sem saldo na Pólia não vira zero; leitura que falha também não", async () => {
    estado.tabelas.estoque_saldos = [];
    await rodar();
    expect(envios).toHaveLength(0);
    expect(linhas()[0].valores).toMatchObject({ pendente: false });
    estado.updates = [];
    estado.erroVinculos = { message: "fora" };
    await rodar();
    expect(envios).toHaveLength(0);
    expect(linhas()[0].valores).toMatchObject({ tentativas: 1, pendente: true });
  });

  it("uma variação recusada não segura as outras do lote", async () => {
    recusar = (c) =>
      c.stock_list.some((s) => s.model_id === 2)
        ? { error: "product.error_param", message: "stock less than reserved stock" }
        : null;
    await rodar();
    const de = (sku: string) => linhas().find((u) => u.filtros.sku_id === sku)!.valores;
    expect(de("a")).toMatchObject({ pendente: false });
    expect(de("b")).toMatchObject({ tentativas: 1, pendente: true });
    expect(de("b").erro).toContain("reserved");
  });

  it("recusa que vem só na failure_list também conta", async () => {
    recusar = () => ({
      error: "",
      response: { failure_list: [{ model_id: 2, failed_reason: "nope" }] },
    });
    await rodar();
    expect(linhas().find((u) => u.filtros.sku_id === "b")!.valores.erro).toContain("nope");
  });

  it("limite ou queda da Shopee não gasta tentativa; galpão da Shopee gasta", async () => {
    recusar = () => ({ error: "error_rate_limit", message: "slow down" });
    await rodar();
    expect(linhas()[0].valores).not.toHaveProperty("tentativas");
    expect(linhas()[0].valores).toHaveProperty("pedido_em");
    estado.updates = [];
    recusar = () => ({ error: "error_server", message: "full FBS shop: must be equal to 0" });
    await rodar();
    expect(linhas()[0].valores).toMatchObject({ tentativas: 1 });
  });
});
