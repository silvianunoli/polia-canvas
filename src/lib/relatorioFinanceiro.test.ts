import { describe, expect, it } from "vitest";
import {
  erroDoPeriodo,
  inicioDoHistorico,
  lancamentosDoPeriodo,
  nomeDoArquivo,
  opcoesDeMes,
  opcoesDeSemana,
  totaisDoRelatorio,
} from "./relatorioFinanceiro";

const HOJE = "2026-12-14"; // segunda-feira

const l = (id: string, tipo: string, valor: number, data: string) => ({
  id,
  tipo,
  valor,
  data,
  descricao: null,
  categoria: null,
});

describe("opções de período", () => {
  it("oferece 12 meses, do atual ao mais antigo", () => {
    const meses = opcoesDeMes(HOJE);
    expect(meses).toHaveLength(12);
    expect(meses[0]).toEqual({ valor: "2026-12", rotulo: "dezembro de 2026" });
    expect(meses[11].valor).toBe("2026-01");
    expect(inicioDoHistorico("2027-03-31")).toBe("2026-04-01");
  });

  it("monta semanas de segunda a domingo até o começo do histórico", () => {
    const semanas = opcoesDeSemana(HOJE);
    expect(semanas[0]).toMatchObject({ de: "2026-12-14", ate: "2026-12-20" });
    expect(semanas[1]).toMatchObject({ de: "2026-12-07", ate: "2026-12-13" });
    expect(semanas.at(-1)).toMatchObject({ de: "2025-12-29", ate: "2026-01-04" });
  });

  it("domingo pertence à semana que começou na segunda anterior", () => {
    expect(opcoesDeSemana("2026-12-13")[0]).toMatchObject({ de: "2026-12-07", ate: "2026-12-13" });
  });
});

describe("erroDoPeriodo", () => {
  it("aceita um intervalo dentro dos 12 meses", () => {
    expect(erroDoPeriodo({ de: "2026-01-01", ate: HOJE }, HOJE)).toBeNull();
    expect(erroDoPeriodo({ de: HOJE, ate: HOJE }, HOJE)).toBeNull();
  });

  it("recusa data faltando, invertida, antiga demais ou no futuro", () => {
    expect(erroDoPeriodo({ de: "", ate: HOJE }, HOJE)).toMatch("Escolha");
    expect(erroDoPeriodo({ de: HOJE, ate: "2026-12-01" }, HOJE)).toMatch("antes");
    expect(erroDoPeriodo({ de: "2025-12-31", ate: HOJE }, HOJE)).toMatch("01/01/2026");
    expect(erroDoPeriodo({ de: HOJE, ate: "2026-12-15" }, HOJE)).toMatch("até hoje");
  });
});

describe("lançamentos do relatório", () => {
  const todos = [
    l("a", "entrada", 0.1, "2026-12-07"),
    l("b", "entrada", 0.2, "2026-12-13"),
    l("c", "saida", 50, "2026-12-10"),
    l("fora", "entrada", 999, "2026-12-14"),
  ];
  const semana = { de: "2026-12-07", ate: "2026-12-13" };
  const ids = (tipo: "tudo" | "entrada" | "saida") =>
    lancamentosDoPeriodo(todos, semana, tipo).map((x) => x.id);

  it("inclui as duas pontas e separa por tipo", () => {
    expect(ids("tudo")).toEqual(["a", "b", "c"]);
    expect(ids("entrada")).toEqual(["a", "b"]);
    expect(ids("saida")).toEqual(["c"]);
  });

  it("soma em centavos", () => {
    expect(totaisDoRelatorio(lancamentosDoPeriodo(todos, semana, "tudo"))).toEqual({
      entradas: { quantidade: 2, total: 0.3 },
      saidas: { quantidade: 1, total: 50 },
    });
  });

  it("dá nome ao arquivo com o tipo e as datas", () => {
    expect(nomeDoArquivo(semana, "saida")).toBe("relatorio-saidas-2026-12-07-a-2026-12-13.csv");
  });
});
