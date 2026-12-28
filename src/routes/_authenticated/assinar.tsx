import { useCallback, useEffect, useRef, useState } from "react";
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toastErro, toastSucesso } from "@/lib/toast";
import {
  abrirTrocaDePlano,
  cancelarAssinatura,
  iniciarAssinatura,
  statusAssinatura,
  type PlanoAssinatura,
} from "@/lib/stripe.functions";
import { useUserMeta } from "@/hooks/useUserMeta";
import { ConfirmarAcao } from "@/components/ui/ConfirmarAcao";
import { AssinaturaCheckout } from "@/components/configuracoes/AssinaturaCheckout";
import { track } from "@/lib/analytics";
import { gtagEvent } from "@/lib/gtag";
import { pixelCompra, pixelIniciouCheckout } from "@/lib/metaPixel";
import { tiktokCompra, tiktokIniciouCheckout, type Quem } from "@/lib/tiktokPixel";
import {
  DIAS_GARANTIA,
  ehBeta,
  valorDoPlano,
  resumoDoPlano,
  tiersPagos,
  type InfoTierPago,
  beneficiosNaOrdem,
  type Beneficio,
  type TierPago,
} from "@/lib/planos";
import { testeAberto, testeDoBanco } from "@/lib/testePro";
import { tiersPagosDaConta } from "@/lib/fundadora";
import { precoHonradoDaConta } from "@/lib/fundadora.functions";
import { SeloDoBeneficio } from "@/components/planos/SeloDoBeneficio";
import { BTN_ACAO, BTN_ACAO_CONTORNO } from "@/lib/botoes";
import { fraseDoGanho } from "@/lib/ganhoDoUpgrade";

type TierId = TierPago;
type CicloId = "mensal" | "anual";

interface AssinarSearch {
  plano?: TierId;
  // Conta sem plano (fim do Grátis, PAY-57) que tentou abrir uma tela: o guard
  // de _authenticated.tsx manda pra cá com travada=1.
  travada?: 1;
  // "onboarding": veio do fim do onboarding e vê o "ÚLTIMO PASSO". Quem chega
  // da /upgrade no meio do uso ou com a conta cancelada vê um título neutro.
  de?: "onboarding";
  // Tela bloqueada de onde ela veio (via /upgrade): vira a frase do que o
  // plano libera, em cima dos dois planos (09/10/2026).
  rota?: string;
  // Volta do Stripe depois de um meio de pagamento com redirecionamento
  // (confirmParams.return_url do AssinaturaCheckout). O Stripe acrescenta
  // redirect_status=succeeded|processing|failed.
  redirect_status?: string;
}

// Plano pago gravado no perfil (ver webhook), do de entrada pro mais completo.
const ORDEM_PAGO: Record<string, number> = { vitrine: 1, controle: 2, projete: 3 };
const ehTierPago = (p: unknown): p is TierId =>
  p === "vitrine" || p === "controle" || p === "projete";
const ESPERA_PLANO_MS = 20_000;
const INTERVALO_PLANO_MS = 1_000;

function fmtPreco(v: number) {
  return `R$ ${v.toLocaleString("pt-BR", { minimumFractionDigits: v % 1 ? 2 : 0 })}`;
}

/** E-mail e id da conta logada, pro identify do TikTok (vai em hash). */
async function quemEstaLogada(): Promise<Quem> {
  const { data } = await supabase.auth.getSession();
  return { email: data.session?.user.email, userId: data.session?.user.id };
}

