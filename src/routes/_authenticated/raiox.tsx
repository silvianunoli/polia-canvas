import { createFileRoute, redirect } from "@tanstack/react-router";

// Raio-x do mês desligado em 12/12/2026 (decisão da Sil). A rota fica só pra link
// antigo (e-mail, favorito) cair no Painel. As leituras já geradas continuam
// guardadas em ia_raiox.
export const Route = createFileRoute("/_authenticated/raiox")({
  beforeLoad: () => {
    throw redirect({ to: "/painel", replace: true });
  },
});
