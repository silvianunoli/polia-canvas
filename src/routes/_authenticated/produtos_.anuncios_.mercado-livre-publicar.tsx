import { createFileRoute } from "@tanstack/react-router";
import { AnunciarNoMercadoLivre } from "@/components/configuracoes/AnunciarNoMercadoLivre";

// Criar no Mercado Livre o anúncio de um produto da Pólia, pausado (VND-46).

export const Route = createFileRoute("/_authenticated/produtos_/anuncios_/mercado-livre-publicar")({
  head: () => ({ meta: [{ title: "Anunciar no Mercado Livre · Pólia One" }] }),
  component: AnunciarNoMercadoLivre,
});