export const Route = createFileRoute("/_authenticated/assinar")({
  head: () => ({
    meta: [
      { title: "Assine a Pólia One" },
      { name: "description", content: "Escolha seu plano e comece a usar a Pólia One." },
    ],
  }),
  validateSearch: (search: Record<string, unknown>): AssinarSearch => ({
    plano: ehTierPago(search.plano) ? search.plano : undefined,
    travada: search.travada === 1 || search.travada === "1" ? 1 : undefined,
    de: search.de === "onboarding" ? "onboarding" : undefined,
    rota:
      typeof search.rota === "string" &&
      search.rota.startsWith("/") &&
      !search.rota.startsWith("//")
        ? search.rota
        : undefined,
    redirect_status:
      typeof search.redirect_status === "string" ? search.redirect_status : undefined,
  }),
  beforeLoad: async ({ search }) => {
    if (typeof window === "undefined") return;
    const { data: sess } = await supabase.auth.getSession();
    if (!sess.session) return;
    // A trava "sem onboarding vai pro /onboarding" saiu em 14/10/2026: o
    // onboarding deixou de ser obrigatório e o /onboarding só redireciona pro
    // Painel, então ela viraria um desvio pro Painel no meio da compra.
    const { data: profile } = await supabase
      .from("profiles")
      .select("plano")
      .eq("id", sess.session.user.id)
      .maybeSingle();

    // Quem pode ver esta tela (09/10/2026, pedido da Sil: os planos lado a
    // lado em qualquer plano):
    //  - Sem plano (antigo Grátis) e cancelada: escolhem e pagam aqui;
    //  - Vitrine, Premium ou Pro com assinatura ativa no Stripe: veem os três
    //    lado a lado, o seu marcado, e trocam pelo portal (cobra a diferença);
    //  - Premium liberado pela Pólia, sem assinatura, pedindo o Pro: compra o
    //    Pro aqui pelo checkout normal.
    // Beta e plano liberado sem cobrança (fora o caso acima) não têm o que
    // comprar: vão pro Painel. `profiles.plano` é a fonte do direito de acesso
    // (ver _authenticated.tsx).
    const plano = (profile as { plano?: string | null } | null)?.plano;
    if (ehBeta(plano)) throw redirect({ to: "/painel" });
    if (ehTierPago(plano)) {
      const { data: assinatura } = await supabase
        .from("assinaturas" as never)
        .select("status")
        .eq("user_id", sess.session.user.id)
        .maybeSingle();
      const status = (assinatura as { status: string } | null)?.status;
      const ativa = status ? ["active", "past_due", "trialing"].includes(status) : false;
      if (ativa) return;
      // Plano liberado à mão pedindo um maior: compra aqui pelo checkout normal.
      if (search.plano && ORDEM_PAGO[search.plano] > ORDEM_PAGO[plano]) return;
      // Teste de 7 dias do Pro (GRW-66): o plano é 'projete' sem assinatura, e
      // é justamente quem precisa conseguir assinar aqui antes do teste acabar.
      const { data: teste } = await supabase
        .from("testes_pro" as never)
        .select("fim, encerrado_em")
        .eq("user_id", sess.session.user.id)
        .maybeSingle();
      if (testeAberto(testeDoBanco(teste ? { inicio: "-", ...(teste as object) } : null))) return;
      throw redirect({ to: "/painel" });
    }
  },
  component: AssinarPage,
});

function AssinarPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const search = Route.useSearch();
  const assinaturaQuery = useQuery({
    queryKey: ["assinatura-status"],
    queryFn: () => statusAssinatura(),
  });
  const precoHonradoQuery = useQuery({
    queryKey: ["preco-honrado"],
    queryFn: () => precoHonradoDaConta(),
  });

  const [ciclo, setCiclo] = useState<CicloId>("mensal");
  const [planoIniciando, setPlanoIniciando] = useState<PlanoAssinatura | null>(null);
  const [clientSecret, setClientSecret] = useState<string | null>(null);
  const [planoNoCheckout, setPlanoNoCheckout] = useState<PlanoAssinatura | null>(null);
  const [ativando, setAtivando] = useState(false);
  // Assinante (Premium ou Pro com assinatura ativa) vê os dois planos pagos
  // e troca pelo portal; não passa pelo checkout de novo.
  const meta = useUserMeta();
  const planoAtual: TierId | null = ehTierPago(meta.plano) ? meta.plano : null;
  const assinante = !!planoAtual && !!assinaturaQuery.data?.ativa;
  // Quem já assina troca pelo portal, que cobra o preço público.
  const tiers = assinante ? tiersPagos() : tiersPagosDaConta(!!precoHonradoQuery.data?.honrado);
  const [trocando, setTrocando] = useState<TierId | null>(null);
  const cancelaNoFim = !!assinaturaQuery.data?.cancelAtPeriodEnd;
  const dataFimPeriodo = assinaturaQuery.data?.currentPeriodEnd
    ? new Date(assinaturaQuery.data.currentPeriodEnd).toLocaleDateString("pt-BR", {
        timeZone: "America/Sao_Paulo",
      })
    : "o fim do período já pago";
  const [confirmandoCancelamento, setConfirmandoCancelamento] = useState(false);
  const [cancelando, setCancelando] = useState(false);
  const cancelar = async () => {
    setCancelando(true);
    try {
      const resultado = await cancelarAssinatura();
      if (!resultado.ok) {
        toastErro(
          resultado.error ??
            "A Pólia One não conseguiu cancelar sua assinatura agora. Tenta de novo.",
        );
        return;
      }
      track("assinatura_cancelada", { origem: "planos", garantia: resultado.garantia });
      toastSucesso(
        resultado.garantia
          ? "Assinatura cancelada dentro da garantia. A Pólia devolve o valor pago e manda a confirmação por e-mail."
          : "Assinatura cancelada. Fica ativa até o fim do período já pago.",
      );
      setConfirmandoCancelamento(false);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["assinatura-status"] }),
        queryClient.invalidateQueries({ queryKey: ["user-meta"] }),
      ]);
    } catch {
      toastErro("A Pólia One não conseguiu cancelar sua assinatura agora. Tenta de novo.");
    } finally {
      setCancelando(false);
    }
  };
  const trocarPlano = async (destino: TierId) => {
    setTrocando(destino);
    track("upgrade_cta_clicado", { rota: search.rota, tier: destino, troca: true });
    try {
      const r = await abrirTrocaDePlano();
      if (r.url) {
        window.location.assign(r.url);
        return;
      }
      toastErro(
        r.error ?? "A Pólia One não conseguiu abrir a troca de plano agora. Tenta de novo.",
      );
    } catch {
      toastErro("A Pólia One não conseguiu abrir a troca de plano agora. Tenta de novo.");
    }
    setTrocando(null);
  };
  const desmontou = useRef(false);
  useEffect(() => {
    // Volta pra false na remontagem do StrictMode (dev), senão a espera parava.
    desmontou.current = false;
    return () => {
      desmontou.current = true;
    };
  }, []);

  // Depois do pagamento, quem libera o plano é o webhook do Stripe, que chega
  // segundos depois. Antes a tela ia direto pro Painel com o useUserMeta ainda
  // em cache (Grátis, staleTime 60s) e os cadeados não abriam por até 1 minuto
  // (08/10/2026). Agora espera profiles.plano virar pago (até 20s), invalida o
  // cache e só então vai pro Painel.
  const ativarPlano = useCallback(
    async (tierComprado: TierId | null) => {
      setAtivando(true);
      const liberou = (plano: string | null | undefined) => {
        if (!plano || !ORDEM_PAGO[plano]) return false;
        // Comprou um plano maior: o menor que ela já tinha não conta como liberado.
        return ORDEM_PAGO[plano] >= ORDEM_PAGO[tierComprado ?? "vitrine"];
      };
      const limite = Date.now() + ESPERA_PLANO_MS;
      let pronto = false;
      try {
        const { data: sess } = await supabase.auth.getSession();
        const userId = sess.session?.user.id;
        while (userId && !desmontou.current && Date.now() < limite) {
          const { data } = await supabase
            .from("profiles")
            .select("plano")
            .eq("id", userId)
            .maybeSingle();
          if (liberou((data as { plano?: string | null } | null)?.plano)) {
            pronto = true;
            break;
          }
          await new Promise((r) => window.setTimeout(r, INTERVALO_PLANO_MS));
        }
      } catch {
        // Leitura falhou: o pagamento já entrou, segue pro Painel com o aviso.
      }
      if (desmontou.current) return;
      // Prefixo ["user-meta"] pega a chave ["user-meta", userId] do useUserMeta.
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["user-meta"] }),
        queryClient.invalidateQueries({ queryKey: ["assinatura-status"] }),
      ]);
      if (pronto) toastSucesso("Pagamento confirmado. Bem-vinda à Pólia One.");
      else toastSucesso("O pagamento entrou. O plano libera em instantes.");
      navigate({ to: "/painel" });
    },
    [navigate, queryClient],
  );

  // Volta de um meio de pagamento com redirecionamento (return_url): mesmo
  // caminho de ativação. "failed" fica na tela, pra tentar de novo.
  const statusRetorno = search.redirect_status;
  const retornoTratado = useRef(false);
  useEffect(() => {
    if (retornoTratado.current) return;
    if (statusRetorno === "succeeded" || statusRetorno === "processing") {
      retornoTratado.current = true;
      void ativarPlano(search.plano ?? null);
    } else if (statusRetorno === "failed") {
      retornoTratado.current = true;
      toastErro("O pagamento não foi confirmado. Tenta de novo ou usa outro cartão.");
    }
  }, [statusRetorno, search.plano, ativarPlano]);

  const assinar = async (tier: TierId) => {
    const plano: PlanoAssinatura = `${tier}_${ciclo}`;
    setPlanoIniciando(plano);
    try {
      const resultado = await iniciarAssinatura({ data: { plano } });
      if (resultado.error || !resultado.clientSecret) {
        track("assinatura_falhou", { plano, motivo: resultado.error ?? "sem_client_secret" });
        toastErro(
          resultado.error ??
            "A Pólia One não conseguiu iniciar sua assinatura agora. Tenta de novo.",
        );
        return;
      }
      track("assinatura_iniciada", { plano });
      void quemEstaLogada().then((quem) => tiktokIniciouCheckout(plano, quem));
      pixelIniciouCheckout(valorDoPlano(plano, Date.now(), tiers), plano);
      setPlanoNoCheckout(plano);
      setClientSecret(resultado.clientSecret);
    } catch {
      track("assinatura_falhou", { plano, motivo: "excecao_client" });
      toastErro("A Pólia One não conseguiu iniciar sua assinatura agora. Tenta de novo.");
    } finally {
      setPlanoIniciando(null);
    }
  };

  if (ativando) {
    return (
      <div className="polia-v3 flex min-h-screen items-center justify-center bg-[var(--bg)] px-6 py-16">
        <div role="status" aria-live="polite" className="max-w-[420px] text-center">
          <h1 className="font-cabinet text-[28px] leading-tight text-[var(--ink)]">
            Ativando o plano...
          </h1>
          <p className="mt-3 font-sans text-[15px] text-[var(--ink-soft)]">
            O pagamento entrou. A Pólia One está liberando o plano na sua conta, leva só alguns
            segundos.
          </p>
        </div>
      </div>
    );
  }

  // "ÚLTIMO PASSO / O seu negócio já está montado" só faz sentido no fim do
  // onboarding. Quem chega da /upgrade no meio do uso ou com a conta cancelada
  // vê um título neutro (08/10/2026).
  const vemDoOnboarding = search.de === "onboarding";
  // Veio de uma tela bloqueada: diz o que destrava, no plano que a tela pede.
  const ganhoDaTela =
    search.rota && search.plano
      ? fraseDoGanho(search.rota, tiersPagos()[search.plano].titulo)
      : null;

  return (
    <div className="polia-v3 flex min-h-screen items-center justify-center bg-[var(--bg)] px-6 py-16">
      <div className="w-full max-w-[1000px]">
        {vemDoOnboarding && (
          <p className="mb-2 text-center text-[10px] font-accent font-bold uppercase tracking-[2px] text-[var(--muted)]">
            ÚLTIMO PASSO
          </p>
        )}
        {search.travada && !ganhoDaTela && (
          <p className="mb-2 text-center text-[10px] font-accent font-bold uppercase tracking-[2px] text-[var(--muted)]">
            A conta está sem plano
          </p>
        )}
        {ganhoDaTela && search.plano && (
          <p className="mb-2 text-center text-[10px] font-accent font-bold uppercase tracking-[2px] text-[var(--muted)]">
            Recurso do plano {tiersPagos()[search.plano].titulo}
          </p>
        )}
        <h1 className="mb-3 text-center font-cabinet text-[36px] leading-tight text-[var(--ink)]">
          {assinante ? "Os planos da Pólia One" : "Escolha seu plano"}
        </h1>
        <p className="mb-8 text-center font-sans text-[16px] text-[var(--ink-soft)]">
          {ganhoDaTela
            ? assinante
              ? `${ganhoDaTela} A troca cobra só a diferença do mês.`
              : ganhoDaTela
            : assinante
              ? "A troca é feita na página de pagamento, que cobra só a diferença do mês. O que já está guardado continua no lugar."
              : search.travada
                ? "A Pólia One abre assim que um plano entra. O que a marca já guardou aqui continua guardado, e todo plano tem 7 dias de garantia."
                : vemDoOnboarding
                  ? "O seu negócio já está montado. Escolhe o plano, que ele abre na sua conta assim que o pagamento entra."
                  : "O plano abre na sua conta assim que o pagamento entra. O que já está guardado continua no lugar."}
        </p>

        {/* Ciclo mensal/anual. Assinante escolhe o ciclo no portal, na troca. */}
        <div
          hidden={assinante}
          className="mx-auto mb-8 flex w-fit gap-0.5 rounded-lg border border-[var(--line)] bg-white p-[3px]"
        >
          {(
            [
              { id: "mensal", label: "Mensal" },
              { id: "anual", label: "Anual · mais barato" },
            ] as { id: CicloId; label: string }[]
          ).map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCiclo(c.id)}
              aria-pressed={ciclo === c.id}
              className={`rounded-md px-4 py-2 font-sans text-[13px] font-medium transition-colors ${
                ciclo === c.id
                  ? "bg-[var(--secondary)] text-[var(--secondary-ink)]"
                  : "text-[var(--ink-soft)]"
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>

        {/* O Grátis saiu em 30/11/2026 (PAY-57): três planos pagos, todos com
            7 dias de garantia. */}
        <div className="grid gap-4 sm:grid-cols-3">
          {(Object.entries(tiers) as [TierId, InfoTierPago][]).map(([tierId, tier]) => (
            <PlanoCard
              key={tierId}
              titulo={tier.titulo}
              preco={fmtPreco(ciclo === "mensal" ? tier.precoMensal : tier.precoAnual)}
              periodo={ciclo === "mensal" ? "por mês" : "por ano"}
              base={tier.base}
              beneficios={beneficiosNaOrdem(tier.beneficios)}
              destaque={assinante ? false : tier.destaque}
              carregando={assinante ? trocando === tierId : planoIniciando === `${tierId}_${ciclo}`}
              desabilitado={
                planoIniciando !== null ||
                trocando !== null ||
                assinaturaQuery.isLoading ||
                precoHonradoQuery.isLoading ||
                (assinante && planoAtual === tierId)
              }
              foco={assinante ? false : search.plano === tierId}
              seuPlano={assinante && planoAtual === tierId}
              botaoLabel={
                assinante
                  ? planoAtual === tierId
                    ? "Seu plano atual"
                    : `Mudar pro ${tier.titulo}`
                  : undefined
              }
              botaoPrincipal={assinante && planoAtual !== tierId}
              onAssinar={() => (assinante ? trocarPlano(tierId) : assinar(tierId))}
            />
          ))}
        </div>

        <p className="mt-6 text-center font-sans text-[12px] text-[var(--muted)]">
          {DIAS_GARANTIA} dias de garantia em todo plano: cancelou nesse prazo, a Pólia devolve o
          valor inteiro. Depois disso, o cancelamento vale no fim do período já pago, sem apagar
          nada do que a marca guardou.
        </p>
        {assinante && (
          <p className="mt-3 text-center">
            {cancelaNoFim ? (
              <span className="font-sans text-[13px] text-[var(--muted)]">
                Assinatura cancelada. O plano segue até {dataFimPeriodo}.
              </span>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmandoCancelamento(true)}
                disabled={planoIniciando !== null || trocando !== null}
                className="font-sans text-[13px] text-[var(--secondary-text)] underline underline-offset-2 hover:text-[var(--ink)] focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50"
              >
                Cancelar a assinatura
              </button>
            )}
          </p>
        )}
      </div>

      <ConfirmarAcao
        open={confirmandoCancelamento}
        onOpenChange={(aberto) => {
          if (!cancelando) setConfirmandoCancelamento(aberto);
        }}
        titulo="Cancelar a assinatura?"
        descricao={
          <>
            O {planoAtual ? tiersPagos()[planoAtual].titulo : "plano"} continua ativo até{" "}
            {dataFimPeriodo}. Depois, a conta fica sem plano: os dados continuam guardados, e as
            telas deixam de abrir até uma nova assinatura. Não tem nova cobrança. Se a assinatura
            começou há {DIAS_GARANTIA} dias ou menos, ela termina agora e a Pólia devolve o valor
            pago.
          </>
        }
        textoCancelar="Manter assinatura"
        textoConfirmar="Cancelar a assinatura"
        textoCarregando="Cancelando…"
        destrutivo
        carregando={cancelando}
        onConfirmar={cancelar}
      />

      {clientSecret && (
        <AssinaturaCheckout
          clientSecret={clientSecret}
          resumo={resumoDoPlano(planoNoCheckout, Date.now(), tiers)}
          onClose={() => setClientSecret(null)}
          onSucesso={() => {
            track("assinatura_concluida");
            // Conversão de compra pro GA4/Google Ads (FUN-09).
            const valor = valorDoPlano(planoNoCheckout, Date.now(), tiers);
            if (valor !== null) {
              gtagEvent("purchase", {
                value: valor,
                currency: "BRL",
                items: [
                  {
                    item_id: planoNoCheckout,
                    item_name: planoNoCheckout,
                    price: valor,
                    quantity: 1,
                  },
                ],
              });
              // event_id = id da sessão do Checkout (cs_...), o mesmo que o
              // webhook manda pela API de Conversões: o Meta conta uma vez.
              pixelCompra(
                valor,
                planoNoCheckout ?? "assinatura",
                clientSecret.split("_secret_")[0] || undefined,
              );
              const planoComprado = planoNoCheckout ?? "assinatura";
              const idCompra = clientSecret.split("_secret_")[0] || undefined;
              void quemEstaLogada().then((quem) =>
                tiktokCompra(valor, planoComprado, idCompra, quem),
              );
            }
            setClientSecret(null);
            // Espera o webhook liberar o plano antes de ir pro Painel (ver
            // ativarPlano). O tier vem da chave do plano: "projete_anual" -> "projete".
            void ativarPlano(planoNoCheckout ? (planoNoCheckout.split("_")[0] as TierId) : null);
          }}
          returnUrl={
            typeof window !== "undefined" && planoNoCheckout
              ? `${window.location.origin}/assinar?plano=${planoNoCheckout.split("_")[0]}`
              : undefined
          }
        />
      )}
    </div>
  );
}

function PlanoCard({
  titulo,
  preco,
  periodo,
  base,
  beneficios,
  destaque,
  foco,
  carregando,
  desabilitado,
  onAssinar,
  botaoLabel,
  seuPlano,
  botaoPrincipal,
}: {
  titulo: string;
  preco: string;
  periodo: string;
  /** Linha de abertura ("Tudo do Vitrine, mais:"). */
  base?: string;
  beneficios: Beneficio[];
  destaque?: boolean;
  foco?: boolean;
  carregando: boolean;
  desabilitado: boolean;
  onAssinar: () => void;
  botaoLabel?: string;
  /** Assinante: marca o cartão do plano dela. */
  seuPlano?: boolean;
  /** Botão com rótulo próprio que ainda é a ação principal (ex.: "Mudar pro Pro"). */
  botaoPrincipal?: boolean;
}) {
  const realcado = destaque || foco || seuPlano;
  return (
    <div
      className={`flex flex-col rounded-2xl border p-6 ${
        realcado ? "border-[var(--secondary)] bg-white" : "border-[var(--line)] bg-white"
      }`}
    >
      {/* O selo existe só num dos cartões, e sem reservar a altura ele empurrava
          título e preço 28px pra baixo: os dois planos ficavam desalinhados
          justamente na linha que a pessoa compara. `invisible` guarda o espaço. */}
      <span
        aria-hidden={!realcado}
        className={`mb-2 inline-block w-fit rounded bg-[var(--secondary)] px-2 py-0.5 text-[10px] font-accent font-bold uppercase tracking-[1px] text-[var(--secondary-ink)] ${
          realcado ? "" : "invisible"
        }`}
      >
        {seuPlano ? "Seu plano" : destaque ? "Melhor valor" : "Escolhido"}
      </span>
      <p className="text-[13px] font-accent font-bold uppercase tracking-[1px] text-[var(--ink-soft)]">
        {titulo}
      </p>
      <p className="mt-1 font-cabinet text-[32px] leading-none text-[var(--ink)]">{preco}</p>
      <p className="mt-1 font-sans text-[12px] text-[var(--muted)]">{periodo}</p>
      {base && (
        <p className="mt-4 font-sans text-[12.5px] font-semibold leading-snug text-[var(--ink)]">
          {base}
        </p>
      )}
      <ul className={`${base ? "mt-1.5" : "mt-4"} space-y-1.5`}>
        {beneficios.map((b) => (
          <li
            key={b.id}
            className={`font-sans text-[12.5px] leading-snug ${
              b.emBreve ? "text-[var(--muted)]" : "text-[var(--ink-soft)]"
            }`}
          >
            {b.texto}
            <SeloDoBeneficio beneficio={b} />
          </li>
        ))}
      </ul>
      {/* `mt-auto` no wrapper ancora o botão na base do cartão. Com `mt-5` ele
          parava logo depois da lista, e como o Premium tem mais itens que o
          Pro, os dois botões ficavam 99px desalinhados — na única tela do
          app que cobra. */}
      <div className="mt-auto pt-5">
        <button
          type="button"
          onClick={onAssinar}
          disabled={desabilitado}
          className={`${botaoLabel && !botaoPrincipal ? BTN_ACAO_CONTORNO : BTN_ACAO} w-full`}
        >
          {carregando ? "Preparando..." : (botaoLabel ?? `Assinar o ${titulo}`)}
        </button>
      </div>
    </div>
  );
}
