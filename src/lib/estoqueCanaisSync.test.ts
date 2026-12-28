import { beforeEach, describe, expect, it, vi } from "vitest";

// O ml-sync e o tiktok-sync inteiros, com o banco e o canal de mentira: a
// quantidade enviada substitui a do canal, então peça vendida que a Pólia ainda
// não registrou não pode voltar ao anúncio (VND-52).

type Linha = Record<string, unknown>;
const estado = vi.hoisted(() => ({
  tabelas: {} as Record<string, Linha[]>,
  updates: [] as { tabela: string; valores: Linha; filtros: Linha }[],
  upserts: [] as Linha[],
  rpcs: [] as { nome: string; args: Linha }[],
  erroVinculos: null as { message: string } | null,
  erroUpsert: null as { message: string } | null,
  /** Pedidos ainda na fila quando o estoque vai subir. */
  abertos: [] as Linha[],
}));

vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({
    rpc: async (nome: string, args: Linha) => {
      estado.rpcs.push({ nome, args });
      if (/^conferir_segredo|^pegar_trava_sync/.test(nome)) return { data: true, error: null };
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
      for (const m of ["select", "is", "lt", "lte", "gte", "neq", "not", "or", "like", "in"])
        q[m] = () => q;
      q.order = () => q;
      q.limit = (n: number) =>
        tabela === "canal_eventos" && n === 1
          ? Promise.resolve({ data: estado.abertos, error: null })
          : q;
      q.eq = (k: string, v: unknown) => ((filtros[k] = v), q);
      q.update = (v: Linha) => ((valores = v), q);
      q.upsert = async (v: Linha[]) => {
        if (!estado.erroUpsert) estado.upserts.push(...v);
        return { error: estado.erroUpsert };
      };
      q.maybeSingle = async () => ({ data: linhas()[0] ?? null, error: null });
      q.then = (ok: (v: unknown) => unknown) => Promise.resolve(fim()).then(ok);
      return q;
    },
  }),
}));

type Resposta = { status?: number; corpo: unknown };
let atender: (req: Request) => Promise<Response>;
let responder: (url: URL, corpo: Linha | null, metodo: string) => Resposta;

const PEDIDO_EM = "2026-12-27T10:00:00Z";
const HORA = 3_600_000;
const filaEstoque = () => estado.updates.filter((u) => u.tabela === "canal_fila_estoque");
const filaPedidos = () => estado.updates.filter((u) => u.tabela === "canal_eventos");
const sincronizadoAte = () => {
  const u = estado.updates.find((x) => "ultimo_sync" in x.valores);
  return u ? Date.parse(u.valores.ultimo_sync as string) : null;
};
const entregas = () =>
  estado.rpcs.filter((r) => r.nome === "entregar_venda_canal").map((r) => r.args);
const naoGastou = () => {
  expect(filaEstoque()).toHaveLength(1);
  expect(filaEstoque()[0].valores).not.toHaveProperty("tentativas");
  expect(filaEstoque()[0].valores).not.toHaveProperty("pendente");
  expect(filaEstoque()[0].filtros).toMatchObject({ sku_id: "a", pedido_em: PEDIDO_EM });
};

async function preparar(funcao: string, canal: string, env: Record<string, string>) {
  vi.resetModules();
  Object.assign(estado, {
    updates: [],
    upserts: [],
    rpcs: [],
    erroVinculos: null,
    erroUpsert: null,
    abertos: [],
  });
  const agora = new Date().toISOString();
  estado.tabelas = {
    canal_conexoes: [
      {
        id: "c1",
        user_id: "u1",
        shop_id: "99",
        shop_cipher: "cif",
        canal,
        status: "conectada",
        ultimo_sync: agora,
        varredura_tentada_em: agora,
        cuida_estoque: true,
      },
    ],
    profiles: [{ id: "u1", plano: "projete" }],
    canal_eventos: [],
    canal_fila_estoque: [{ user_id: "u1", sku_id: "a", pedido_em: PEDIDO_EM, tentativas: 0 }],
    estoque_saldos: [{ sku_id: "a", saldo: "7" }],
    vendas: [],
  };
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    const corpo = typeof init?.body === "string" ? (JSON.parse(init.body) as Linha) : null;
    const r = responder(new URL(url), corpo, init?.method ?? "GET");
    return new Response(JSON.stringify(r.corpo), { status: r.status ?? 200 });
  });
  vi.stubGlobal("Deno", {
    env: { get: (n: string) => env[n] ?? "" },
    serve: (f: typeof atender) => (atender = f),
  });
  // Caminho em variável: a função é Deno, e o tsc do site não deve checar.
  await import(/* @vite-ignore */ funcao);
}

