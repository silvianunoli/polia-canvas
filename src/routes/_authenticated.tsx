import {
  createFileRoute,
  Outlet,
  redirect,
  useRouter,
  useRouterState,
} from "@tanstack/react-router";
import { iniciarPush } from "@/lib/push";
import { useAppNativo } from "@/hooks/useAppNativo";
import { useSupabaseSession } from "@/hooks/useSupabaseSession";
import { useUserMeta } from "@/hooks/useUserMeta";
import { ALTURA_BARRA_APP, BarraAbasApp } from "@/components/app/BarraAbasApp";
import { useBonusPrimeirosPassos } from "@/hooks/useBonusPrimeirosPassos";
import { FaixaTestePro } from "@/components/layout/FaixaTestePro";
import { useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  consumirLoginPendente,
  montarHeartbeat,
  registrarAberturaDeTela,
} from "@/lib/founder-eventos";
import { gtagEvent } from "@/lib/gtag";
import { eventIdCadastro, lerFbp, pixelCadastro } from "@/lib/metaPixel";
import { tiktokCadastro } from "@/lib/tiktokPixel";
import { registrarCadastroMeta } from "@/lib/metaCapi.functions";
import { hasConsent } from "@/lib/cookieConsent";
import { Sidebar } from "@/components/layout/Sidebar";
import { CsatPrompt } from "@/components/csat/CsatPrompt";
import { AssistenteProvider } from "@/components/assistente/AssistenteContext";
import { AssistenteFlutuante } from "@/components/assistente/AssistenteFlutuante";
import { useCsatTrigger } from "@/hooks/useCsatTrigger";
import { rotaLiberada, temPlanoAtivo, tierPagoDaRota } from "@/lib/planos";
import { flagAtiva } from "@/lib/flags";
import { DESTINO_SEM_ACESSO, rotaBloqueadaSemFlag } from "@/lib/ferramentasInternas";
import { precisaCriarSenha } from "@/lib/senha";
import { gravarOrigemDoOAuth } from "@/lib/gravarOrigemOAuth";
import { lerLinkComErro } from "@/lib/linkComErro";
import { AcoesTopo } from "@/components/avisos/AcoesTopo";
import { JanelaNovidades } from "@/components/avisos/JanelaNovidades";

// Flag própria (não a chave interna do supabase-js, que ele mesmo limpa
// assim que detecta um token inválido/vencido — checar essa chave depois
// perderia a corrida quase sempre). Marcada sempre que uma sessão válida é
// vista; se sumir depois, foi expiração, não primeiro acesso.
const TEVE_SESSAO_KEY = "polia-teve-sessao";

// Rotas fora da trava de plano: o funil de pagamento e a própria tela de
// upgrade, pra não virar loop de redirect. Admin/blog-admin/design-system
// foram extraídos pro polia-admin (27/07/2026) — não existem mais aqui.
function isentoDeAssinatura(pathname: string): boolean {
  return pathname === "/onboarding" || pathname === "/assinar" || pathname === "/upgrade";
}

