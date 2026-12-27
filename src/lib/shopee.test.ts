import { createHmac } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  anunciosDoItemShopee,
  assinarShopee,
  lerRetornoShopee,
  renovacaoRecusadaShopee,
  skuExternoShopee,
  tokensDaRespostaShopee,
  urlAssinadaShopee,
  urlDeAutorizacaoShopee,
} from "../../supabase/functions/_shared/shopee.ts";
import {
  buscarIdsAnunciosShopee,
  enviarFotoShopee,
  escreverNaLoja,
  lerLojaShopee,
  renovarTokensShopee,
  trocarCodigoShopee,
} from "../../supabase/functions/_shared/shopeeCliente.ts";

const cred = { partnerId: "1252176", partnerKey: "chave-de-mentira", ambiente: "teste" as const };
const agora = new Date("2026-12-22T12:00:00Z");
const ts = agora.getTime() / 1000;
const hmac = (base: string) => createHmac("sha256", cred.partnerKey).update(base).digest("hex");

afterEach(() => vi.unstubAllGlobals());

describe("assinatura", () => {
  it("chamada pública: partner_id + caminho + timestamp", async () => {
    expect(await assinarShopee({ ...cred, path: "/api/v2/x", timestamp: ts })).toBe(
      hmac(`1252176/api/v2/x${ts}`),
    );
  });

  it("chamada da loja soma token e shop_id, e os dois vão na URL", async () => {
    const url = new URL(
      await urlAssinadaShopee({
        cred,
        path: "/api/v2/shop/get_shop_info",
        loja: { accessToken: "at", shopId: "99" },
        agora,
      }),
    );
    expect(url.host).toBe("openplatform.sandbox.test-stable.shopee.sg");
    expect(url.searchParams.get("sign")).toBe(hmac(`1252176/api/v2/shop/get_shop_info${ts}at99`));
    expect(url.searchParams.get("access_token")).toBe("at");
    expect(url.searchParams.get("shop_id")).toBe("99");
    expect(url.toString()).not.toContain(cred.partnerKey);
  });

  it("produção usa o endereço do Brasil", async () => {
    const url = await urlAssinadaShopee({ cred: { ...cred, ambiente: "producao" }, path: "/x" });
    expect(new URL(url).host).toBe("openplatform.shopee.com.br");
  });
});

describe("autorização", () => {
  it("o state vai dentro da URL de volta", async () => {
    const url = new URL(
      await urlDeAutorizacaoShopee({
        cred,
        redirectUri: "https://p.br/volta",
        state: "st-1",
        agora,
      }),
    );
    expect(url.pathname).toBe("/api/v2/shop/auth_partner");
    expect(url.searchParams.get("redirect")).toBe("https://p.br/volta?state=st-1");
    expect(url.searchParams.get("sign")).toBe(hmac(`1252176/api/v2/shop/auth_partner${ts}`));
  });

  it("lê a volta, com o shop_id em número como o roteador entrega", () => {
    expect(lerRetornoShopee({ code: "abc", state: "st-1", shop_id: 99 })).toEqual({
      code: "abc",
      state: "st-1",
      shopId: "99",
    });
  });

  it("separa code e shop_id quando voltam grudados no state", () => {
    expect(lerRetornoShopee({ state: "st-1?code=abc", shop_id: 99 })).toEqual({
      code: "abc",
      state: "st-1",
      shopId: "99",
    });
  });

  it("avisa quando voltou a conta principal no lugar da loja", () => {
    const r = lerRetornoShopee({ code: "abc", state: "st-1", main_account_id: 7 });
    expect(r.contaPrincipal).toBe(true);
    expect(r.shopId).toBeUndefined();
  });

  it("volta vazia não quebra", () => {
    expect(lerRetornoShopee({})).toEqual({});
  });
});

describe("tokens", () => {
  it("acesso pelo expire_in, renovação em 30 dias", () => {
    expect(
      tokensDaRespostaShopee({ access_token: "a", refresh_token: "r", expire_in: 14400 }, agora),
    ).toEqual({
      accessToken: "a",
      refreshToken: "r",
      accessExpiraEm: "2026-12-22T16:00:00.000Z",
      refreshExpiraEm: "2027-01-21T12:00:00.000Z",
    });
  });

  it("erro ou token faltando não vira conexão", () => {
    expect(tokensDaRespostaShopee({ error: "error_auth" }, agora)).toBeNull();
    expect(tokensDaRespostaShopee({ access_token: "a" }, agora)).toBeNull();
  });
});

