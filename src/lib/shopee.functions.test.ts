import { describe, it, expect, vi, beforeEach, type Mock } from "vitest";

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
const { from, rpc } = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn() }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from, rpc } }));
const { registrarEventoSistema } = vi.hoisted(() => ({ registrarEventoSistema: vi.fn() }));
vi.mock("@/lib/founder-eventos.server", () => ({ registrarEventoSistema }));
const api = vi.hoisted(() => ({
  shopeeConfigurada: vi.fn(),
  shopeeAbertaPara: vi.fn(),
  montarUrlAutorizacao: vi.fn(),
  trocarCodigoPorTokens: vi.fn(),
  lerLoja: vi.fn(),
}));
vi.mock("./shopeeApi", () => api);

import {
  alternarCuidaEstoqueShopee,
  desconectarShopee,
  finalizarConexaoShopee,
  iniciarConexaoShopee,
  statusConexaoShopee,
} from "./shopee.functions";

type Chamavel = (opts?: { data?: unknown; context?: unknown }) => Promise<unknown>;
const statusFn = statusConexaoShopee as unknown as Chamavel;
const iniciar = iniciarConexaoShopee as unknown as Chamavel;
const finalizar = finalizarConexaoShopee as unknown as Chamavel;
const alternar = alternarCuidaEstoqueShopee as unknown as Chamavel;
const desconectar = desconectarShopee as unknown as Chamavel;

const METODOS = ["select", "eq", "neq", "maybeSingle", "upsert", "update", "delete"] as const;
type Consulta = {
  [K in (typeof METODOS)[number]]: Mock<(...args: unknown[]) => Consulta>;
} & PromiseLike<unknown>;
function consulta(resultado: unknown): Consulta {
  const q = {} as Consulta;
  for (const m of METODOS) q[m] = vi.fn((..._args: unknown[]) => q);
  q.then = (res, rej) => Promise.resolve(resultado).then(res, rej);
  return q;
}

let filas: Record<string, unknown[]> = {};
let consultas: Record<string, Consulta[]> = {};
const responder = (tabela: string, ...r: unknown[]) => {
  filas[tabela] = [...(filas[tabela] ?? []), ...r];
};

const context = { userId: "u-1" };
const data = { code: "abc", state: "st-1", shopId: "99" };
const pendente = {
  id: "c-1",
  status: "pendente",
  state_pendente: "st-1",
  shop_id: null,
  loja_nome: null,
  ultimo_erro: null,
};
const tokens = {
  accessToken: "at",
  refreshToken: "rt",
  accessExpiraEm: "2026-12-22T16:00:00.000Z",
  refreshExpiraEm: "2027-01-21T12:00:00.000Z",
};
const pro = { data: { plano: "projete" } };

beforeEach(() => {
  filas = {};
  consultas = {};
  from.mockReset();
  from.mockImplementation((tabela: string) => {
    const q = consulta((filas[tabela] ?? []).shift() ?? { data: null, error: null });
    (consultas[tabela] ??= []).push(q);
    return q;
  });
  rpc.mockReset();
  rpc.mockResolvedValue({ error: null });
  registrarEventoSistema.mockReset();
  for (const fn of Object.values(api)) fn.mockReset();
  api.shopeeConfigurada.mockReturnValue(true);
  api.shopeeAbertaPara.mockReturnValue(true);
  api.trocarCodigoPorTokens.mockResolvedValue({ tokens, error: null });
  api.lerLoja.mockResolvedValue({ loja: { nome: "Loja Teste", regiao: "BR" }, error: null });
});

