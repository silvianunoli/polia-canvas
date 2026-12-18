-- PAY-66: agenda o aviso de nota pra emitir, todo dia às 9h de Brasília (12h
-- UTC). Aplicar só depois da função notas-a-emitir publicada e do e-mail de
-- teste aprovado pela Sil.
select cron.schedule('notas-a-emitir', '0 12 * * *', $$select public.disparar_notas_a_emitir()$$);
