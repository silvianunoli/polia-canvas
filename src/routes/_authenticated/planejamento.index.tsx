import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useSupabaseSession } from "@/hooks/useSupabaseSession";
import { PaginaLogada } from "@/components/layout/PaginaLogada";
import {
  CAMPO_LABEL,
  MODULOS,
  TOTAL_MODULOS,
  acessoDaFerramenta,
  ferramentaDe,
  moduloAtualDe,
  moduloCompleto as moduloCompletoDe,
  moduloLiberado,
  secoesDoModulo,
} from "@/lib/planejamento";
import { MODULO_ICONE } from "@/components/planejamento/modulosVisual";
import { LinkInterno } from "@/components/ui/LinkInterno";
import { BTN_ACAO, BTN_MIUDO } from "@/lib/botoes";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { useUserMeta } from "@/hooks/useUserMeta";
import { BlockError } from "@/components/ui/BlockError";
import { Lock } from "lucide-react";
import { hrefUpgrade, recursoLiberado, tiersPagos, tierPagoDaRota } from "@/lib/planos";
import { sobraDoProduto, type CalculadoraBreakdown } from "@/lib/precificacao.functions";
import { fmt } from "@/components/produtos/tipos";
import { TITULO_META_DO_MES } from "@/lib/metaDoMes";
import { intervaloDoMes, lerTodasAsPaginas } from "@/lib/leituraPaginada";
import { hojeISO, mesAnoDe } from "@/lib/data.functions";

export const Route = createFileRoute("/_authenticated/planejamento/")({
  head: () => ({
    meta: [
      { title: "Planejamento · Pólia One" },
      {
        name: "description",
        content: "A base do negócio num documento vivo, que vira preço, lucro e meta.",
      },
    ],
  }),
  component: PlanejamentoPage,
});

interface SecaoRow {
  secao: string;
  concluido: boolean;
}
interface CampoRow {
  campo: string;
  valor: string | null;
}
interface ProdutoRow {
  nome: string;
  tipo: string;
  canal: string | null;
  preco_venda: number;
  preco_custo: number | null;
  calculadora_breakdown: CalculadoraBreakdown | null;
}
interface MetaRow {
  titulo: string;
  valor_atual: number;
  valor_alvo: number | null;
  formato: string;
}
interface LancRow {
  tipo: string;
  valor: number;
  data: string;
}

const TIPO_LABEL: Record<string, string> = {
  fisico: "Produto físico",
  digital: "Produto digital",
  servico: "Serviço",
};

// Extrai o primeiro número de um texto livre em pt-BR ("10 vendas" → 10,
// "R$ 2.500" → 2500). Usado só pra posicionar marcas num gráfico — não pra
// gravar dado, então o parse é best-effort.
function numeroDe(texto: string): number {
  const m = texto.match(/[\d.,]+/);
  if (!m) return 0;
  let s = m[0];
  const temVirgula = s.includes(",");
  const temPonto = s.includes(".");
  if (temVirgula && temPonto) {
    s =
      s.lastIndexOf(",") > s.lastIndexOf(".")
        ? s.replace(/\./g, "").replace(",", ".")
        : s.replace(/,/g, "");
  } else if (temVirgula) {
    s = s.replace(",", ".");
  } else if (temPonto) {
    const partes = s.split(".");
    if (partes.length === 2 && partes[1].length === 3) s = partes.join("");
  }
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : 0;
}

// ── Curadoria do output por módulo: cada bloco é um pedaço bespoke do
// documento (bento de cards, ou um dos widgets especiais por módulo). ──
type CardBento = { c: string; tom?: "pink" };
type Bloco =
  | { t: "destaque"; c: string }
  | { t: "bento"; cards: CardBento[] }
  | { t: "produtos" }
  | { t: "metaTrack" }
  | { t: "canais" }
  | { t: "metasAtivas" }
  | { t: "timeline" }
  | { t: "primeiraAcao" };

const GRID_COLS_SM: Record<number, string> = { 1: "", 2: "sm:grid-cols-2", 3: "sm:grid-cols-3" };

const LAYOUT: Record<number, Bloco[]> = {
  1: [
    { t: "destaque", c: "marca.proposito" },
    {
      t: "bento",
      cards: [
        { c: "marca.missao" },
        { c: "marca.visao" },
        { c: "marca.personalidade", tom: "pink" },
        { c: "marca.tom", tom: "pink" },
        { c: "marca.valores" },
      ],
    },
  ],
  2: [
    { t: "destaque", c: "mercado.posicionamento" },
    {
      t: "bento",
      cards: [
        { c: "mercado.perfil_cliente" },
        { c: "mercado.concorrentes" },
        { c: "mercado.dores" },
        { c: "mercado.sonhos" },
        { c: "mercado.gatilhos" },
        { c: "mercado.objecoes" },
      ],
    },
  ],
  3: [
    { t: "destaque", c: "marca.frase_valor" },
    { t: "produtos" },
    {
      t: "bento",
      cards: [{ c: "produto.transformacao" }, { c: "marca.fronteiras" }],
    },
  ],
  4: [
    { t: "metaTrack" },
    {
      t: "bento",
      // Desde 05/10/2026 o módulo 4 é só número: custo por venda, preço e
      // mercado saíram (o preço de cada produto mora na Calculadora).
      cards: [{ c: "financeiro.meta_mensal" }, { c: "financeiro.custo_fixo" }],
    },
  ],
  5: [
    { t: "destaque", c: "caderno.bio" },
    { t: "canais" },
    {
      t: "bento",
      cards: [
        { c: "caderno.voz" },
        { c: "caderno.jornada_cliente" },
        { c: "caderno.anti_exemplos" },
        { c: "caderno.link" },
      ],
    },
  ],
  6: [
    { t: "destaque", c: "metas.visao_1ano" },
    { t: "metasAtivas" },
    { t: "timeline" },
    { t: "primeiraAcao" },
    {
      t: "bento",
      cards: [
        { c: "metas.metricas" },
        { c: "metas.frequencia" },
        { c: "metas.acoes" },
        { c: "metas.cortes" },
      ],
    },
  ],
};

