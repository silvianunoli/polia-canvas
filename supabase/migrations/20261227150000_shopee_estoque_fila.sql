-- Fase 3b, etapa 3b.5 (VND-17): o estoque da Pólia atualiza a Shopee.
-- A fila (canal_fila_estoque), os gatilhos e enfileirar_estoque_canal já servem a
-- todos os canais. Falta só o cron da Shopee contar estoque pendente como trabalho.
-- Publicar o shopee-sync ANTES desta migration: a versão antiga não lê essa fila.
create or replace function public.disparar_shopee_sync()
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $fn$
declare
  segredo text;
begin
  if not exists (
       select 1 from canal_eventos
        where canal = 'shopee' and processado_em is null and tentativas < 5
     )
     and not exists (
       select 1 from canal_fila_estoque
        where canal = 'shopee' and pendente and tentativas < 5
     )
     and not exists (
       select 1 from canal_conexoes
        where canal = 'shopee' and status = 'conectada'
          and coalesce(greatest(ultimo_sync, varredura_tentada_em), '-infinity')
              < now() - interval '15 minutes'
     ) then
    return;
  end if;
  select decrypted_secret into segredo
    from vault.decrypted_secrets where name = 'shopee_sync_secret';
  if segredo is not null then
    perform net.http_post(
      url := 'https://egzwkyqpkexgrhbxwcvb.supabase.co/functions/v1/shopee-sync',
      headers := jsonb_build_object(
        'Content-Type', 'application/json', 'x-shopee-sync-secret', segredo
      )
    );
  end if;
end;
$fn$;
revoke all on function public.disparar_shopee_sync() from public, anon, authenticated;