describe("status", () => {
  it("sem credenciais, some da tela", async () => {
    api.shopeeConfigurada.mockReturnValue(false);
    expect(await statusFn({ context })).toEqual({ configurado: false });
  });

  it("cliente fora da lista de teste não vê o cartão", async () => {
    api.shopeeAbertaPara.mockReturnValue(false);
    responder("canal_conexoes", { data: null });
    responder("profiles", pro);
    expect(await statusFn({ context })).toEqual({ configurado: false });
  });

  it("quem já tem loja ligada continua vendo, para desconectar", async () => {
    api.shopeeAbertaPara.mockReturnValue(false);
    responder("canal_conexoes", { data: { ...pendente, status: "conectada", loja_nome: "L" } });
    responder("profiles", pro);
    expect(await statusFn({ context })).toEqual({
      configurado: true,
      liberado: true,
      conectada: true,
      lojaNome: "L",
      erro: null,
      anunciosLigados: 0,
      cuidaEstoque: false,
    });
  });
});

describe("iniciar", () => {
  it("fechada ou sem Pro, não começa", async () => {
    api.shopeeAbertaPara.mockReturnValueOnce(false);
    expect(await iniciar({ context })).toMatchObject({ url: null });
    responder("profiles", { data: { plano: "controle" } });
    expect(await iniciar({ context })).toMatchObject({
      url: null,
      error: expect.stringContaining("Pro"),
    });
    expect(api.montarUrlAutorizacao).not.toHaveBeenCalled();
  });

  it("guarda o mesmo state que manda para a Shopee", async () => {
    responder("profiles", pro);
    api.montarUrlAutorizacao.mockResolvedValue({ url: "https://s", error: null });
    expect(await iniciar({ context })).toEqual({ url: "https://s", error: null });
    const gravado = consultas.canal_conexoes[1].upsert.mock.calls[0][0] as Record<string, unknown>;
    expect(gravado).toMatchObject({ user_id: "u-1", canal: "shopee", status: "pendente" });
    expect(api.montarUrlAutorizacao).toHaveBeenCalledWith(gravado.state_pendente);
  });

  it("já conectada não troca de loja por cima", async () => {
    responder("profiles", pro);
    responder("canal_conexoes", { data: { ...pendente, status: "conectada" } });
    expect(await iniciar({ context })).toMatchObject({ url: null });
  });
});

