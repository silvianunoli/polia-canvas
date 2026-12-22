import { createHmac } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  assinarShopee,
  lerRetornoShopee,
  tokensDaRespostaShopee,
  urlAssinadaShopee,
  urlDeAutorizacaoShopee,
} from "../../supabase/functions/_shared/shopee.ts";
import {
  lerLojaShopee,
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
