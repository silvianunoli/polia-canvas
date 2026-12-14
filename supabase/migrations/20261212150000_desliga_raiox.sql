-- Raio-x do mês desligado (decisão da Sil, 12/12/2026). Não apaga dado nenhum:
-- ia_raiox, ia_uso e ia_geracoes ficam como estão.
select cron.unschedule(jobid) from cron.job where jobname = 'raiox-mensal';

-- Avisos do sino que anunciam o Raio-x saem do ar (nunca apagar).
update public.novidades set ativa = false where link = '/raiox';
