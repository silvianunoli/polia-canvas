import { afterEach, describe, expect, it, vi } from "vitest";
import {
  chamarApiMl,
  detalhesAnunciosMl,
} from "../../supabase/functions/_shared/mercadoLivreCliente.ts";

const responder = (corpo: unknown, status = 200) => {
  const f = vi.fn(async (_url: string) => new Response(JSON.stringify(corpo), { status }));
  vi.stubGlobal("fetch", f);
  return f;
};
afterEach(() => vi.unstubAllGlobals());

describe("detalhesAnunciosMl", () => {
  it("usa o endereço em lote novo, com os campos no prefixo body.", async () => {
    const f = responder([{ body: { id: "MLB1" } }]);
    const r = await detalhesAnunciosMl({ accessToken: "t", ids: ["MLB1", "MLB2"] });
    expect(r).toEqual({ anuncios: [{ id: "MLB1" }], error: null });
    const url = new URL(f.mock.calls[0][0]);
    expect(url.pathname).toBe("/items/bulk");
    expect(url.searchParams.get("ids")).toBe("MLB1,MLB2");
    const campos = url.searchParams.get("attributes")!.split(",");
    expect(campos).toContain("body.available_quantity");
    expect(campos.every((c) => c.startsWith("body."))).toBe(true);
  });

  it("anúncio que falhou fica de fora sem derrubar o lote", async () => {
    responder([
      { id: "MLB1", status_code: 200, body: { id: "MLB1" } },
      { id: "MLB2", status_code: 404, body: { id: "MLB2" } },
      { id: "MLB3", status_code: 404 },
      {},
    ]);
    const r = await detalhesAnunciosMl({ accessToken: "t", ids: ["MLB1", "MLB2", "MLB3"] });
    expect(r.anuncios).toEqual([{ id: "MLB1" }]);
  });

  it("recusa do lote inteiro vira erro, não lista vazia", async () => {
    responder({ message: "Resource deprecated" }, 403);
    expect(await detalhesAnunciosMl({ accessToken: "t", ids: ["MLB1"] })).toEqual({
      anuncios: [],
      error: "Resource deprecated",
    });
  });
});

it("causa que vem só como código não se perde", async () => {
  responder({ message: "seller.unable_to_list", cause: ["address_pending"] }, 403);
  const r = await chamarApiMl({ path: "/items/validate", accessToken: "t" });
  expect(r.causas).toEqual([{ code: "address_pending" }]);
});
