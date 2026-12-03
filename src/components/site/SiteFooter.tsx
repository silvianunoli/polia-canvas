import { Link } from "@tanstack/react-router";
import { PoliaWordmark } from "@/components/brand/PoliaLogo";
import { HOSTNAME_CANONICO } from "@/lib/seo";

const LINK_RODAPE =
  "inline-flex min-h-[44px] items-center no-underline transition-colors hover:text-[var(--bg)]";

/**
 * Rodapé de todas as páginas públicas. `semMargemTopo` é pra quando a seção
 * anterior já encosta nele (a home fecha assim).
 */
export function SiteFooter({ semMargemTopo = false }: { semMargemTopo?: boolean } = {}) {
  return (
    <footer
      className={`polia-v3 bg-[var(--ink)] pb-8 pt-[clamp(48px,6vw,64px)] text-[14px] text-[var(--bg)]/75 ${
        semMargemTopo ? "" : "mt-[clamp(48px,6vw,64px)]"
      }`}
    >
      <div className="mx-auto w-full max-w-[1200px] px-[clamp(20px,4vw,48px)]">
        <div className="flex flex-wrap items-start justify-between gap-8">
          <div>
            <PoliaWordmark variant="dark" className="h-6 w-auto" />
            <p className="mt-3">Confiar na marca é o que sustenta o lucro.</p>
          </div>
          {/* Cada link tem 44px de altura (piso de toque). O -my-3 e o gap-y-0 compensam:
              o texto fica onde estava, só a área de toque cresce. */}
          <nav className="-my-3 flex flex-wrap gap-x-6 gap-y-0" aria-label="Links do rodapé">
            <Link to="/sobre" className={LINK_RODAPE}>
              Sobre
            </Link>
            <Link to="/blog" className={LINK_RODAPE}>
              Blog
            </Link>
            <Link to="/ajuda" className={LINK_RODAPE}>
              Ajuda
            </Link>
            <Link to="/termos" className={LINK_RODAPE}>
              Termos
            </Link>
            <Link to="/privacidade" className={LINK_RODAPE}>
              Privacidade
            </Link>
          </nav>
        </div>
        <div className="mt-[clamp(48px,6vw,64px)] flex flex-wrap justify-between gap-4 border-t border-white/15 pt-6 text-[12px]">
          {/* Razão social nova desde 06/10/2026 (antes Silvia Nunoli Soluções Digitais ME). */}
          <span>
            {HOSTNAME_CANONICO} · feita no Brasil · Nunoli Soluções Digitais Ltda · CNPJ
            18.305.925/0001-06
          </span>
          <span>
            Desenvolvido por{" "}
            <a
              href="https://lab.usepolia.com.br/"
              className="underline decoration-[var(--secondary)] decoration-2 underline-offset-[3px] transition-colors hover:text-[var(--bg)]"
            >
              Pólia Lab
            </a>
          </span>
        </div>
      </div>
    </footer>
  );
}
