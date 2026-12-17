import { useMemo, useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { BTN_ACAO, BTN_MIUDO_ACAO } from "@/lib/botoes";
import { formatarReais } from "@/lib/formatarReais";
import { baixarCsv, gerarCsv } from "@/lib/csv";
import { track } from "@/lib/analytics";
import {
  CABECALHO_PLANILHA,
  limitesDoMesISO,
  linhasDosLancamentos,
  type LancamentoDoFechamento,
} from "@/lib/fechamentoDoMes";
import {
  dataBr,
  erroDoPeriodo,
  inicioDoHistorico,
  lancamentosDoPeriodo,
  nomeDoArquivo,
  opcoesDeMes,
  opcoesDeSemana,
  totaisDoRelatorio,
  type Periodo,
  type TipoRelatorio,
} from "@/lib/relatorioFinanceiro";
import { useExtrasDoPeriodo } from "./fechamentoDados";

type LancamentoComOrigem = LancamentoDoFechamento & { id_externo?: string | null };
type ModoPeriodo = "semana" | "mes" | "doze_meses" | "datas";

const TIPOS: { id: TipoRelatorio; rotulo: string }[] = [
  { id: "tudo", rotulo: "Entradas e saídas" },
  { id: "entrada", rotulo: "Só entradas" },
  { id: "saida", rotulo: "Só saídas" },
];

const MODOS: { id: ModoPeriodo; rotulo: string }[] = [
  { id: "semana", rotulo: "Semana" },
  { id: "mes", rotulo: "Mês" },
  { id: "doze_meses", rotulo: "Últimos 12 meses" },
  { id: "datas", rotulo: "Escolher datas" },
];

const fmt = (v: number) => formatarReais(v, { sempreCentavos: true });
const contar = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

const CLASSE_CAMPO =
  "min-h-11 w-full rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-[14px] text-[var(--ink)] focus:border-[var(--secondary-text)] focus:outline-none";
const CLASSE_ROTULO = "mb-1 block text-[12px] text-[var(--muted)]";

export function RelatorioModal({
  userId,
  hoje,
  mesInicial,
  lancamentos,
  onClose,
}: {
  userId: string;
  hoje: string;
  /** "AAAA-MM" escolhido no topo do Financeiro. */
  mesInicial: string;
  lancamentos: readonly LancamentoComOrigem[];
  onClose: () => void;
}) {
  const meses = useMemo(() => opcoesDeMes(hoje), [hoje]);
  const semanas = useMemo(() => opcoesDeSemana(hoje), [hoje]);

  const [tipo, setTipo] = useState<TipoRelatorio>("tudo");
  const [modo, setModo] = useState<ModoPeriodo>("mes");
  const [mes, setMes] = useState(() =>
    meses.some((m) => m.valor === mesInicial) ? mesInicial : meses[0].valor,
  );
  const [semana, setSemana] = useState(semanas[0].de);
  const [datas, setDatas] = useState<Periodo>({ de: `${hoje.slice(0, 7)}-01`, ate: hoje });

  const periodo = useMemo<Periodo>(() => {
    if (modo === "mes") return limitesDoMesISO(mes);
    if (modo === "semana") return semanas.find((s) => s.de === semana) ?? semanas[0];
    if (modo === "doze_meses") return { de: inicioDoHistorico(hoje), ate: hoje };
    return datas;
  }, [modo, mes, semana, datas, semanas, hoje]);

  const erroDasDatas = modo === "datas" ? erroDoPeriodo(periodo, hoje) : null;

  const escolhidos = useMemo(
    () => (erroDasDatas ? [] : lancamentosDoPeriodo(lancamentos, periodo, tipo)),
    [erroDasDatas, lancamentos, periodo, tipo],
  );
  const totais = useMemo(() => totaisDoRelatorio(escolhidos), [escolhidos]);
  const idsDeVenda = useMemo(
    () => escolhidos.filter((l) => l.id_externo?.startsWith("venda:")).map((l) => l.id),
    [escolhidos],
  );
  const assinatura = useMemo(() => escolhidos.map((l) => l.id).join(","), [escolhidos]);
  // Sem lançamento não há o que complementar: a leitura fica desligada.
  const temLinhas = escolhidos.length > 0;
  const extras = useExtrasDoPeriodo(
    userId,
    temLinhas ? periodo.de : "",
    temLinhas ? periodo.ate : "",
    idsDeVenda,
    assinatura,
  );

  const baixar = () => {
    if (!extras.data || !temLinhas) return;
    baixarCsv(
      nomeDoArquivo(periodo, tipo),
      gerarCsv(CABECALHO_PLANILHA, linhasDosLancamentos(escolhidos, extras.data)),
    );
    track("relatorio_financeiro_baixado", { tipo, periodo: modo, linhas: escolhidos.length });
  };

  const chip = (ativo: boolean) =>
    `${BTN_MIUDO_ACAO} ${ativo ? "!bg-[var(--secondary)]" : "bg-white"}`;

  return (
    <Modal
      open
      onOpenChange={(aberto) => {
        if (!aberto) onClose();
      }}
      title="Baixar relatório"
      description="Uma planilha que abre no Excel, com os lançamentos dos últimos 12 meses."
    >
      <fieldset>
        <legend className={CLASSE_ROTULO}>O que entra</legend>
        <div className="flex flex-wrap gap-2">
          {TIPOS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTipo(t.id)}
              aria-pressed={tipo === t.id}
              className={chip(tipo === t.id)}
            >
              {t.rotulo}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset className="mt-4">
        <legend className={CLASSE_ROTULO}>Período</legend>
        <div className="flex flex-wrap gap-2">
          {MODOS.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setModo(m.id)}
              aria-pressed={modo === m.id}
              className={chip(modo === m.id)}
            >
              {m.rotulo}
            </button>
          ))}
        </div>
      </fieldset>

      {modo === "semana" && (
        <label className="mt-3 block">
          <span className={CLASSE_ROTULO}>Qual semana (segunda a domingo)</span>
          <select
            value={semana}
            onChange={(e) => setSemana(e.target.value)}
            className={CLASSE_CAMPO}
          >
            {semanas.map((s) => (
              <option key={s.de} value={s.de}>
                {s.rotulo}
              </option>
            ))}
          </select>
        </label>
      )}

      {modo === "mes" && (
        <label className="mt-3 block">
          <span className={CLASSE_ROTULO}>Qual mês</span>
          <select value={mes} onChange={(e) => setMes(e.target.value)} className={CLASSE_CAMPO}>
            {meses.map((m) => (
              <option key={m.valor} value={m.valor}>
                {m.rotulo}
              </option>
            ))}
          </select>
        </label>
      )}

      {modo === "datas" && (
        <div className="mt-3 grid grid-cols-2 gap-3">
          {(["de", "ate"] as const).map((ponta) => (
            <label key={ponta} className="block">
              <span className={CLASSE_ROTULO}>{ponta === "de" ? "De" : "Até"}</span>
              <input
                type="date"
                value={datas[ponta]}
                min={inicioDoHistorico(hoje)}
                max={hoje}
                onChange={(e) => setDatas((atual) => ({ ...atual, [ponta]: e.target.value }))}
                className={CLASSE_CAMPO}
              />
            </label>
          ))}
        </div>
      )}

      <div className="mt-4 text-[13px] text-[var(--ink-soft)]" aria-live="polite">
        {erroDasDatas ? (
          <p className="text-[var(--danger)]">{erroDasDatas}</p>
        ) : (
          <>
            <p className="text-[var(--muted)]">
              De {dataBr(periodo.de)} a {dataBr(periodo.ate)}
            </p>
            {!temLinhas ? (
              <p className="mt-1">Nenhum lançamento desse tipo no período.</p>
            ) : (
              <>
                {tipo !== "saida" && (
                  <p className="mt-1 tabular-nums">
                    {contar(totais.entradas.quantidade, "entrada", "entradas")}:{" "}
                    {fmt(totais.entradas.total)}
                  </p>
                )}
                {tipo !== "entrada" && (
                  <p className="mt-1 tabular-nums">
                    {contar(totais.saidas.quantidade, "saída", "saídas")}:{" "}
                    {fmt(totais.saidas.total)}
                  </p>
                )}
              </>
            )}
          </>
        )}
      </div>

      {temLinhas && extras.isError && (
        <div role="alert" className="mt-3 text-[13px] text-[var(--danger)]">
          <p>A Pólia One não conseguiu montar o relatório agora. Nada foi perdido.</p>
          <button
            type="button"
            onClick={() => void extras.refetch()}
            className="inline-flex min-h-11 items-center font-medium underline"
          >
            Tentar de novo
          </button>
        </div>
      )}

      <button
        type="button"
        onClick={baixar}
        disabled={!temLinhas || !extras.data}
        className={`${BTN_ACAO} mt-5 w-full`}
      >
        {temLinhas && extras.isLoading ? "Montando…" : "Baixar planilha"}
      </button>
    </Modal>
  );
}
