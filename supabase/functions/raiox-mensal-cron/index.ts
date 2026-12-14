// Raio-x do mês desligado em 12/12/2026 (decisão da Sil). O cron 'raiox-mensal'
// saiu na migration 20261212150000. Esta resposta fica no ar pra chamada antiga
// não gerar leitura nem mandar e-mail. O código anterior está no histórico do git,
// e as leituras já geradas continuam em public.ia_raiox.
Deno.serve(
  () =>
    new Response(JSON.stringify({ ok: false, motivo: "desligado" }), {
      status: 410,
      headers: { "Content-Type": "application/json" },
    }),
);