function camposDoLayout(n: number): string[] {
  const out: string[] = [];
  for (const b of LAYOUT[n] ?? []) {
    if (b.t === "destaque") out.push(b.c);
    else if (b.t === "bento") out.push(...b.cards.map((c) => c.c));
    else if (b.t === "produtos") out.push("produto.lista");
    else if (b.t === "metaTrack")
      out.push("financeiro.meta_minima", "financeiro.meta_boa", "financeiro.meta_celebracao");
    else if (b.t === "canais") out.push("caderno.canais", "caderno.canal_principal");
    else if (b.t === "timeline")
      out.push("metas.meta_trimestre", "metas.meta_semestre", "metas.visao_3anos");
    else if (b.t === "primeiraAcao") out.push("metas.proxima_acao", "metas.data_proxima_acao");
  }
  return out;
}

// ── Hooks / helpers de motion ──
function useEntrada() {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const r = requestAnimationFrame(() => setShown(true));
    return () => cancelAnimationFrame(r);
  }, []);
  return shown;
}

function FadeIn({ children }: { children: ReactNode }) {
  const reduce = usePrefersReducedMotion();
  const shown = useEntrada();
  if (reduce) return <div>{children}</div>;
  return (
    <div
      style={{
        opacity: shown ? 1 : 0,
        transform: shown ? "translateY(0)" : "translateY(10px)",
        transition:
          "opacity 220ms cubic-bezier(0.22,1,0.36,1), transform 220ms cubic-bezier(0.22,1,0.36,1)",
      }}
    >
      {children}
    </div>
  );
}

function Reveal({ children, className }: { children: ReactNode; className?: string }) {
  const reduce = usePrefersReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (reduce) {
      setShown(true);
      return;
    }
    const el = ref.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setShown(true);
          obs.disconnect();
        }
      },
      { threshold: 0.15 },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [reduce]);
  return (
    <div
      ref={ref}
      className={className}
      style={
        reduce
          ? undefined
          : {
              opacity: shown ? 1 : 0,
              transform: shown ? "none" : "translateY(12px)",
              transition:
                "opacity 240ms cubic-bezier(0.22,1,0.36,1), transform 240ms cubic-bezier(0.22,1,0.36,1)",
            }
      }
    >
      {children}
    </div>
  );
}