describe("cliente", () => {
  const responder = (corpo: unknown, status = 200) => {
    const f = vi.fn(async (_url: string, _init?: RequestInit) => Response.json(corpo, { status }));
    vi.stubGlobal("fetch", f);
    return f;
  };

  it("troca o code mandando shop_id e partner_id em número", async () => {
    const f = responder({ access_token: "a", refresh_token: "r", expire_in: 14400, error: "" });
    const r = await trocarCodigoShopee(cred, { code: "abc", shopId: "99" });
    expect(r.tokens?.accessToken).toBe("a");
    expect(JSON.parse(f.mock.calls[0][1]!.body as string)).toEqual({
      code: "abc",
      shop_id: 99,
      partner_id: 1252176,
    });
  });

  it("recusa da Shopee vira mensagem, e o log não leva code nem chave", async () => {
    const aviso = vi.spyOn(console, "warn").mockImplementation(() => {});
    responder({ error: "error_auth", message: "code abc" }, 403);
    const r = await trocarCodigoShopee(cred, { code: "abc", shopId: "99" });
    expect(r.tokens).toBeNull();
    expect(r.error).toContain("não confirmou");
    expect(JSON.stringify(aviso.mock.calls)).not.toMatch(/abc|chave-de-mentira/);
    aviso.mockRestore();
  });

  it("sem rede, não estoura", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("rede")));
    expect((await trocarCodigoShopee(cred, { code: "a", shopId: "9" })).error).toBeTruthy();
    expect((await lerLojaShopee(cred, { accessToken: "a", shopId: "9" })).loja).toBeNull();
  });

  it("lê nome e país da loja", async () => {
    responder({ shop_name: " Loja Teste ", region: "BR", error: "" });
    expect(await lerLojaShopee(cred, { accessToken: "a", shopId: "9" })).toEqual({
      loja: { nome: "Loja Teste", regiao: "BR" },
      error: null,
    });
  });
});

describe("anúncios", () => {
  it("sem variação: uma linha com o próprio item", () => {
    expect(
      anunciosDoItemShopee(
        {
          item_id: 10,
          item_name: " Bolsa ",
          item_sku: "BOL-1",
          item_status: "NORMAL",
          price_info: [{ current_price: 30, original_price: 39.9 }],
          stock_info_v2: { summary_info: { total_available_stock: 7 } },
        },
        null,
      ),
    ).toEqual([
      {
        produtoExternoId: "10",
        skuExternoId: "10",
        titulo: "Bolsa",
        status: "NORMAL",
        codigo: "BOL-1",
        variacao: null,
        preco: 39.9,
        quantidade: 7,
      },
    ]);
  });

  it("com variação: uma linha por modelo, nome montado pelos níveis", () => {
    const linhas = anunciosDoItemShopee(
      { item_id: 10, item_name: "Bolsa", item_sku: "BOL", has_model: true },
      {
        tier_variation: [
          { name: "Cor", option_list: [{ option: "Azul" }, { option: "Rosa" }] },
          { name: "Tamanho", option_list: [{ option: "P" }, { option: "G" }] },
        ],
        model: [
          { model_id: 1, tier_index: [0, 1], model_sku: "BOL-AZ-G" },
          { model_id: 2, tier_index: [1, 0], price_info: [{ current_price: 20 }] },
        ],
      },
    );
    expect(linhas.map((l) => [l.skuExternoId, l.variacao, l.codigo, l.preco])).toEqual([
      ["10:1", "Azul / G", "BOL-AZ-G", null],
      ["10:2", "Rosa / P", null, 20],
    ]);
  });

  it("a chave trata o model_id 0 do pedido como item sem variação", () => {
    expect(skuExternoShopee(10, 0)).toBe("10");
    expect(skuExternoShopee(10, "5")).toBe("10:5");
  });
});