export const Route = createFileRoute("/_authenticated")({
  beforeLoad: async ({ location }) => {
    // NOTA DE SEGURANÇA: este guard é client-only (retorna no SSR logo abaixo) e
    // serve pra NAVEGAÇÃO, não como fronteira de segurança. A entitlement real é
    // imposta no banco por RLS — a usuária não forja `plano` (congelado na policy
    // de update, migração 20260709170000). Furar este redirect no máximo deixa
    // ver os PRÓPRIOS dados sem pagar; nunca dado de terceiros.
    if (typeof window === "undefined") return;
    const { data } = await supabase.auth.getSession();
    if (data.session) {
      localStorage.setItem(TEVE_SESSAO_KEY, "1");

      // Conta criada pela compra em /planos ainda sem senha: sem isso, ela
      // usa uma vez e não consegue voltar depois de sair (QA-03).
      if (precisaCriarSenha(data.session.user.user_metadata)) {
        throw redirect({ to: "/auth/criar-senha" });
      }

      // Planner só pra conta interna (28/10/2026, lib/ferramentasInternas): sem
      // a flag, leva pros Pedidos. Planejamento, Marca e Mercado também, desde
      // 31/10/2026: sem a flag `planejamento`, levam pro Painel (os dados ficam
      // no banco). O Caderno abre pra todas (só o guia do Módulo 5).
      // Vem antes da trava de plano: /marca e /mercado são do Premium, e sem
      // esta ordem a conta do Grátis caía no /upgrade vendendo o documento.
      const bloqueada = rotaBloqueadaSemFlag(location.pathname);
      if (bloqueada && !(await flagAtiva(bloqueada, data.session.user.id, false))) {
        throw redirect({ to: DESTINO_SEM_ACESSO[bloqueada] });
      }

      if (!isentoDeAssinatura(location.pathname)) {
        const { data: profile, error: erroPerfil } = await supabase
          .from("profiles")
          .select("plano")
          .eq("id", data.session.user.id)
          .maybeSingle();

        // Leitura que falhou não é "plano Grátis": mandar pro /upgrade por erro
        // de rede jogava quem paga num fluxo errado. Deixa passar; a tela trata
        // a própria leitura e o direito real continua imposto por RLS (ver nota
        // acima).
        if (erroPerfil) return;

        // Sem trava de onboarding desde 14/10/2026: a conta nova entra direto no
        // Painel, que mostra o bloco "Primeiros passos" e marca
        // onboarding_completed sozinho na primeira carga (usePrimeirosPassos).
        // O /onboarding virou só um redirect pro Painel.

        // profiles.plano é a fonte única do direito de acesso (o webhook do
        // Stripe já grava 'cancelada' no cancelamento — não precisa de uma
        // segunda leitura em `assinaturas` aqui). Perfil que ainda não existe
        // (antes ia pro /onboarding) vale como Grátis: o Painel abre, rota
        // paga manda pro /upgrade.
        if (!rotaLiberada(location.pathname, profile?.plano)) {
          // Sem plano (fim do Grátis, PAY-57, 30/11/2026): a conta travada vai
          // direto escolher um plano, com os dados guardados.
          if (!temPlanoAtivo(profile?.plano)) {
            throw redirect({ to: "/assinar", search: { travada: 1 } as never });
          }
          // O plano a nomear na tela de upgrade é o que a ROTA exige, não um
          // fixo: /raiox, /projecao e /catalogo são do Pro. Com "controle"
          // fixo, a usuária do Grátis via "Recurso do plano Premium", assinava
          // o Premium e continuava barrada pelo portão Pro de dentro da página.
          throw redirect({
            to: "/upgrade",
            search: { rota: location.pathname, tier: tierPagoDaRota(location.pathname) },
          });
        }
      }

      return;
    }
    // Link do e-mail (confirmação ou magiclink do lembrete) vencido: o
    // Supabase volta pro /painel com #error_code=otp_expired e sem sessão.
    // Sem isto, o redirect abaixo jogava a pessoa no login sem explicação (e
    // o hash com o erro sumia dentro do ?next=, antes de o __root ver).
    const caso = lerLinkComErro(location.pathname, window.location.hash, window.location.search);
    if (caso === "link-vencido") {
      throw redirect({ to: "/auth/link-expirado", search: { tipo: "confirmacao" } });
    }
    if (caso === "entrada-cancelada") {
      throw redirect({ to: "/auth/login", search: { motivo: "entrada-cancelada" }, replace: true });
    }
    const expirou = localStorage.getItem(TEVE_SESSAO_KEY) === "1";
    // Aviso de uma vez só (QA-10, 09/10/2026): sem apagar, toda URL interna
    // aberta depois, mesmo sem sessão nenhuma, voltava a dizer "Sua sessão
    // expirou". A marca volta a ser gravada no próximo login.
    if (expirou) {
      try {
        localStorage.removeItem(TEVE_SESSAO_KEY);
      } catch {
        // localStorage indisponível: no pior caso o aviso aparece de novo.
      }
    }
    throw redirect({
      to: "/auth/login",
      search: {
        // location.href do TanStack Router já é só pathname+search+hash
        // (sem origin) — seguro pra usar como destino de redirect.
        next: location.href,
        ...(expirou ? { motivo: "sessao-expirada" as const } : {}),
      },
    });
  },
  component: AuthenticatedLayout,
});

