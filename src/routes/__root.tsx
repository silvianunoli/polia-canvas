import type { ReactNode } from "react";
import { useEffect } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  useRouterState,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { Toaster } from "sonner";
import { supabase } from "@/integrations/supabase/client";

import { CookieConsent } from "@/components/ui/CookieConsent";
import { GoogleAnalytics } from "@/components/GoogleAnalytics";
import { MetaPixel } from "@/components/MetaPixel";
import { pixelPageView } from "@/lib/metaPixel";
import { TiktokPixel } from "@/components/TiktokPixel";
import { tiktokCliqueEmLink, tiktokPageView, tiktokViewContent } from "@/lib/tiktokPixel";
import { ErrorPage, type ErrorPageProps } from "@/components/layout/ErrorPage";
import { SiteErrorPage } from "@/components/layout/SiteErrorPage";
import { DiagnosticPanel } from "@/components/DiagnosticPanel";
import { useOnlineStatus } from "@/hooks/useOnlineStatus";
import { useSupabaseSession } from "@/hooks/useSupabaseSession";
import { track } from "@/lib/analytics";
import { logErroCliente } from "@/lib/error-log";
import { recarregarSeVersaoAntiga } from "@/lib/versao-antiga";
import { toastErro, toastInfo } from "@/lib/toast";
import { esconderAberturaDoApp, ouvirLinksDoApp } from "@/lib/appNativo";
import { lerLinkComErro } from "@/lib/linkComErro";
import { urlCanonica } from "@/lib/seo";
import { jsonLdOrganization, jsonLdWebSite, tagJsonLd } from "@/lib/jsonld";

import appCss from "../styles.css?url";

const MODO_MANUTENCAO = import.meta.env.VITE_MODO_MANUTENCAO === "true";

// URL absoluta e no domínio próprio: o WhatsApp, o LinkedIn e o X não
// resolvem caminho relativo em og:image.
const OG_IMAGE = urlCanonica("/marketing/og-compartilhamento.jpg");

// Rotas compartilhadas (404/500/manutenção/offline) têm duas peles: quem está
// deslogada vê o chrome do site (cabeçalho/rodapé); quem está logada vê a
// versão mínima sem navegação (já era assim). Enquanto a sessão ainda carrega,
// mostra a mínima pra não trocar de chrome no meio do carregamento.
function AutoChromeErrorPage(props: ErrorPageProps) {
  const { user, loading } = useSupabaseSession();
  if (!loading && !user) return <SiteErrorPage {...props} />;
  return <ErrorPage {...props} />;
}

