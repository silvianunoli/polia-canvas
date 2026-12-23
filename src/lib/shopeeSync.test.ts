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
}));

vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({
    rpc: async (nome: string, args: Linha) => {
      estado.rpcs.push({ nome, args });
      if (nome === "conferir_segredo_shopee_sync") return { data: estado.segredoOk, error: null };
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
      for (const m of ["select", "is", "lt", "order", "limit"]) q[m] = () => q;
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
  vi.stubGlobal(
    "fetch",
    async (url: string) =>
      new Response(JSON.stringify({ error: "", response: api[new URL(url).pathname] })),
  );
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
    estado.tabelas.vendas = [{ id: "v1", id_externo: "P1" }];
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