describe("renovação recusada", () => {
  it("só a autorização da loja derruba a conexão, nunca problema do app", () => {
    expect(renovacaoRecusadaShopee({ error: "error_auth" })).toBe(true);
    expect(renovacaoRecusadaShopee({ error: "x", message: "Invalid refresh_token." })).toBe(true);
    for (const error of ["error_sign", "invalid_partner_id", "error_server", ""])
      expect(renovacaoRecusadaShopee({ error })).toBe(false);
    expect(renovacaoRecusadaShopee(null)).toBe(false);
  });
});

describe("cliente de anúncios", () => {
  const loja = { accessToken: "at", shopId: "99" };
  const responder = (corpo: unknown, status = 200) => {
    const f = vi.fn(async (_url: string, _init?: RequestInit) => Response.json(corpo, { status }));
    vi.stubGlobal("fetch", f);
    return f;
  };

  it("lê ids e a próxima página, sem repetir a mesma", async () => {
    const f = responder({
      error: "",
      response: { item: [{ item_id: 1 }], has_next_page: true, next_offset: 100 },
    });
    const p = { ...loja, status: "NORMAL" as const, limite: 100 };
    expect(await buscarIdsAnunciosShopee(cred, { ...p, offset: 0 })).toEqual({
      ids: ["1"],
      proximo: 100,
      error: null,
    });
    const q = new URL(f.mock.calls[0][0]).searchParams;
    expect([q.get("offset"), q.get("page_size"), q.get("item_status")]).toEqual([
      "0",
      "100",
      "NORMAL",
    ]);
    expect((await buscarIdsAnunciosShopee(cred, { ...p, offset: 100 })).proximo).toBeNull();
  });

  it("loja sem anúncio volta vazia; erro da Shopee volta como erro", async () => {
    responder({ error: "", response: {} });
    const p = { ...loja, status: "NORMAL" as const, limite: 100, offset: 0 };
    expect(await buscarIdsAnunciosShopee(cred, p)).toEqual({ ids: [], proximo: null, error: null });
    vi.spyOn(console, "warn").mockImplementationOnce(() => {});
    responder({ error: "error_auth" }, 403);
    expect((await buscarIdsAnunciosShopee(cred, p)).error).toBe("error_auth");
  });

  it("renova mandando a loja e devolve o par novo", async () => {
    const f = responder({ access_token: "a2", refresh_token: "r2", expire_in: 14400, error: "" });
    const r = await renovarTokensShopee(cred, { refreshToken: "r1", shopId: "99" });
    expect(r).toMatchObject({ recusado: false, tokens: { accessToken: "a2", refreshToken: "r2" } });
    expect(JSON.parse(f.mock.calls[0][1]!.body as string)).toEqual({
      refresh_token: "r1",
      shop_id: 99,
      partner_id: 1252176,
    });
  });
});

describe("escrever na loja", () => {
  const loja = { accessToken: "at", shopId: "99" };
  const responder = (status: number, corpo: unknown) => {
    const f = vi.fn(async (..._a: unknown[]) => new Response(JSON.stringify(corpo), { status }));
    vi.stubGlobal("fetch", f);
    return f;
  };

  it("separa recusa, que tem motivo, de falta de resposta", async () => {
    responder(200, { error: "product.error", message: "Título repetido" });
    expect(await escreverNaLoja(cred, loja, "/api/v2/product/add_item", {})).toEqual({
      data: null,
      error: "Título repetido",
      codigo: "product.error",
      semResposta: false,
    });
    // Erro interno em HTTP 200: a Shopee pode ter criado mesmo assim.
    responder(200, { error: "error_system_busy", message: "try later" });
    expect((await escreverNaLoja(cred, loja, "/x", {})).semResposta).toBe(true);
    responder(502, {});
    expect((await escreverNaLoja(cred, loja, "/x", {})).semResposta).toBe(true);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("tempo");
      }),
    );
    expect((await escreverNaLoja(cred, loja, "/x", {})).semResposta).toBe(true);
  });

  it("foto vai em formulário, sem o token da loja no endereço", async () => {
    const f = responder(200, { response: { image_info: { image_id: "img" } } });
    const r = await enviarFotoShopee(cred, { arquivo: new Blob(["x"]), nome: "a.jpg" });
    expect(r).toEqual({ imagemId: "img", error: null });
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(String(url)).not.toContain("access_token");
    expect(init.body).toBeInstanceOf(FormData);
    expect(new Headers(init.headers).has("content-type")).toBe(false);
  });
});
