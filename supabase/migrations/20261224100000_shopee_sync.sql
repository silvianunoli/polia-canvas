-- Fase 3b, etapa 3b.4 (VND-17): pedido pago na Shopee vira venda na Pólia.
-- Plano: docs/plano-fase3b-shopee.md.
--
-- Caminho: aviso order_status_push → edge function shopee-webhook (põe o pedido em
-- canal_eventos) → pg_cron a cada minuto chama disparar_shopee_sync() → edge function
-- shopee-sync busca o pedido e chama registrar_venda_canal ou cancelar_venda_canal.
-- A varredura de 15 minutos (no shopee-sync) cobre aviso perdido.
--
-- As tabelas e as RPCs de venda já aceitam 'shopee'. Aqui entram só o segredo, a
-- conferência e o cron próprios. Publicar o shopee-sync ANTES desta migration.

do $$
begin
  if not exists (select 1 from vault.secrets where name = 'shopee_sync_secret') then
    perform vault.create_secret(
      encode(extensions.gen_random_bytes(32), 'hex'), 'shopee_sync_secret'
    );
  end if;
end $$;

create or replace function public.conferir_segredo_shopee_sync(p_segredo text)
returns boolean
language sql
security definer
set search_path = ''
stable
as $fn$
  select coalesce(
    (select decrypted_secret = p_segredo
       from vault.decrypted_secrets where name = 'shopee_sync_secret'),
    false
  );
$fn$;
revoke all on function public.conferir_segredo_shopee_sync(text) from public, anon, authenticated;
grant execute on function public.conferir_segredo_shopee_sync(text) to service_role;

-- Trabalho = pedido da Shopee na fila, ou loja conectada sem varredura há 15 minutos.
-- A fila de estoque entra na etapa 3b.5.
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

select cron.unschedule('shopee-sync')
 where exists (select 1 from cron.job where jobname = 'shopee-sync');
select cron.schedule('shopee-sync', '* * * * *', $$select public.disparar_shopee_sync()$$);
