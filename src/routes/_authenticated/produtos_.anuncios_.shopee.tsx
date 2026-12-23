import { createFileRoute } from "@tanstack/react-router";
import { LigarAnunciosCanal } from "@/components/configuracoes/LigarAnunciosCanal";
import { CHAVE_STATUS_SHOPEE } from "@/hooks/useCanaisConectados";
import {
  listarAnunciosShopee,
  salvarVinculosShopee,
  trazerDetalhesShopee,
} from "@/lib/shopeeAnuncios.functions";

// Prévia de ligar anúncios da Shopee aos produtos da Pólia (Fase 3b, VND-17).
// Mesma tela do TikTok Shop e do Mercado Livre.

export const Route = createFileRoute("/_authenticated/produtos_/anuncios_/shopee")({
  head: () => ({ meta: [{ title: "Ligar anúncios da Shopee · Pólia One" }] }),
  component: () => (
    <LigarAnunciosCanal
      nomeCanal="Shopee"
      nomeCurto="Shopee"
      artigo="a"
      chaveAnuncios="shopee-anuncios"
      chaveStatus={CHAVE_STATUS_SHOPEE}
      listar={() => listarAnunciosShopee()}
      salvar={salvarVinculosShopee}
      completar={trazerDetalhesShopee}
      descontaAcrescimo
    />
  ),
});
