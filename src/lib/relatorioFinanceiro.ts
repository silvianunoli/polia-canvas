// Relatório do Financeiro por período (14/12/2026, pedido da Sil): além da
// planilha do mês, semana, datas escolhidas ou os últimos 12 meses, com
// entradas, saídas ou as duas. Puro: datas sempre em "AAAA-MM-DD", contadas em
// UTC pra não pular dia por fuso.

import type { LancamentoDoFechamento } from "@/lib/fechamentoDoMes";

export type TipoRelatorio = "tudo" | "entrada" | "saida";

export interface Periodo {
  de: string;
  ate: string;
}

const MESES_DE_HISTORICO = 12;

const iso = (d: Date) => d.toISOString().slice(0, 10);
export const dataBr = (data: string) => data.split("-").reverse().join("/");

function partes(data: string): [number, number, number] {
  const [a, m, d] = data.split("-").map(Number);
  return [a, m, d];
}

/** Primeiro dia do mês mais antigo dos últimos 12 (o de hoje conta como um). */
export function inicioDoHistorico(hoje: string): string {
  const [a, m] = partes(hoje);
  return iso(new Date(Date.UTC(a, m - MESES_DE_HISTORICO, 1)));
}

/** Os últimos 12 meses, do atual pro mais antigo ("2026-12", "dezembro de 2026"). */
export function opcoesDeMes(hoje: string): { valor: string; rotulo: string }[] {
  const [a, m] = partes(hoje);
  return Array.from({ length: MESES_DE_HISTORICO }, (_, i) => {
    const d = new Date(Date.UTC(a, m - 1 - i, 1));
    return {
      valor: iso(d).slice(0, 7),
      rotulo: d.toLocaleDateString("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" }),
    };
  });
}

/** Semanas de segunda a domingo, da atual até a que encosta no começo do histórico. */
export function opcoesDeSemana(hoje: string): (Periodo & { rotulo: string })[] {
  const [a, m, d] = partes(hoje);
  const diasDesdeSegunda = (new Date(Date.UTC(a, m - 1, d)).getUTCDay() + 6) % 7;
  const inicio = inicioDoHistorico(hoje);
  const semanas: (Periodo & { rotulo: string })[] = [];
  for (let i = 0; ; i++) {
    const segunda = d - diasDesdeSegunda - 7 * i;
    const de = iso(new Date(Date.UTC(a, m - 1, segunda)));
    const ate = iso(new Date(Date.UTC(a, m - 1, segunda + 6)));
    if (ate < inicio) return semanas;
    const rotulo = `${dataBr(de).slice(0, 5)} a ${dataBr(ate)}`;
    semanas.push({ de, ate, rotulo: i === 0 ? `Esta semana (${rotulo})` : rotulo });
  }
}

/** O que falta pra datas digitadas valerem, ou null quando estão certas. */
export function erroDoPeriodo({ de, ate }: Periodo, hoje: string): string | null {
  if (!de || !ate) return "Escolha a data inicial e a final.";
  if (de > ate) return "A data inicial precisa vir antes da final.";
  const inicio = inicioDoHistorico(hoje);
  if (de < inicio) return `O relatório vai até 12 meses atrás, a partir de ${dataBr(inicio)}.`;
  if (ate > hoje) return "A data final vai até hoje.";
  return null;
}

export function lancamentosDoPeriodo<T extends LancamentoDoFechamento>(
  lancamentos: readonly T[],
  { de, ate }: Periodo,
  tipo: TipoRelatorio,
): T[] {
  return lancamentos.filter(
    (l) =>
      l.data >= de &&
      l.data <= ate &&
      (tipo === "tudo" ? l.tipo === "entrada" || l.tipo === "saida" : l.tipo === tipo),
  );
}

export function totaisDoRelatorio(lancamentos: readonly LancamentoDoFechamento[]) {
  const somar = (tipo: string) => {
    const doTipo = lancamentos.filter((l) => l.tipo === tipo);
    const centavos = doTipo.reduce((s, l) => s + Math.round(Number(l.valor) * 100), 0);
    return { quantidade: doTipo.length, total: centavos / 100 };
  };
  return { entradas: somar("entrada"), saidas: somar("saida") };
}

const NOME_DO_TIPO: Record<TipoRelatorio, string> = {
  tudo: "entradas-e-saidas",
  entrada: "entradas",
  saida: "saidas",
};

export function nomeDoArquivo({ de, ate }: Periodo, tipo: TipoRelatorio): string {
  return `relatorio-${NOME_DO_TIPO[tipo]}-${de}-a-${ate}.csv`;
}
