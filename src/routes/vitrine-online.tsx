import { createFileRoute, useLocation } from "@tanstack/react-router";
import { linkCanonico } from "@/lib/seo";
import { lerFbclidDaQuery, lerUtmsDaQuery } from "@/lib/origemCampanha";
import { HeaderCampanha, type BuscaCadastro } from "@/components/landing/BlocosLanding";
import { PaginaVitrine } from "@/components/landing/PaginaVitrine";

// Landing da Vitrine online (GRW-108, 02/12/2026): vende a Vitrine e mostra só o
// plano Vitrine. Recebe o tráfego do anúncio em vídeo da Vitrine (GRW-107). Topo de
// campanha, sem menu, pra não abrir saída. O botão leva pro /planos com o Vitrine
// já escolhido; lá os três planos continuam à mostra (decisão da Sil, 02/12/2026).
// No texto visível a página chama o recurso de "Catálogo online" (Sil, 02/12/2026);
// o endereço e a origem `vitrine-online` ficaram, pra não quebrar link já divulgado.

const TITULO = "Catálogo online · A loja da sua marca, com pedido direto no WhatsApp";
const DESCRICAO =
  "Monte o catálogo online da sua marca na Pólia One: fotos, preço, cores e carrinho. A cliente escolhe sozinha e o pedido chega organizado no seu WhatsApp. Com 7 dias de garantia.";

export const Route = createFileRoute("/vitrine-online")({
  // Sem validateSearch de propósito: as UTMs são lidas da query crua (lerUtmsDaQuery),
  // porque o router faria JSON.parse e um ID de anúncio longo perderia dígito.
  head: () => ({
    meta: [
      { title: TITULO },
      { name: "description", content: DESCRICAO },
      { property: "og:title", content: TITULO },
      { property: "og:description", content: DESCRICAO },
      // Página de campanha: fora do índice e do sitemap, como as outras landings.
      { name: "robots", content: "noindex, follow" },
    ],
    links: [linkCanonico("/vitrine-online")],
  }),
  component: VitrineOnline,
});

function VitrineOnline() {
  const searchStr = useLocation({ select: (l) => l.searchStr });
  const fbclid = lerFbclidDaQuery(searchStr);
  const busca: BuscaCadastro = {
    origem: "vitrine-online",
    ...lerUtmsDaQuery(searchStr),
    ...(fbclid ? { fbclid } : {}),
  };

  return (
    <div className="polia-v3 min-h-screen bg-[var(--bg)] text-[var(--ink)]">
      <HeaderCampanha busca={busca} rotuloBotao="Quero o meu catálogo" />
      <PaginaVitrine busca={busca} />
    </div>
  );
}