function NotFoundComponent() {
  return <AutoChromeErrorPage code="404" />;
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  const errorId = crypto.randomUUID().slice(0, 8);
  console.error(`[${errorId}]`, error);
  useEffect(() => {
    logErroCliente(
      error instanceof Error ? error.message : String(error),
      error instanceof Error ? error.stack : undefined,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const router = useRouter();
  return (
    <AutoChromeErrorPage
      code="500"
      errorId={errorId}
      primaryAction={{
        label: "Tentar de novo",
        onClick: () => {
          router.invalidate();
          reset();
        },
      }}
    />
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: ({ matches }) => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Pólia" },
      {
        name: "description",
        content: "Pólia, plataforma guiada para mulheres empreendedoras brasileiras.",
      },
      { name: "author", content: "Pólia" },
      { property: "og:title", content: "Pólia" },
      {
        property: "og:description",
        content: "Pólia, plataforma guiada para mulheres empreendedoras brasileiras.",
      },
      { property: "og:type", content: "website" },
      { property: "og:url", content: urlCanonica("/") },
      { property: "og:site_name", content: "Pólia" },
      { property: "og:locale", content: "pt_BR" },
      // A imagem tem 1200x630, o formato que pede o card grande. Com
      // "summary" o compartilhamento saía com uma miniatura quadrada.
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "Pólia" },
      {
        name: "twitter:description",
        content: "Pólia, plataforma guiada para mulheres empreendedoras brasileiras.",
      },
      // A imagem de compartilhamento apontava pra um PNG de preview do Lovable
      // num bucket r2.dev que não é nosso: link de terceiro, que some sem
      // aviso e não tem nada da marca. Agora é arquivo próprio, servido do
      // domínio próprio. Peça interina: quando a definitiva ficar pronta,
      // basta substituir o arquivo mantendo o nome, sem tocar em código.
      { property: "og:image", content: OG_IMAGE },
      { name: "twitter:image", content: OG_IMAGE },
    ],
    links: [
      // Na Vitrine online, quem põe o ícone é o layout da loja (o dela ou o da Pólia).
      ...(matches.some((m) => (m.routeId as string).startsWith("/loja/$slug"))
        ? []
        : [{ rel: "icon", type: "image/svg+xml", href: "/favicon.svg" }]),
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      // Mesmo tratamento do Google Fonts: adianta a conexão TLS pro domínio que
      // serve o CSS da Cabinet Grotesk. Cobre só `api.fontshare.com` (o único
      // host da Fontshare que este arquivo conhece) — se o @font-face que essa
      // folha devolve apontar pra outro subdomínio da Fontshare pro arquivo da
      // fonte em si, esse preconnect não alcança; confirmar isso pede inspecionar
      // a resposta real do endpoint, que este ambiente não tem como fazer.
      { rel: "preconnect", href: "https://api.fontshare.com" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@1,9..144,400..600&family=Inter:wght@400;500;600;700&family=DM+Sans:wght@700&display=swap",
      },
      {
        rel: "stylesheet",
        href: "https://api.fontshare.com/v2/css?f[]=cabinet-grotesk@400,500,600,700&display=swap",
      },
      {
        rel: "stylesheet",
        href: appCss,
      },
    ],
    // Quem é a marca e qual é o site oficial dela, em todas as rotas.
    scripts: [tagJsonLd(jsonLdOrganization()), tagJsonLd(jsonLdWebSite())],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const router = useRouter();
  const { queryClient } = Route.useRouteContext();
  const online = useOnlineStatus();

  // Pageview automático em toda página, pública ou logada — um hook aqui
  // no root cobre todas as rotas, sem precisar instrumentar cada uma.
  // pixelPageView() segue o mesmo gatilho (troca de pathname), com dedup
  // próprio por pathname pra não duplicar no carregamento inicial.
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  // Loja do catálogo (/loja/*) é da cliente da Pólia One, não da Pólia: sem
  // banner de cookie, GA e pixels da Pólia ali, senão a compradora dela entra
  // nas audiências de anúncio da Pólia.
  const naLoja = pathname.startsWith("/loja/");
  useEffect(() => {
    if (naLoja) return;
    track("pageview");
    pixelPageView(pathname);
    tiktokPageView(pathname);
  }, [pathname, naLoja]);

  // ViewContent do TikTok em toda página pública: landing nova entra sozinha,
  // sem lista pra manter. Página da área logada (_authenticated) nunca conta.
  const areaLogada = useRouterState({
    select: (s) => s.matches.some((m) => m.routeId.startsWith("/_authenticated")),
  });
  useEffect(() => {
    if (!areaLogada && !naLoja) tiktokViewContent(pathname);
  }, [pathname, areaLogada, naLoja]);

  // Clique instrumentado por delegação: qualquer elemento com data-track vira
  // evento sem precisar importar/chamar track() em cada botão. Ver plano de
  // tagueamento — data-track-props é um JSON opcional com propriedades extras.
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (window.location.pathname.startsWith("/loja/")) return;
      // TikTok lê o destino de qualquer link (cadastro, plano), com ou sem data-track.
      const link = target.closest<HTMLAnchorElement>("a[href]");
      if (link) tiktokCliqueEmLink(link.href);
      const el = target.closest<HTMLElement>("[data-track]");
      if (!el) return;
      const elemento = el.getAttribute("data-track");
      if (!elemento) return;
      const propsRaw = el.getAttribute("data-track-props");
      let props: Record<string, unknown> = {};
      if (propsRaw) {
        try {
          props = JSON.parse(propsRaw);
        } catch {
          // Atributo mal formado não pode quebrar o clique da usuária.
        }
      }
      track("click", { elemento, ...props });
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);

  // Captura erro de JS não tratado e promise rejeitada fora da árvore React
  // (o ErrorComponent do router já cobre erro de rota/loader).
  useEffect(() => {
    const onError = (event: ErrorEvent) => {
      logErroCliente(event.message, event.error?.stack);
    };
    const onRejection = (event: PromiseRejectionEvent) => {
      const reason = event.reason;
      logErroCliente(
        reason instanceof Error ? reason.message : String(reason),
        reason instanceof Error ? reason.stack : undefined,
      );
    };
    // Aba aberta antes de um deploy: o pedaço da página que ela pede não existe
    // mais. Recarrega uma vez e pega a versão nova (FND-14).
    const onPreloadError = (event: Event) => {
      const storage = (() => {
        try {
          return window.sessionStorage;
        } catch {
          return undefined;
        }
      })();
      if (recarregarSeVersaoAntiga(storage, () => window.location.reload())) {
        event.preventDefault();
      }
    };
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    window.addEventListener("vite:preloadError", onPreloadError);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
      window.removeEventListener("vite:preloadError", onPreloadError);
    };
  }, []);

  useEffect(() => {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(() => {
      router.invalidate();
      queryClient.invalidateQueries();
    });
    return () => subscription.unsubscribe();
  }, [router, queryClient]);

  // App Android (AND-09): a volta do "Entrar com Google" (pelo navegador do
  // celular) e os links de e-mail do nosso domínio chegam como "o app foi
  // aberto por um link". Fora do app, ouvirLinksDoApp não liga nada.
  useEffect(
    () =>
      ouvirLinksDoApp({
        navegar: (caminho) => router.history.push(caminho),
        erro: (mensagem) => toastErro(mensagem),
      }),
    [router],
  );

  // App Android (AND-10): a primeira página pintou, a abertura com a marca sai.
  useEffect(() => esconderAberturaDoApp(), []);

  // Link de confirmação de e-mail vencido/já usado: o Supabase volta com o
  // erro no hash da URL (não dá pro servidor ver, só o client). O link de
  // confirmação e o magiclink do lembrete apontam pro /painel; links antigos
  // ainda chegam no /onboarding. A regra mora em lerLinkComErro (vencido vai
  // pra /auth/link-expirado, desistência no Google vai pra entrada com aviso
  // neutro; criar-senha e redefinir-senha tratam o próprio caso). Rota da área
  // logada sem sessão é pega antes, no guard do _authenticated, que já leva
  // pro mesmo lugar: aqui sobra rota pública e quem já tem sessão.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const caso = lerLinkComErro(
      window.location.pathname,
      window.location.hash,
      window.location.search,
    );
    if (caso === "link-vencido") {
      router.navigate({ to: "/auth/link-expirado", search: { tipo: "confirmacao" } });
    } else if (caso === "entrada-cancelada") {
      router.navigate({
        to: "/auth/login",
        search: { motivo: "entrada-cancelada" },
        replace: true,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      {MODO_MANUTENCAO ? (
        <AutoChromeErrorPage code="manutencao" />
      ) : (
        <>
          {!online && (
            <AutoChromeErrorPage
              code="offline"
              primaryAction={{
                label: "Tentar de novo",
                // Recarregar sem internet derrubava a página e o que estava
                // digitado. Só recarrega se o navegador já vê conexão.
                onClick: () => {
                  if (navigator.onLine) window.location.reload();
                  else
                    toastInfo(
                      "A conexão ainda não voltou. O que estava na tela continua guardado aqui.",
                    );
                },
              }}
            />
          )}
          {/* QA-14: a página fica montada (só escondida) por baixo da tela de
              offline. Antes ela era trocada pela tela de offline, o formulário
              desmontava e o texto ainda não salvo se perdia. display:contents
              não muda o layout de nenhuma página quando está online. */}
          <div style={{ display: online ? "contents" : "none" }}>
            <Outlet />
          </div>
        </>
      )}
      <Toaster
        position="bottom-right"
        // Acima do balão do Assistente (56px + 24px de margem), que mora no
        // mesmo canto desde 05/10/2026.
        offset={{ bottom: 92, right: 24 }}
        mobileOffset={{ bottom: 88, right: 16 }}
        theme="light"
        toastOptions={{
          classNames: {
            // Fundo colorido por tipo (pedido da Sil, 05/10/2026): no branco o
            // toast de sucesso e o de erro ficavam iguais de longe. Texto em
            // tinta nos três pra manter o contraste; a cor fica no fundo,
            // na borda e no ícone.
            toast: "polia-v3 rounded-lg border font-sans",
            title: "!text-[var(--ink)]",
            description: "!text-[var(--ink-soft)]",
            success:
              "!bg-[var(--secondary-light)] !border-[var(--secondary)] [&_[data-icon]]:!text-[var(--secondary-text)]",
            error:
              "!bg-[var(--danger-soft)] !border-[var(--danger)] [&_[data-icon]]:!text-[var(--danger)]",
            info: "!bg-[var(--surface)] !border-[var(--line)]",
            default: "!bg-[var(--surface)] !border-[var(--line)]",
          },
        }}
      />
      {!naLoja && (
        <>
          <CookieConsent />
          <GoogleAnalytics />
          <MetaPixel />
          <TiktokPixel />
        </>
      )}
      {import.meta.env.DEV && <DiagnosticPanel />}
    </QueryClientProvider>
  );
}