describe("estoque da Pólia para o Mercado Livre", () => {
  const rodar = () =>
    atender(new Request("https://x/", { method: "POST", headers: { "x-ml-sync-secret": "s" } }));
  /** Resposta da lista de pedidos alterados. */
  let alterados: (url: URL) => Resposta;
  let envios: { caminho: string; quantidade: unknown }[] = [];
  let buscas: URL[] = [];
  const pagina = (n: number, base = 0) => ({
    corpo: {
      results: Array.from({ length: n }, (_, i) => ({ id: base + i + 1 })),
      paging: { total: 9999 },
    },
  });

  beforeEach(async () => {
    envios = [];
    buscas = [];
    alterados = () => pagina(1);
    responder = (url, corpo, metodo) => {
      if (url.pathname === "/orders/search") {
        buscas.push(url);
        return alterados(url);
      }
      if (metodo === "PUT") {
        envios.push({ caminho: url.pathname, quantidade: corpo?.available_quantity });
        return { corpo: {} };
      }
      return {
        corpo: { id: "MLB1", status: "active", shipping: { logistic_type: "xd_drop_off" } },
      };
    };
    await preparar("../../supabase/functions/ml-sync/index.ts", "mercado_livre", {
      MERCADO_LIVRE_CLIENT_ID: "1",
      MERCADO_LIVRE_CLIENT_SECRET: "k",
    });
    estado.tabelas.anuncio_vinculos = [
      { sku_id: "a", sku_externo_id: "MLB1", sincroniza_estoque: true },
    ];
  });

  it("lê os pedidos antes de mandar, mesmo com a conta sincronizada agora", async () => {
    expect((await rodar()).status).toBe(200);
    expect(estado.upserts).toMatchObject([{ canal: "mercado_livre", id_externo: "1" }]);
    expect(envios).toEqual([{ caminho: "/items/MLB1", quantidade: 7 }]);
    expect(filaEstoque()[0].valores).toMatchObject({ pendente: false, erro: null });
  });

  it("sem estoque para mandar, não lê os pedidos de novo", async () => {
    estado.tabelas.canal_fila_estoque = [];
    await rodar();
    expect(buscas).toHaveLength(0);
  });

  it("com pedido ainda na fila, espera para não devolver a peça vendida", async () => {
    estado.abertos = [{ id: 9 }];
    await rodar();
    expect(envios).toHaveLength(0);
    expect(filaEstoque()).toHaveLength(0);
  });

  it("sem conseguir ler ou guardar os pedidos novos, não manda nem gasta tentativa", async () => {
    alterados = () => ({ status: 503, corpo: {} });
    await rodar();
    expect(envios).toHaveLength(0);
    naoGastou();
    expect(sincronizadoAte()).toBeNull();

    alterados = () => pagina(1);
    estado.updates = [];
    estado.erroUpsert = { message: "fora" };
    await rodar();
    expect(envios).toHaveLength(0);
    naoGastou();
    expect(sincronizadoAte()).toBeNull();
  });

  it("lê além dos 200 pedidos antes de mandar", async () => {
    alterados = (url) => {
      const de = Number(url.searchParams.get("offset"));
      return pagina(de < 250 ? 50 : 3, de);
    };
    await rodar();
    expect(estado.upserts).toHaveLength(253);
    expect(envios).toHaveLength(1);
  });

  it("pedido demais: lê um pedaço até a hora cheia, não pula nenhum e espera", async () => {
    estado.tabelas.canal_conexoes[0].ultimo_sync = new Date(Date.now() - 48 * HORA).toISOString();
    alterados = (url) =>
      url.searchParams.has("order.date_last_updated.to") ? pagina(2) : pagina(50);
    await rodar();
    expect(envios).toHaveLength(0);
    naoGastou();
    const ate = sincronizadoAte()!;
    expect(ate % HORA).toBe(0);
    expect(ate).toBeLessThan(Date.now() - 30 * HORA);
    expect(buscas.at(-1)!.searchParams.get("order.date_last_updated.to")).toBe(
      new Date(ate).toISOString(),
    );
  });

  it("falha ao ler as ligações não registra venda sem baixar estoque", async () => {
    estado.tabelas.canal_eventos = [{ id: 1, shop_id: "99", id_externo: "5", tentativas: 0 }];
    estado.erroVinculos = { message: "fora" };
    await rodar();
    expect(estado.rpcs.some((r) => r.nome === "registrar_venda_canal")).toBe(false);
    expect(filaPedidos()[0].valores).toMatchObject({ tentativas: 1, processado_em: null });
  });

  it("entregue no Mercado Livre leva o cartão para Entregue; sem a marca, não mexe", async () => {
    const pedido = (id: number, tags: string[], status = "paid") => ({
      id,
      status,
      tags,
      seller: { id: 99 },
      order_items: [{ item: { id: "MLB1", title: "Caderno" }, quantity: 1, unit_price: 50 }],
    });
    const pedidos: Record<string, unknown> = {
      "/orders/1": pedido(1, ["paid", "delivered"]),
      "/orders/2": pedido(2, ["paid", "not_delivered"]),
      "/orders/3": pedido(3, ["delivered", "not_delivered"]),
      "/orders/4": { ...pedido(4, ["delivered"]), seller: { id: 7 } },
    };
    const antes = responder;
    responder = (url, corpo, metodo) =>
      pedidos[url.pathname] ? { corpo: pedidos[url.pathname] } : antes(url, corpo, metodo);
    estado.tabelas.canal_fila_estoque = [];
    estado.tabelas.canal_eventos = [1, 2, 3, 4].map((n) => ({
      id: n,
      shop_id: "99",
      id_externo: String(n),
    }));
    await rodar();
    expect(entregas()).toEqual([{ p_user_id: "u1", p_canal: "mercado_livre", p_id_externo: "1" }]);
  });
});

