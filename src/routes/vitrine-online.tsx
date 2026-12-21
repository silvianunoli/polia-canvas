import { createFileRoute, useLocation } from "@tanstack/react-router";
import { jsonLdBreadcrumb, jsonLdFaq, tagJsonLd } from "@/lib/jsonld";
import { linkCanonico, urlCanonica } from "@/lib/seo";
import { lerFbclidDaQuery, lerUtmsDaQuery } from "@/lib/origemCampanha";
import { HeaderCampanha, type BuscaCadastro } from "@/components/landing/BlocosLanding";
import { BotaoPrecos, PaginaCatalogo } from "@/components/landing/catalogo/PaginaCatalogo";
import { CONTEUDO_GERAL } from "@/components/landing/catalogo/conteudo";

// Landing do catálogo virtual (briefing da Sil de 17/12/2026, compactada em 18/12). Topo de
// campanha, sem menu, pra não abrir saída. Diferente das outras landings de campanha,
// esta entra no Google (pedido do briefing): sem noindex, no sitemap e com dados
// estruturados das perguntas. O endereço e a origem `vitrine-online` ficaram, pra não
// quebrar link já divulgado nem a série do analytics.
//
// Landing de segmento nova: outro conteúdo em conteudo.ts e uma rota igual a esta.

const { seo, caminho, origem, perguntas } = CONTEUDO_GERAL;

export const Route = createFileRoute("/vitrine-online")({
  // Sem validateSearch de propósito: as UTMs são lidas da query crua (lerUtmsDaQuery),
  // porque o router faria JSON.parse e um ID de anúncio longo perderia dígito.
  head: () => ({
    meta: [
      { title: seo.titulo },
      { name: "description", content: seo.descricao },
      { property: "og:title", content: seo.titulo },
      { property: "og:description", content: seo.descricao },
      { property: "og:url", content: urlCanonica(caminho) },
    ],
    links: [linkCanonico(caminho)],
    scripts: [
      tagJsonLd(jsonLdFaq(perguntas)),
      tagJsonLd(
        jsonLdBreadcrumb([
          { nome: "Início", url: urlCanonica("/") },
          { nome: "Catálogo virtual", url: urlCanonica(caminho) },
        ]),
      ),
    ],
  }),
  component: VitrineOnline,
});

function VitrineOnline() {
  const searchStr = useLocation({ select: (l) => l.searchStr });
  const fbclid = lerFbclidDaQuery(searchStr);
  const busca: BuscaCadastro = {
    origem,
    ...lerUtmsDaQuery(searchStr),
    ...(fbclid ? { fbclid } : {}),
  };

  return (
    <div className="polia-v3 min-h-screen bg-[var(--bg)] text-[var(--ink)]">
      <HeaderCampanha
        busca={busca}
        baixoNoCelular
        botao={
          <BotaoPrecos origem={origem} contexto="header" compacto>
            Quero meu catálogo
          </BotaoPrecos>
        }
      />
      <PaginaCatalogo conteudo={CONTEUDO_GERAL} busca={busca} />
    </div>
  );
}
