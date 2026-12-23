import { createFileRoute } from "@tanstack/react-router";
import { AnunciarNaShopee } from "@/components/configuracoes/AnunciarNaShopee";

// Criar anúncio pausado na Shopee a partir de um produto da Pólia, e atualizar
// depois (VND-47).

export const Route = createFileRoute("/_authenticated/produtos_/anuncios_/shopee-publicar")({
  head: () => ({ meta: [{ title: "Anunciar na Shopee · Pólia One" }] }),
  component: AnunciarNaShopee,
});