describe("finalizar", () => {
  it("state que não bate é recusado antes de trocar o code", async () => {
    responder("canal_conexoes", { data: { ...pendente, state_pendente: "outro" } });
    expect(await finalizar({ context, data })).toMatchObject({ ok: false });
    expect(api.trocarCodigoPorTokens).not.toHaveBeenCalled();
  });

  it("state já usado (null) também é recusado", async () => {
    responder("canal_conexoes", { data: { ...pendente, state_pendente: null } });
    expect(await finalizar({ context, data })).toMatchObject({ ok: false });
  });

  it("shop_id que não é número é barrado na entrada", async () => {
    await expect(finalizar({ context, data: { ...data, shopId: "9;x" } })).rejects.toThrow();
  });

  it("conecta: guarda tokens no cofre e a loja na conexão", async () => {
    responder("canal_conexoes", { data: pendente });
    responder("profiles", pro);
    expect(await finalizar({ context, data })).toEqual({
      ok: true,
      error: null,
      lojaNome: "Loja Teste",
    });
    expect(rpc).toHaveBeenCalledWith("canal_token_salvar", {
      p_conexao_id: "c-1",
      p_access: "at",
      p_refresh: "rt",
      p_access_expira: tokens.accessExpiraEm,
      p_refresh_expira: tokens.refreshExpiraEm,
    });
    const [, zeraState, , salva] = consultas.canal_conexoes;
    expect(zeraState.update).toHaveBeenCalledWith({ state_pendente: null });
    expect(salva.update.mock.calls[0][0]).toMatchObject({ status: "conectada", shop_id: "99" });
    expect(consultas.anuncio_vinculos).toBeUndefined();
  });

  it("loja já ligada em outra conta não entra e nada é salvo", async () => {
    responder("canal_conexoes", { data: pendente }, { error: null }, { data: { id: "c-2" } });
    responder("profiles", pro);
    expect(await finalizar({ context, data })).toMatchObject({
      ok: false,
      error: expect.stringContaining("outra conta"),
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("sem o nome da loja, conecta e registra a falha", async () => {
    api.lerLoja.mockResolvedValue({ loja: null, error: "x" });
    responder("canal_conexoes", { data: pendente });
    responder("profiles", pro);
    expect(await finalizar({ context, data })).toMatchObject({
      ok: true,
      lojaNome: "Loja da Shopee",
    });
    expect(registrarEventoSistema).toHaveBeenCalled();
  });

  it("voltou com outra loja: apaga as ligações da antiga", async () => {
    responder("canal_conexoes", { data: { ...pendente, shop_id: "55" } });
    responder("profiles", pro);
    await finalizar({ context, data });
    expect(consultas.anuncio_vinculos[0].delete).toHaveBeenCalled();
  });

  it("cofre falhou: não marca como conectada", async () => {
    rpc.mockResolvedValue({ error: { message: "x" } });
    responder("canal_conexoes", { data: pendente });
    responder("profiles", pro);
    expect(await finalizar({ context, data })).toMatchObject({ ok: false });
    expect(consultas.canal_conexoes).toHaveLength(3);
  });
});

describe("desconectar", () => {
  it("apaga só a conexão e os vínculos da Shopee dela", async () => {
    expect(await desconectar({ context })).toEqual({ ok: true, error: null });
    for (const t of ["canal_conexoes", "anuncio_vinculos"]) {
      expect(consultas[t][0].delete).toHaveBeenCalled();
      expect(consultas[t][0].eq.mock.calls).toEqual([
        ["user_id", "u-1"],
        ["canal", "shopee"],
      ]);
    }
  });

  it("banco falhou: avisa e mantém os vínculos", async () => {
    responder("canal_conexoes", { error: { message: "x" } });
    expect(await desconectar({ context })).toMatchObject({ ok: false });
    expect(consultas.anuncio_vinculos).toBeUndefined();
  });
});

describe("a Pólia cuida do estoque", () => {
  const conectada = { ...pendente, status: "conectada", shop_id: "99" };
  const ligar = { data: { ligar: true }, context };

  it("fora do Pro ou sem loja conectada, não liga", async () => {
    responder("profiles", { data: { plano: "controle" } });
    expect(await alternar(ligar)).toMatchObject({ ok: false });
    expect(consultas.canal_conexoes).toBeUndefined();
    responder("profiles", pro);
    responder("canal_conexoes", { data: pendente });
    expect(await alternar(ligar)).toMatchObject({ ok: false });
    expect(consultas.canal_conexoes).toHaveLength(1);
  });

  it("ligar grava e põe na fila cada variação ligada, uma vez só", async () => {
    responder("profiles", pro);
    responder("canal_conexoes", { data: conectada }, { error: null });
    responder("anuncio_vinculos", { data: [{ sku_id: "a" }, { sku_id: "b" }, { sku_id: "a" }] });
    rpc.mockResolvedValue({ error: null });
    expect(await alternar(ligar)).toEqual({ ok: true, error: null });
    expect(consultas.canal_conexoes[1].update.mock.calls[0][0]).toMatchObject({
      cuida_estoque: true,
    });
    expect(consultas.anuncio_vinculos[0].eq).toHaveBeenCalledWith("canal", "shopee");
    expect(rpc).toHaveBeenCalledWith("enfileirar_estoque_canal", { p_sku_ids: ["a", "b"] });
  });

  it("fila falhou: desliga de novo e avisa", async () => {
    responder("profiles", pro);
    responder("canal_conexoes", { data: conectada }, { error: null }, { error: null });
    responder("anuncio_vinculos", { data: [{ sku_id: "a" }] });
    rpc.mockResolvedValue({ error: { message: "x" } });
    expect(await alternar(ligar)).toMatchObject({ ok: false });
    expect(consultas.canal_conexoes[2].update.mock.calls[0][0]).toMatchObject({
      cuida_estoque: false,
    });
  });

  it("desligar funciona mesmo sem Pro e não enfileira", async () => {
    rpc.mockClear();
    responder("canal_conexoes", { data: conectada }, { error: null });
    expect(await alternar({ data: { ligar: false }, context })).toEqual({ ok: true, error: null });
    expect(rpc).not.toHaveBeenCalled();
  });
});
