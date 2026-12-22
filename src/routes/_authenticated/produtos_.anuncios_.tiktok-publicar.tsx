import { createFileRoute } from "@tanstack/react-router";
import { AnunciarNoTiktok } from "@/components/configuracoes/AnunciarNoTiktok";

// Enviar um produto da Pólia como rascunho para o TikTok Shop (Fase 7, VND-09).

export const Route = createFileRoute("/_authenticated/produtos_/anuncios_/tiktok-publicar")({
  head: () => ({ meta: [{ title: "Anunciar no TikTok · Pólia One" }] }),
  component: AnunciarNoTiktok,
});