function PlanejamentoPage() {
  const { user } = useSupabaseSession();
  const userId = user?.id;
  const navigate = useNavigate();

  const dadosQuery = useQuery({
    queryKey: ["planejamento-mapa", userId],
    enabled: !!userId,
    queryFn: async () => {
      // Só as entradas do mês corrente, lidas inteiras (QA-24): sem filtro, o
      // PostgREST corta em 1.000 linhas e a receita do mês saía errada sem aviso.
      // Mês no fuso do navegador, o mesmo que o Painel usa.
      const { ano, mes } = mesAnoDe(hojeISO());
      const mesCorrente = intervaloDoMes(ano, mes);
      const [profileRes, secoesRes, camposRes, produtosRes, metasRes, lancRes] = await Promise.all([
        supabase
          .from("profiles")
          .select("full_name, business_name, streak")
          .eq("id", userId!)
          .maybeSingle(),
        supabase
          .from("planejamento_secoes" as never)
          .select("secao, concluido")
          .eq("user_id", userId!),
        supabase
          .from("planejamento_campos" as never)
          .select("campo, valor")
          .eq("user_id", userId!),
        supabase
          .from("produtos")
          .select("nome, tipo, canal, preco_venda, preco_custo, calculadora_breakdown")
          .eq("user_id", userId!)
          .eq("arquivado", false),
        supabase
          .from("metas")
          .select("titulo, valor_atual, valor_alvo, formato")
          .eq("user_id", userId!)
          .eq("status", "ativa"),
        lerTodasAsPaginas<LancRow>((de, ate) =>
          supabase
            .from("lancamentos")
            .select("id, tipo, valor, data")
            .eq("user_id", userId!)
            .eq("tipo", "entrada")
            .gte("data", mesCorrente.inicio)
            .lt("data", mesCorrente.fimExclusivo)
            .order("data", { ascending: true })
            .order("id", { ascending: true })
            .range(de, ate)
            .then((r) => ({ data: r.data as unknown as LancRow[] | null, error: r.error })),
        ).then(
          (data) => ({ data, error: null as unknown }),
          (error: unknown) => ({ data: null, error }),
        ),
      ]);
      // Leitura que falha não pode virar "Começar o Módulo 1" pra quem já
      // preencheu, nem R$ 0 na meta: lança e a tela mostra o erro.
      const falha = [profileRes, secoesRes, camposRes, produtosRes, metasRes, lancRes].find(
        (r) => (r as { error: unknown }).error,
      );
      if (falha) throw (falha as { error: unknown }).error;
      return {
        profile: profileRes.data as {
          full_name: string | null;
          business_name: string | null;
          streak: number | null;
        } | null,
        secoes: ((secoesRes as unknown as { data: SecaoRow[] | null }).data ?? []) as SecaoRow[],
        campos: ((camposRes as unknown as { data: CampoRow[] | null }).data ?? []) as CampoRow[],
        produtos: (produtosRes.data ?? []) as unknown as ProdutoRow[],
        metas: (metasRes.data ?? []) as unknown as MetaRow[],
        lancamentos: (lancRes.data ?? []) as unknown as LancRow[],
      };
    },
  });

  const profile = dadosQuery.data?.profile;
  const businessName = profile?.business_name?.trim() || "";
  const produtos = dadosQuery.data?.produtos ?? [];
  const meta = useUserMeta();

  // Receita do mês corrente (calculado no cliente pra não divergir na hidratação SSR).
  const [clientReady, setClientReady] = useState(false);
  useEffect(() => setClientReady(true), []);
  const receitaMes = useMemo(() => {
    if (!clientReady) return 0;
    const agora = new Date();
    // lancamentos.data é coluna DATE ("YYYY-MM-DD"). Comparar por prefixo, não via new Date():
    // "2026-07-01" viraria UTC meia-noite e em GMT-3 cairia no mês anterior, fazendo a venda
    // do dia 1º sumir da receita. Ver financeiro.tsx (mesAnoDe).
    const prefixoMes = `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, "0")}`;
    let receita = 0;
    for (const l of dadosQuery.data?.lancamentos ?? []) {
      if (l.tipo !== "entrada") continue;
      if (l.data?.startsWith(prefixoMes)) receita += Number(l.valor);
    }
    return receita;
  }, [dadosQuery.data?.lancamentos, clientReady]);

  // A Meta do mês anda pelas entradas do mês, como no Painel e no Financeiro.
  // O valor_atual gravado na linha é digitado (ou velho), e a mesma meta
  // aparecia com progresso diferente em cada tela.
  const metasAtivas = useMemo(
    () =>
      (dadosQuery.data?.metas ?? [])
        .slice(0, 3)
        .map((m) => (m.titulo === TITULO_META_DO_MES ? { ...m, valor_atual: receitaMes } : m)),
    [dadosQuery.data?.metas, receitaMes],
  );

  const concluidas = useMemo(
    () => new Set((dadosQuery.data?.secoes ?? []).filter((s) => s.concluido).map((s) => s.secao)),
    [dadosQuery.data?.secoes],
  );
  const valorDe = useMemo(() => {
    const m = new Map<string, string>();
    for (const c of dadosQuery.data?.campos ?? [])
      if (c.valor && c.valor.trim()) m.set(c.campo, c.valor);
    return m;
  }, [dadosQuery.data?.campos]);

  // QA-21: a regra mora em src/lib/planejamento.ts e é a mesma que a rota do
  // módulo usa pra trancar quem digita /planejamento/modulo/N na barra.
  const moduloCompleto = (n: number) => moduloCompletoDe(n, concluidas);
  const moduloAtual = useMemo(() => moduloAtualDe(concluidas), [concluidas]);
  const concluidosCount = MODULOS.filter((m) => moduloCompleto(m.n)).length;
  const secoesFeitasModuloAtual = useMemo(() => {
    if (moduloAtual > TOTAL_MODULOS) return 0;
    return secoesDoModulo(moduloAtual).filter((s) => concluidas.has(s.id)).length;
  }, [moduloAtual, concluidas]);

  // Scroll spy.
  const [activeMod, setActiveMod] = useState<number | null>(null);
  useEffect(() => {
    if (typeof window === "undefined") return;
    const els = MODULOS.map((m) => document.getElementById(`modulo-${m.n}`)).filter(
      (el): el is HTMLElement => !!el,
    );
    if (els.length === 0) return;
    const obs = new IntersectionObserver(
      (entries) => {
        const vis = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (vis[0]) setActiveMod(Number(vis[0].target.id.split("-")[1]));
      },
      { rootMargin: "-25% 0px -65% 0px" },
    );
    els.forEach((el) => obs.observe(el));
    return () => obs.disconnect();
  }, [dadosQuery.data]);

  // `search` explícito: a rota do módulo declara `secao` no validateSearch, e o
  // TanStack exige a chave mesmo quando o valor é opcional.
  const irParaModulo = (n: number) =>
    navigate({
      to: "/planejamento/modulo/$n",
      params: { n: String(n) },
      search: { secao: undefined },
    });

  const onClickChip = (n: number) => {
    if (moduloCompleto(n)) {
      // Módulo concluído sem nenhuma resposta preenchida não tem trecho no
      // documento pra rolar: aí o clique abre o módulo pra preencher, em vez
      // de não fazer nada.
      const trecho = document.getElementById(`modulo-${n}`);
      if (trecho) trecho.scrollIntoView({ behavior: "smooth", block: "start" });
      else irParaModulo(n);
    } else if (n === moduloAtual) {
      irParaModulo(n);
    }
  };

  const val = (c: string) => valorDe.get(c);

  return (
    <PaginaLogada
      // Larga: o Documento é um bento de cartões, não prosa corrida. A medida
      // do bloco de destaque acompanha o container (ver `max-w-[64ch]` em
      // BlocoDestaque) — quando ela ficou travada em 46ch com o container em
      // 1.120px, sobravam ~365px vazios à direita e o bloco parecia
      // diagramação errada.
      largura="larga"
      eyebrow="Planejamento"
      titulo={businessName || "A base do seu negócio."}
    >
      {dadosQuery.isError ? (
        <div role="alert">
          <BlockError
            message="A Pólia One não conseguiu abrir o seu Planejamento agora. Nada foi perdido, é só a leitura que falhou."
            onRetry={() => void dadosQuery.refetch()}
          />
        </div>
      ) : !dadosQuery.isSuccess ? (
        // Sem isto, enquanto carregava a tela dizia "Começar o Módulo 1" pra
        // quem já tinha preenchido tudo.
        <div className="space-y-4" aria-busy="true" aria-label="Carregando o Planejamento">
          {[24, 56, 200].map((h) => (
            <div
              key={h}
              className="animate-pulse rounded-xl border border-[var(--line)] bg-white motion-reduce:animate-none"
              style={{ height: h }}
            />
          ))}
        </div>
      ) : (
        <div>
          <div className="mb-8">
            <div>
              {/* Progresso global: sem isso, a única forma de saber quanto falta
                era somar os chips com o olho. */}
              <div className="flex max-w-[280px] items-center gap-3">
                <div
                  className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--line)]"
                  role="progressbar"
                  aria-valuenow={concluidosCount}
                  aria-valuemin={0}
                  aria-valuemax={TOTAL_MODULOS}
                  aria-label={`${concluidosCount} de ${TOTAL_MODULOS} módulos concluídos`}
                >
                  <span
                    className="block h-full w-full origin-left rounded-full bg-[var(--secondary)] transition-transform duration-200 motion-reduce:transition-none"
                    style={{ transform: `scaleX(${concluidosCount / TOTAL_MODULOS})` }}
                  />
                </div>
                <span className="shrink-0 text-[13px] text-[var(--ink-soft)]">
                  {concluidosCount} de {TOTAL_MODULOS}
                </span>
              </div>

              {/* A ação principal da tela. Antes ela não existia: continuar era
                rolar até o módulo atual, embaixo dos já concluídos. */}
              {moduloAtual <= TOTAL_MODULOS && (
                <button
                  type="button"
                  onClick={() => irParaModulo(moduloAtual)}
                  className={`${BTN_ACAO} mt-4`}
                >
                  {secoesFeitasModuloAtual > 0 ? "Continuar" : "Começar"} o Módulo {moduloAtual}
                  <span aria-hidden="true">→</span>
                </button>
              )}
            </div>
          </div>

          <FadeIn key="documento">
            {/* Faixa dos 6 módulos. Fica sticky e sangra pras laterais com
                margem negativa, pra borda e fundo cobrirem o container inteiro
                enquanto o conteúdo passa por baixo. */}
            <div className="sticky top-14 z-10 -mx-6 border-y border-[var(--line)] bg-[var(--bg)] px-6 md:-mx-10 md:top-0 md:px-10">
              <div className="py-3">
                <div className="flex gap-3 overflow-x-auto md:justify-between md:gap-2">
                  {MODULOS.map((m) => {
                    const secoes = secoesDoModulo(m.n);
                    const feitas = secoes.filter((s) => concluidas.has(s.id)).length;
                    const completo = moduloCompleto(m.n);
                    const atual = m.n === moduloAtual;
                    const emAndamento = atual && feitas > 0;
                    const clicavel = moduloLiberado(m.n, concluidas);
                    const bloqueado = !clicavel;
                    const Icone = MODULO_ICONE[m.n];
                    return (
                      <button
                        key={m.n}
                        type="button"
                        onClick={() => onClickChip(m.n)}
                        disabled={!clicavel}
                        title={bloqueado ? `Abre depois do Módulo ${m.n - 1}` : undefined}
                        aria-label={
                          bloqueado
                            ? `Módulo ${m.n}: ${m.nome}. Abre depois do Módulo ${m.n - 1}`
                            : `Módulo ${m.n}: ${m.nome}`
                        }
                        className={`flex w-[124px] shrink-0 flex-col items-center gap-1.5 rounded-lg px-2 py-1 text-center transition-[transform,background] duration-200 md:w-auto md:flex-1 ${
                          clicavel
                            ? "cursor-pointer hover:-translate-y-0.5 hover:bg-white"
                            : "cursor-not-allowed"
                        } ${
                          /* Borda, não `ring`: o contêiner da faixa é overflow-x-auto,
                           e overflow num eixo faz o outro virar auto também, o que
                           recortava o anel (ele é desenhado FORA da caixa) e deixava
                           só os cantos à mostra. Borda vive dentro da caixa. */
                          m.n === activeMod
                            ? "border border-[var(--secondary)]"
                            : clicavel
                              ? "border border-transparent hover:border-[var(--line)]"
                              : "border border-transparent"
                        }`}
                        style={{ transitionTimingFunction: "cubic-bezier(0.22,1,0.36,1)" }}
                      >
                        {completo ? (
                          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--ink)]">
                            <Icone size={13} className="text-white" aria-hidden="true" />
                          </span>
                        ) : (
                          <span
                            className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--bg)]"
                            style={{
                              border: emAndamento
                                ? "2px solid var(--secondary)"
                                : "1px solid var(--line)",
                            }}
                          >
                            <span
                              className={`font-cabinet text-[12px] ${
                                emAndamento ? "text-[var(--secondary-text)]" : "text-[var(--muted)]"
                              }`}
                            >
                              {m.n}
                            </span>
                          </span>
                        )}
                        <span
                          className={`text-[0.8125rem] leading-tight ${
                            m.n === activeMod
                              ? "font-semibold text-[var(--secondary-text)]"
                              : completo || emAndamento
                                ? "font-medium text-[var(--ink)]"
                                : bloqueado
                                  ? "text-[var(--muted)]"
                                  : "text-[var(--ink-soft)]"
                          }`}
                        >
                          {m.nome}
                        </span>
                        {/* Só o módulo em andamento mostra status. Concluído já se
                          distingue pelo ícone preenchido, e repetir "concluído"
                          em até 5 chips só engorda a faixa. */}
                        {emAndamento ? (
                          <span className="text-[11px] text-[var(--secondary-text)]">
                            seção {feitas} de {secoes.length}
                          </span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Outputs dos módulos */}
            <div className="mt-10 space-y-10">
              {/* Só o que já tem conteúdo e o módulo atual entram por extenso. Os
                  futuros iam por extenso também, e pra quem começa a tela virava
                  seis blocos repetindo "está em branco". */}
              {MODULOS.filter((m) => m.n <= moduloAtual).map((m) => {
                const ferramenta = ferramentaDe(m.n);
                const acesso = acessoDaFerramenta(ferramenta, meta.plano, meta.carregando);
                const temAlgo =
                  camposDoLayout(m.n).some((c) => valorDe.has(c)) ||
                  (m.n === 3 && produtos.length > 0) ||
                  (m.n === 6 && metasAtivas.length > 0);
                const proximo = m.n === moduloAtual;
                const Icone = MODULO_ICONE[m.n];
                return (
                  <Reveal key={m.n}>
                    <section
                      id={`modulo-${m.n}`}
                      className="group scroll-mt-24 border-t border-[var(--line)] pt-8"
                    >
                      {/* Header do módulo */}
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex items-center gap-3">
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--line)] bg-white transition-[background] duration-200 group-hover:bg-[var(--secondary-light)]">
                            <Icone size={20} className="text-[var(--ink)]" aria-hidden="true" />
                          </span>
                          <div>
                            {/* O nome do módulo é o rótulo do bloco: sobe pra
                                <h2> em --ink e o "MÓDULO N" fica como eyebrow. */}
                            <p className="text-[11px] font-accent font-bold uppercase tracking-[0.14em] text-[var(--muted)]">
                              Módulo {m.n}
                            </p>
                            <h2 className="font-cabinet mt-1 text-[20px] leading-tight text-[var(--ink)]">
                              {m.nome}
                            </h2>
                            {temAlgo && (
                              <LinkInterno href={acesso.href} className={`${BTN_MIUDO} mt-2`}>
                                {/* Ferramenta paga no Grátis: cadeado e o plano no
                                  rótulo, em vez de um link que cai no paywall. */}
                                {!acesso.liberada && <Lock size={13} aria-hidden="true" />}
                                {acesso.liberada
                                  ? ferramenta.nome
                                  : `${ferramenta.nome} no ${acesso.tituloPlano}`}
                                <span aria-hidden="true">→</span>
                              </LinkInterno>
                            )}
                          </div>
                        </div>
                        {temAlgo && (
                          <LinkInterno
                            href={`/planejamento/modulo/${m.n}`}
                            className={`${BTN_MIUDO} shrink-0`}
                          >
                            Editar
                            <span aria-hidden="true">→</span>
                          </LinkInterno>
                        )}
                      </div>

                      {temAlgo ? (
                        <div className="mt-5">
                          {(LAYOUT[m.n] ?? []).map((b, i) => (
                            <BlocoView
                              key={i}
                              bloco={b}
                              val={val}
                              produtos={produtos}
                              metasAtivas={metasAtivas}
                              receitaMes={receitaMes}
                            />
                          ))}
                        </div>
                      ) : (
                        <div className="mt-4">
                          <p className="text-[0.9rem] text-[var(--ink-soft)]">
                            {proximo
                              ? "É por aqui que o negócio ganha forma. Leva uns vinte minutos."
                              : "Nada preenchido neste módulo ainda. Responde que o resultado aparece aqui."}
                          </p>
                          {/* Concluído mas vazio (respostas perdidas ou puladas):
                            atalho pra preencher, igual ao do próximo módulo. */}
                          {(proximo || moduloCompleto(m.n)) && (
                            <LinkInterno
                              href={`/planejamento/modulo/${m.n}`}
                              className={`${BTN_ACAO} mt-3`}
                            >
                              {proximo ? "Começar" : "Preencher"} o Módulo {m.n}
                              <span aria-hidden="true">→</span>
                            </LinkInterno>
                          )}
                        </div>
                      )}
                    </section>
                  </Reveal>
                );
              })}
            </div>

            {/* O que vem depois: uma linha por módulo, em vez de um bloco de
                vazio para cada um. Dá noção de caminho sem simular conteúdo. */}
            {moduloAtual < TOTAL_MODULOS && (
              <div className="mt-12 border-t border-[var(--line)] pt-8">
                <p className="text-[11px] font-accent font-bold uppercase tracking-[0.14em] text-[var(--muted)]">
                  O que vem depois
                </p>
                <ul className="mt-4 flex list-none flex-col">
                  {MODULOS.filter((m) => m.n > moduloAtual).map((m) => {
                    const Icone = MODULO_ICONE[m.n];
                    return (
                      <li
                        key={m.n}
                        className="flex items-center gap-3 border-b border-[var(--line)] py-3 last:border-b-0"
                      >
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[var(--line)]">
                          <Icone size={14} className="text-[var(--muted)]" aria-hidden="true" />
                        </span>
                        <span className="text-[14px] text-[var(--ink-soft)]">
                          Módulo {m.n} · {m.nome}
                        </span>
                        <span className="ml-auto shrink-0 text-[12px] text-[var(--muted)]">
                          abre depois do {m.n - 1}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            {moduloAtual > TOTAL_MODULOS && (
              <div className="mt-12 rounded-2xl border border-[var(--line)] bg-white p-8 text-center">
                <p className="text-[1.25rem] leading-snug text-[var(--ink)]">
                  Seu planejamento está completo.
                </p>
                <p className="mt-1 text-[0.9rem] text-[var(--ink-soft)]">
                  Agora coloca em prática.
                </p>
                <div className="mt-5 flex flex-wrap justify-center gap-2">
                  {[
                    { rota: "/produtos", nome: "Abrir o Catálogo" },
                    { rota: "/financeiro", nome: "Abrir o Financeiro" },
                    { rota: "/metas", nome: "Abrir as Metas" },
                  ].map((f) => {
                    // O Financeiro é do Premium: no Grátis o botão ganha cadeado
                    // e leva pro upgrade, em vez de cair no paywall sem aviso.
                    const liberado = meta.carregando || recursoLiberado(f.rota, meta.plano);
                    return (
                      <LinkInterno
                        key={f.rota}
                        href={liberado ? f.rota : hrefUpgrade(f.rota)}
                        className={BTN_MIUDO}
                      >
                        {!liberado && <Lock size={13} aria-hidden="true" />}
                        {liberado
                          ? f.nome
                          : `${f.nome} no ${tiersPagos()[tierPagoDaRota(f.rota)].titulo}`}
                        <span aria-hidden="true">→</span>
                      </LinkInterno>
                    );
                  })}
                </div>
              </div>
            )}
          </FadeIn>
        </div>
      )}
    </PaginaLogada>
  );
}

// Sobre o cartão rosa (--surface-pink) o --muted fica em 4,03:1, abaixo do AA
// pra 10px; lá o rótulo usa --ink-soft.
function Rotulo({ campo, sobreRosa = false }: { campo: string; sobreRosa?: boolean }) {
  return (
    <p
      className={`text-[10px] font-accent font-bold uppercase tracking-[0.14em] ${
        sobreRosa ? "text-[var(--ink-soft)]" : "text-[var(--muted)]"
      }`}
    >
      {CAMPO_LABEL[campo] ?? campo}
    </p>
  );
}

function BlocoView({
  bloco,
  val,
  produtos,
  metasAtivas,
  receitaMes,
}: {
  bloco: Bloco;
  val: (c: string) => string | undefined;
  produtos: ProdutoRow[];
  metasAtivas: MetaRow[];
  receitaMes: number;
}) {
  if (bloco.t === "destaque") {
    const v = val(bloco.c);
    if (!v) return null;
    return (
      /* A medida vai no parágrafo, em `ch`, porque precisa acompanhar o tamanho do
         texto — `em` no wrapper herdaria 16px e daria ~480px, quebrando a frase
         a cada três palavras.
         64ch e não 46ch: com o container em 1.120px, 46ch parava em ~755px e
         deixava ~365px vazios à direita, que lia como diagramação errada. 64ch
         preenche a largura e ainda fica dentro da faixa legível de 45–75
         caracteres por linha.
         18px, não 26px: 26px foi pensado pra uma resposta curta de destaque, mas
         a Aimer também gera parágrafos longos aqui (ex: Propósito), e nesse
         tamanho de fonte um texto de vários parágrafos ficava grande demais pra
         ler. */
      <div className="mb-8 rounded-xl bg-[var(--surface)] px-6 py-5">
        <Rotulo campo={bloco.c} />
        <p className="mt-1 max-w-[64ch] whitespace-pre-line text-[18px] leading-[1.6] text-[var(--ink)]">
          {v}
        </p>
      </div>
    );
  }

  if (bloco.t === "bento") {
    const cards = bloco.cards.filter((c) => val(c.c));
    if (cards.length === 0) return null;
    return (
      /* Duas colunas que se empacotam pela altura real do texto, em vez de
         larguras fixas no código. A largura era decidida na mão (um quarto,
         metade, oito doze avos) sem saber o tamanho do que ela ia escrever:
         texto curto sobrava caixa vazia, texto longo virava coluna estreita e
         alta, e cartões lado a lado tinham alturas muito diferentes. Aqui todo
         cartão tem a mesma largura e a altura do próprio conteúdo, sem buraco
         entre um e outro. */
      <div className="mb-8 gap-4 sm:columns-2 [&>*]:mb-4 [&>*]:break-inside-avoid">
        {cards.map((c) => (
          <div
            key={c.c}
            className={`rounded-xl border border-[var(--line)] p-5 ${
              c.tom === "pink" ? "bg-[var(--surface-pink)]" : "bg-white"
            }`}
          >
            <Rotulo campo={c.c} sobreRosa={c.tom === "pink"} />
            <p className="mt-1 whitespace-pre-line text-[15px] leading-relaxed text-[var(--ink-soft)]">
              {val(c.c)}
            </p>
          </div>
        ))}
      </div>
    );
  }

  if (bloco.t === "produtos") {
    if (produtos.length === 0) {
      const lista = val("produto.lista");
      if (!lista) return null;
      return (
        <div className="mb-8 rounded-xl border border-[var(--line)] bg-white p-5">
          <Rotulo campo="produto.lista" />
          <p className="mt-1 whitespace-pre-line text-[15px] leading-relaxed text-[var(--ink-soft)]">
            {lista}
          </p>
        </div>
      );
    }
    return (
      <div className="mb-8 grid grid-cols-12 gap-4">
        {produtos.map((p) => (
          <ProductCard key={`${p.nome}-${p.preco_venda}`} produto={p} />
        ))}
      </div>
    );
  }

  if (bloco.t === "metaTrack") {
    return (
      <MetaTrack
        minima={val("financeiro.meta_minima")}
        boa={val("financeiro.meta_boa")}
        celebracao={val("financeiro.meta_celebracao")}
        agora={receitaMes}
      />
    );
  }

  if (bloco.t === "canais") {
    return (
      <CanalChips
        canaisTexto={val("caderno.canais")}
        canalPrincipal={val("caderno.canal_principal")}
      />
    );
  }

  if (bloco.t === "metasAtivas") {
    if (metasAtivas.length === 0) return null;
    return (
      <div className="mb-8 rounded-2xl bg-[var(--surface)] p-6">
        <p className="mb-4 text-[10px] font-accent font-bold uppercase tracking-[0.14em] text-[var(--muted)]">
          Suas metas ativas agora
        </p>
        {metasAtivas.map((m) => (
          <GoalRow
            key={m.titulo}
            nome={m.titulo}
            atual={m.valor_atual}
            alvo={m.valor_alvo ?? 0}
            formato={m.formato}
          />
        ))}
      </div>
    );
  }

  if (bloco.t === "timeline") {
    const steps = (
      [
        { quando: "3 meses", texto: val("metas.meta_trimestre") },
        { quando: "6 meses", texto: val("metas.meta_semestre") },
        { quando: "3 anos", texto: val("metas.visao_3anos") },
      ] as { quando: string; texto?: string }[]
    ).filter((s): s is { quando: string; texto: string } => !!s.texto);
    return <Timeline steps={steps} />;
  }

  if (bloco.t === "primeiraAcao") {
    const acao = val("metas.proxima_acao");
    if (!acao) return null;
    return <FirstAction acao={acao} data={val("metas.data_proxima_acao")} />;
  }

  return null;
}

function ProductCard({ produto }: { produto: ProdutoRow }) {
  const reduce = usePrefersReducedMotion();
  const shown = useEntrada();
  const cheio = shown || reduce;
  const precoVenda = Number(produto.preco_venda);
  // Mesma conta do card de /produtos: custo vazio não vira 0 ("sobram 100%"),
  // prejuízo aparece como prejuízo (não "0%") e taxa/imposto do breakdown entram.
  const sobra = sobraDoProduto({
    precoVenda,
    precoCusto: produto.preco_custo != null ? Number(produto.preco_custo) : null,
    breakdown: produto.calculadora_breakdown,
  });
  const recorrente = /assinatura/i.test(produto.canal ?? "");
  return (
    /* Produto é item comparável, então aqui vale o oposto do bento: mesma
       altura na linha e preço colado na base (`mt-auto`), pra dar pra correr o
       olho pela coluna de preços. Antes o nome de duas ou três linhas empurrava
       o preço pra alturas diferentes em cada cartão. Três colunas, não quatro:
       a quarta deixava ~200px e picotava o nome. */
    <div className="col-span-12 flex flex-col rounded-xl border border-[var(--line)] bg-white p-5 transition-[transform,border-color,box-shadow] duration-200 hover:-translate-y-[3px] hover:border-[var(--secondary)] hover:shadow-[var(--shadow-card-hover)] sm:col-span-6 lg:col-span-4">
      <p className="text-[18px] leading-tight text-[var(--ink)]">{produto.nome}</p>
      <p className="mt-0.5 text-[12px] text-[var(--muted)]">
        {TIPO_LABEL[produto.tipo] ?? produto.tipo}
        {produto.canal ? ` · ${produto.canal}` : ""}
      </p>
      <p className="font-cabinet mt-auto pt-4 text-[24px] text-[var(--ink)]">
        {precoVenda > 0 ? (
          <>
            {fmt(precoVenda)}
            {recorrente && <span className="text-[14px] text-[var(--muted)]">/mês</span>}
          </>
        ) : (
          <span className="text-[14px] text-[var(--muted)]">preço a definir</span>
        )}
      </p>
      {/* Sem preço não há conta; sem custo, nem barra nem porcentagem. */}
      {precoVenda > 0 && (
        <>
          {sobra && (
            <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-[var(--line)]">
              <div
                className="h-full w-full origin-left rounded-full bg-[var(--secondary)] transition-transform duration-200 motion-reduce:transition-none"
                style={{ transform: `scaleX(${cheio ? sobra.pctBarra / 100 : 0})` }}
              />
            </div>
          )}
          <p
            className={`mt-1.5 text-[12px] ${
              sobra?.prejuizo ? "text-[var(--danger)]" : "text-[var(--muted)]"
            }`}
          >
            {sobra == null
              ? "sem custo cadastrado · cadastre o custo pra saber o lucro"
              : sobra.prejuizo
                ? `custo ${fmt(Number(produto.preco_custo))} · prejuízo de ${fmt(-sobra.valor)} por venda`
                : sobra.pctSobreCusto != null
                  ? `custo ${fmt(Number(produto.preco_custo))} · lucro de ${sobra.pctSobreCusto}% sobre o custo`
                  : `custo ${fmt(Number(produto.preco_custo))} · lucro de ${fmt(sobra.valor)}`}
          </p>
        </>
      )}
    </div>
  );
}

const META_MARCAS: { campo: string; curto: string }[] = [
  { campo: "financeiro.meta_minima", curto: "mínimo" },
  { campo: "financeiro.meta_boa", curto: "mês bom" },
  { campo: "financeiro.meta_celebracao", curto: "celebrar" },
];

function MetaTrack({
  minima,
  boa,
  celebracao,
  agora,
}: {
  minima?: string;
  boa?: string;
  celebracao?: string;
  agora: number;
}) {
  const reduce = usePrefersReducedMotion();
  const shown = useEntrada();
  const cheio = shown || reduce;
  const textos: Record<string, string | undefined> = {
    "financeiro.meta_minima": minima,
    "financeiro.meta_boa": boa,
    "financeiro.meta_celebracao": celebracao,
  };
  // Só entra valor que é número de verdade ("R$ 3.000,00", "3000"). Até
  // 05/10/2026 esses campos eram texto livre com IA, e parágrafo inteiro ia
  // parar na faixa e nos cartões (texto gigante vazando pela tela).
  const marcas = META_MARCAS.map((m) => ({ ...m, texto: textos[m.campo] })).filter(
    (m): m is { campo: string; curto: string; texto: string } =>
      !!m.texto && /^\s*(R\$)?\s*[\d.]+(,\d{1,2})?\s*$/.test(m.texto) && numeroDe(m.texto) > 0,
  );
  if (marcas.length === 0) return null;
  const valores = marcas.map((m) => numeroDe(m.texto));
  const brl = (v: number) =>
    v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
  const max = Math.max(...valores, agora, 1);
  const pct = (v: number) => Math.min(99, Math.max(0, (v / max) * 100));

  return (
    <div className="mb-8 rounded-2xl bg-[var(--surface)] p-6">
      <p className="text-[10px] font-accent font-bold uppercase tracking-[0.14em] text-[var(--muted)]">
        Onde o negócio está agora
      </p>
      <div className="relative mx-1 my-9 h-3.5 rounded-lg border border-[var(--line)] bg-white">
        <div className="absolute inset-0 overflow-hidden rounded-lg">
          <div
            className="absolute inset-y-0 left-0 w-full origin-left bg-[var(--secondary)] transition-transform duration-200 motion-reduce:transition-none"
            style={{ transform: `scaleX(${(cheio ? pct(agora) : 0) / 100})` }}
          />
        </div>
        {marcas.map((m, i) => {
          const v = valores[i];
          const ultimo = i === marcas.length - 1;
          return (
            <div
              key={m.campo}
              className="absolute -top-1.5 -bottom-1.5 w-0.5 bg-[var(--ink)]"
              style={{ left: `${pct(v)}%` }}
            >
              <span
                className="absolute -top-9 whitespace-nowrap rounded-md border border-[var(--line)] bg-white px-2 py-0.5 text-[11px] text-[var(--ink-soft)]"
                style={ultimo ? { right: 0 } : { left: "50%", transform: "translateX(-50%)" }}
              >
                {m.curto} · {brl(valores[i])}
              </span>
            </div>
          );
        })}
        <span
          className="absolute top-6 -translate-x-1/2 whitespace-nowrap rounded-md bg-[var(--highlight)] px-2 py-0.5 text-[12px] font-semibold text-[var(--highlight-ink)]"
          style={{ left: `${pct(agora)}%` }}
        >
          {fmt(agora)} agora
        </span>
      </div>
      <div className={`grid grid-cols-1 gap-3 ${GRID_COLS_SM[marcas.length] ?? "sm:grid-cols-3"}`}>
        {marcas.map((m, i) => (
          <div
            key={m.campo}
            className="rounded-lg border bg-white p-4"
            style={{ borderColor: i === marcas.length - 1 ? "var(--secondary)" : "var(--line)" }}
          >
            <Rotulo campo={m.campo} />
            <p className="mt-1 text-[24px] leading-none text-[var(--ink)]">{brl(valores[i])}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

function CanalChips({
  canaisTexto,
  canalPrincipal,
}: {
  canaisTexto?: string;
  canalPrincipal?: string;
}) {
  if (!canaisTexto) return null;
  const [listaBruta, ...resto] = canaisTexto.split(/\n\s*\n/);
  const extra = resto.join("\n\n").trim();
  const nomes = Array.from(
    new Set(
      listaBruta
        .split(/,| e (?=[A-ZÀ-Ý])/)
        .map((s) => s.trim().replace(/\.$/, ""))
        .filter(Boolean),
    ),
  );
  if (nomes.length === 0) return null;
  const principalLower = (canalPrincipal ?? "").toLowerCase();
  return (
    <div className="mb-6">
      <p className="mb-2 text-[10px] font-accent font-bold uppercase tracking-[0.14em] text-[var(--muted)]">
        Seus canais
      </p>
      <div className="flex flex-wrap gap-2">
        {nomes.map((nome) => {
          const prio = principalLower.includes(nome.toLowerCase());
          return (
            <span
              key={nome}
              className={`rounded-lg border px-3 py-1.5 text-[13px] transition-colors duration-150 ${
                prio
                  ? "border-[var(--accent)] bg-[var(--surface-pink)] font-medium text-[var(--accent-ink)]"
                  : "border-[var(--line)] bg-white text-[var(--ink-soft)]"
              }`}
            >
              {nome}
              {prio ? " · prioritário" : ""}
            </span>
          );
        })}
      </div>
      {extra && <p className="mt-3 text-[13px] leading-relaxed text-[var(--ink-soft)]">{extra}</p>}
    </div>
  );
}

function GoalRow({
  nome,
  atual,
  alvo,
  formato,
}: {
  nome: string;
  atual: number;
  alvo: number;
  formato: string;
}) {
  const reduce = usePrefersReducedMotion();
  const shown = useEntrada();
  const cheio = shown || reduce;
  const pct = alvo > 0 ? Math.min(100, Math.round((atual / alvo) * 100)) : 0;
  const formatar = (v: number) => (formato === "moeda" ? fmt(v) : v.toLocaleString("pt-BR"));
  return (
    <div className="mb-4 flex items-center gap-4 last:mb-0">
      <span className="w-[130px] shrink-0 text-[14px] text-[var(--ink-soft)] sm:w-[220px]">
        {nome}
      </span>
      <span className="h-2.5 flex-1 overflow-hidden rounded-md border border-[var(--line)] bg-white">
        <span
          className="block h-full w-full origin-left rounded-md bg-[var(--accent)] transition-transform duration-200 motion-reduce:transition-none"
          style={{ transform: `scaleX(${cheio ? pct / 100 : 0})` }}
        />
      </span>
      <span className="w-[110px] shrink-0 text-right text-[13px] tabular-nums text-[var(--ink-soft)]">
        {formatar(atual)} de {formatar(alvo)}
      </span>
    </div>
  );
}

function Timeline({ steps }: { steps: { quando: string; texto: string }[] }) {
  if (steps.length === 0) return null;
  return (
    <div className="mt-8 flex flex-col gap-6 sm:flex-row sm:gap-0">
      {steps.map((s) => (
        <div
          key={s.quando}
          className="group relative border-l-2 border-[var(--line)] pl-4 sm:border-l-0 sm:border-t-2 sm:pr-4 sm:pl-0 sm:pt-4"
        >
          <span className="absolute -left-[5px] top-0 h-[10px] w-[10px] rounded-full border-2 border-[var(--muted)] bg-[var(--bg)] transition-colors duration-200 group-hover:border-[var(--secondary)] group-hover:bg-[var(--secondary-light)] sm:-top-[5px] sm:left-0" />
          <p className="text-[11px] font-accent font-bold uppercase tracking-[0.12em] text-[var(--muted)]">
            {s.quando}
          </p>
          <p className="mt-1 whitespace-pre-line text-[14px] leading-relaxed text-[var(--ink-soft)]">
            {s.texto}
          </p>
        </div>
      ))}
    </div>
  );
}

function FirstAction({ acao, data }: { acao: string; data?: string }) {
  return (
    // ONE-99: a 2a resposta ("quando") é texto livre. Com shrink-0 e sem quebra,
    // qualquer frase média empurrava a página pro lado no celular (782px em 390).
    <div className="mt-8 flex flex-col gap-2 rounded-lg border border-[var(--line)] bg-white px-4 py-3 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
      <div className="min-w-0">
        <p className="text-[10px] font-accent font-bold uppercase tracking-[0.14em] text-[var(--muted)]">
          Sua primeira ação
        </p>
        <p className="mt-1 whitespace-pre-line break-words text-[15px] leading-relaxed text-[var(--ink-soft)]">
          {acao}
        </p>
      </div>
      {data && (
        <span className="min-w-0 whitespace-pre-line break-words text-[13px] text-[var(--muted)] sm:max-w-[40%] sm:text-right">
          {data}
        </span>
      )}
    </div>
  );
}