function AuthenticatedLayout() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  // +7 dias de Pro ao fechar os primeiros passos (ONE-136), pedido de qualquer tela.
  useBonusPrimeirosPassos(pathname);
  // Pulso de relacionamento: fora das rotas isentas de assinatura (funil de
  // pagamento — onboarding, assinar, upgrade —, que tem público e propósito
  // diferente do resto da área logada).
  const csatPulso = useCsatTrigger(
    "pulso_periodico",
    "pulso_relacionamento",
    !isentoDeAssinatura(pathname),
  );

  // Instrumentação do Founder Dashboard: cada tela da área logada vira um
  // feature_opened; o heartbeat mede a duração da sessão.
  useEffect(() => {
    void consumirLoginPendente().then((evento) => {
      // Cadastro pelo Google também conta como conversão no GA4 (FUN-09).
      if (evento === "signup") {
        gtagEvent("sign_up", { method: "google" });
        void supabase.auth.getUser().then(({ data }) => {
          const userId = data.user?.id;
          if (!userId) {
            tiktokCadastro("google", undefined, { email: data.user?.email });
            return pixelCadastro("google");
          }
          // Mesmo event_id no Pixel e na API de Conversões: o Meta conta uma vez.
          pixelCadastro("google", eventIdCadastro(userId));
          tiktokCadastro("google", eventIdCadastro(userId), { email: data.user?.email, userId });
          const fbp = lerFbp();
          // API de Conversões só com o aceite dos cookies de medição.
          if (hasConsent("analytics")) void registrarCadastroMeta({
            data: {
              consentimento: true,
              userId,
              metodo: "google",
              ...(fbp ? { fbp } : {}),
              url: `${window.location.origin}/auth/cadastro`,
            },
          }).catch(() => {});
        });
      }
    });
    registrarAberturaDeTela(pathname);
  }, [pathname]);
  useEffect(() => montarHeartbeat(), []);
  // Campo type="number" focado muda de valor com a rodinha do mouse quando a
  // pessoa rola a página por cima dele (01/11/2026: R$ 279 virou R$ 272 no
  // Editar produto sem ela ver). Rolou, o campo perde o foco e o valor fica.
  useEffect(() => {
    const soltar = () => {
      const el = document.activeElement;
      if (el instanceof HTMLInputElement && el.type === "number") el.blur();
    };
    document.addEventListener("wheel", soltar, { passive: true });
    return () => document.removeEventListener("wheel", soltar);
  }, []);
  // Avisos push (AND-06): só faz algo dentro do app Android. Tocar no aviso
  // abre a tela dele (/vendas, /painel).
  const router = useRouter();
  useEffect(() => {
    let desligar: (() => void) | undefined;
    let desmontou = false;
    void iniciarPush((rota) => router.history.push(rota))
      .then((d) => {
        if (desmontou) d();
        else desligar = d;
      })
      .catch((e: Error) => console.error("[push] Falha ao iniciar:", e.message));
    return () => {
      desmontou = true;
      desligar?.();
    };
  }, [router]);
  // Cadastro pelo Google vindo de landing de campanha: grava a origem na conta.
  useEffect(() => {
    void gravarOrigemDoOAuth();
  }, []);
  const appNativo = useAppNativo();
  const session = useSupabaseSession();
  const meta = useUserMeta();
  const comBarraApp = appNativo && pathname !== "/onboarding";

  return (
    <AssistenteProvider>
      <div className="flex min-h-screen flex-col md:flex-row">
        <a href="#main-content" className="skip-link">
          Pular para o conteúdo
        </a>
        {/* Onboarding é tela cheia, sem barra lateral (decisão da Sil, 05/10/2026):
          com o menu à vista dava pra sair no meio do fluxo. */}
        {/* No app Android (AND-07) a barra de abas embaixo substitui o menu
          lateral, e o Assistente mora na aba Mais em vez de flutuar por cima
          da barra. */}
        {pathname !== "/onboarding" && !appNativo && <Sidebar />}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Suporte e sino no topo, no computador (ONE-152). No celular o par
            mora na barra do menu (Sidebar) e, no app, na aba Mais. */}
          {pathname !== "/onboarding" && !appNativo && (
            <div className="hidden justify-end px-8 pt-3 md:flex">
              <AcoesTopo />
            </div>
          )}
          {pathname !== "/onboarding" && <FaixaTestePro pathname={pathname} />}
          <main
            id="main-content"
            tabIndex={-1}
            className="flex-1"
            style={
              comBarraApp
                ? {
                    paddingBottom: `calc(${ALTURA_BARRA_APP}px + env(safe-area-inset-bottom))`,
                  }
                : undefined
            }
          >
            <Outlet />
          </main>
        </div>
        {comBarraApp && (
          <BarraAbasApp pathname={pathname} userId={session.user?.id} plano={meta.plano} />
        )}
        {!appNativo && <AssistenteFlutuante pathname={pathname} />}
        <JanelaNovidades pausada={pathname === "/onboarding" || csatPulso.mostrar} />
        {csatPulso.mostrar && (
          <CsatPrompt
            pergunta="Como está sendo usar a Pólia One?"
            onFechar={csatPulso.fechar}
            onEnviar={csatPulso.enviar}
          />
        )}
      </div>
    </AssistenteProvider>
  );
}