describe("estoque da Pólia para o TikTok Shop", () => {
  const rodar = () =>
    atender(
      new Request("https://x/", { method: "POST", headers: { "x-tiktok-sync-secret": "s" } }),
    );
  const ok = (data: unknown) => ({ corpo: { code: 0, data } });
  let alterados: (url: URL) => Resposta;
  let naoPagos: (url: URL) => Resposta;
  let detalhes: Linha[] = [];
  let buscas = 0;
  let envios: unknown[] = [];
  const pedido = (id: string, status: string, sku_id: string, unidades = 1) => ({
    id,
    status,
    line_items: Array.from({ length: unidades }, () => ({ sku_id, original_price: "50" })),
  });

  beforeEach(async () => {
    envios = [];
    buscas = 0;
    detalhes = [];
    alterados = () => ok({ orders: [{ id: "P9" }] });
    naoPagos = () => ok({ orders: [] });
    responder = (url, corpo) => {
      if (url.pathname === "/order/202309/orders/search") {
        if (corpo?.order_status) return naoPagos(url);
        buscas++;
        return alterados(url);
      }
      if (url.pathname === "/order/202309/orders") return ok({ orders: detalhes });
      if (url.pathname.endsWith("/inventory/update")) {
        const skus = corpo!.skus as { id: string; inventory: { quantity: number }[] }[];
        for (const s of skus) envios.push([s.id, s.inventory[0].quantity]);
        return ok({});
      }
      return ok({});
    };
    await preparar("../../supabase/functions/tiktok-sync/index.ts", "tiktok_shop", {
      TIKTOK_SHOP_APP_KEY: "1",
      TIKTOK_SHOP_APP_SECRET: "k",
    });
    estado.tabelas.anuncio_vinculos = [
      { sku_id: "a", produto_externo_id: "p1", sku_externo_id: "s1", sincroniza_estoque: true },
      { sku_id: "a", produto_externo_id: "p2", sku_externo_id: "s2", sincroniza_estoque: true },
    ];
  });

  it("lê os pedidos antes de mandar, mesmo com a loja sincronizada agora", async () => {
    expect((await rodar()).status).toBe(200);
    expect(estado.upserts).toMatchObject([{ canal: "tiktok_shop", id_externo: "P9" }]);
    expect(envios).toEqual([
      ["s1", 7],
      ["s2", 7],
    ]);
  });

  it("sem estoque para mandar, não lê os pedidos de novo", async () => {
    estado.tabelas.canal_fila_estoque = [];
    await rodar();
    expect(buscas).toBe(0);
  });

  it("com pedido ainda na fila, espera para não devolver a peça vendida", async () => {
    estado.abertos = [{ id: 9 }];
    await rodar();
    expect(envios).toHaveLength(0);
    expect(filaEstoque()).toHaveLength(0);
  });

  it("sem conseguir ler ou guardar os pedidos novos, não manda nem gasta tentativa", async () => {
    alterados = () => ({ status: 503, corpo: { code: 1, message: "fora" } });
    await rodar();
    expect(envios).toHaveLength(0);
    naoGastou();

    alterados = () => ok({ orders: [{ id: "P9" }] });
    estado.updates = [];
    estado.erroUpsert = { message: "fora" };
    await rodar();
    expect(envios).toHaveLength(0);
    naoGastou();
    expect(sincronizadoAte()).toBeNull();
  });

  it("pedido demais: a data anda só até o último lido e o envio espera", async () => {
    const ultimo = Math.floor(Date.now() / 1000) - 7200;
    estado.tabelas.canal_conexoes[0].ultimo_sync = new Date(Date.now() - 48 * HORA).toISOString();
    alterados = () =>
      ok({ orders: [{ id: `P${buscas}`, update_time: ultimo }], next_page_token: "mais" });
    await rodar();
    expect(buscas).toBe(20);
    expect(envios).toHaveLength(0);
    naoGastou();
    expect(sincronizadoAte()).toBe(ultimo * 1000);
  });

  it("desconta o pedido não pago de todos os anúncios da mesma peça", async () => {
    naoPagos = () => ok({ orders: [{ id: "N1" }] });
    detalhes = [pedido("N1", "UNPAID", "s1", 2)];
    await rodar();
    expect(envios).toEqual([
      ["s1", 5],
      ["s2", 5],
    ]);
  });

  it("entregue no TikTok leva o cartão para Entregue; em trânsito ou cancelado, não", async () => {
    estado.tabelas.canal_fila_estoque = [];
    const casos = ["DELIVERED", "COMPLETED", "IN_TRANSIT", "CANCELLED", "UNPAID"];
    detalhes = casos.map((s) => pedido(s, s, "s1"));
    estado.tabelas.canal_eventos = casos.map((s, i) => ({
      id: i + 1,
      shop_id: "99",
      id_externo: s,
    }));
    await rodar();
    expect(entregas().map((e) => e.p_id_externo)).toEqual(["DELIVERED", "COMPLETED"]);
    expect(entregas()[0]).toMatchObject({ p_user_id: "u1", p_canal: "tiktok_shop" });
  });

  it("pago no meio do caminho e já registrado não desconta duas vezes", async () => {
    naoPagos = () => ok({ orders: [{ id: "N1" }, { id: "N2" }] });
    detalhes = [pedido("N1", "AWAITING_SHIPMENT", "s1"), pedido("N2", "CANCELLED", "s1")];
    estado.tabelas.vendas = [{ id_externo: "N1" }];
    await rodar();
    expect(envios).toContainEqual(["s1", 7]);
  });

  it("anúncio que não sincroniza não recebe, mas a reserva dele conta", async () => {
    estado.tabelas.anuncio_vinculos[1].sincroniza_estoque = false;
    naoPagos = () => ok({ orders: [{ id: "N1" }] });
    detalhes = [pedido("N1", "UNPAID", "s2")];
    await rodar();
    expect(envios).toEqual([["s1", 6]]);
  });

  it("lista de não pagos com erro, sem fim ou sem detalhe não manda nada", async () => {
    const ruins: (() => Resposta)[] = [
      () => ({ corpo: { code: 5, message: "x" } }),
      () => ok({ orders: [{ id: "N1" }], next_page_token: "mais" }),
      () => ok({ orders: [{ id: "SEM_DETALHE" }] }),
    ];
    for (const ruim of ruins) {
      estado.updates = [];
      naoPagos = ruim;
      await rodar();
      expect(envios).toHaveLength(0);
      naoGastou();
      expect(filaEstoque()[0].valores.erro).toContain("pedidos abertos");
    }
  });

  it("falha ao ler as ligações não registra venda sem baixar estoque", async () => {
    estado.tabelas.canal_eventos = [{ id: 1, shop_id: "99", id_externo: "P1", tentativas: 0 }];
    detalhes = [pedido("P1", "AWAITING_SHIPMENT", "s1")];
    estado.erroVinculos = { message: "fora" };
    await rodar();
    expect(estado.rpcs.some((r) => r.nome === "registrar_venda_canal")).toBe(false);
    expect(filaPedidos()[0].valores).toMatchObject({ tentativas: 1 });
  });
});
