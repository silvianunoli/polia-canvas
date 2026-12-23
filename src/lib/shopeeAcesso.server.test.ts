import { beforeEach, describe, expect, it, vi } from "vitest";

const { from, rpc } = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn() }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from, rpc } }));
vi.mock("@/lib/founder-eventos.server", () => ({ registrarEventoSistema: vi.fn() }));
const api = vi.hoisted(() => ({ renovarTokens: vi.fn() }));
vi.mock("./shopeeApi", () => api);

import { obterAcessoShopee } from "./shopeeAcesso.server";

const AGORA = Date.parse("2026-12-22T12:00:00Z");
const opcoes = { agora: () => AGORA, esperar: async () => {} };
const update = vi.fn();
let conexao: unknown;
let minutos: number;

beforeEach(() => {
  conexao = { id: "c-1", status: "conectada", shop_id: "99" };
  minutos = 60;
  update.mockReset();
  api.renovarTokens.mockReset();
  from.mockImplementation(() => {
    const q: Record<string, unknown> = {};
    for (const m of ["select", "eq", "maybeSingle"]) q[m] = () => q;
    q.update = (v: unknown) => (update(v), q);
    q.then = (ok: (v: unknown) => unknown) => Promise.resolve({ data: conexao }).then(ok);
    return q;
  });
  rpc.mockReset();
  rpc.mockImplementation(async (nome: string) => {
    if (nome === "canal_token_ler")
      return {
        data: [
          {
            access_token: "at",
            refresh_token: "rt",
            access_expira_em: new Date(AGORA + minutos * 60_000).toISOString(),
          },
        ],
        error: null,
      };
    if (nome === "pegar_trava_com_dono") return { data: "dono", error: null };
    return { data: null, error: null };
  });
});
const chamada = (nome: string) => rpc.mock.calls.find((c) => c[0] === nome)?.[1];

describe("obterAcessoShopee", () => {
  it("token com folga sai direto, com a loja", async () => {
    expect(await obterAcessoShopee("u-1", opcoes)).toEqual({
      acesso: { conexaoId: "c-1", accessToken: "at", shopId: "99" },
      error: null,
    });
    expect(api.renovarTokens).not.toHaveBeenCalled();
  });

  it("vencendo: renova na trava da Shopee e grava o par com a validade nova", async () => {
    minutos = 5;
    api.renovarTokens.mockResolvedValue({
      recusado: false,
      tokens: {
        accessToken: "a2",
        refreshToken: "r2",
        accessExpiraEm: "2026-12-22T16:00:00.000Z",
        refreshExpiraEm: "2027-01-21T12:00:00.000Z",
      },
    });
    expect((await obterAcessoShopee("u-1", opcoes)).acesso?.accessToken).toBe("a2");
    expect(api.renovarTokens).toHaveBeenCalledWith({ refreshToken: "rt", shopId: "99" });
    expect(chamada("pegar_trava_com_dono").p_chave).toBe("shopee_token:c-1");
    expect(chamada("canal_token_salvar")).toMatchObject({
      p_refresh: "r2",
      p_refresh_expira: "2027-01-21T12:00:00.000Z",
    });
    expect(chamada("soltar_trava_com_dono")).toBeTruthy();
  });

  it("recusada: pede para conectar de novo, falando da Shopee", async () => {
    minutos = -1;
    api.renovarTokens.mockResolvedValue({ tokens: null, recusado: true });
    const r = await obterAcessoShopee("u-1", opcoes);
    expect(r.error).toContain("Shopee venceu");
    expect(update.mock.calls[0][0]).toMatchObject({ status: "erro" });
  });

  it("Shopee fora do ar não derruba a conexão", async () => {
    minutos = -1;
    api.renovarTokens.mockResolvedValue({ tokens: null, recusado: false });
    expect((await obterAcessoShopee("u-1", opcoes)).error).toContain("com a Shopee agora");
    expect(update).not.toHaveBeenCalled();
  });

  it("sem conexão, não lê token", async () => {
    conexao = null;
    expect((await obterAcessoShopee("u-1", opcoes)).acesso).toBeNull();
    expect(rpc).not.toHaveBeenCalled();
  });
});
