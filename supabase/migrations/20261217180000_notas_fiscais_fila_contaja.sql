-- PAY-66 (17/12/2026): a NFE.io saiu e a nota passa a ser emitida à mão na
-- Contajá. notas_fiscais vira fila: pendente -> emitida (marcada no office), e
-- reembolso vira cancelada (antes de sair) ou a_cancelar (depois de sair).
-- As colunas nfeio_id, nfeio_status e tentativas ficam como histórico.

alter table public.notas_fiscais
  add column if not exists pago_em timestamptz,
  add column if not exists avisar_em date,
  add column if not exists avisada_em timestamptz,
  add column if not exists numero_nota text;

alter table public.notas_fiscais drop constraint if exists notas_fiscais_status_check;
update public.notas_fiscais set status = 'pendente' where status in ('emitindo', 'erro_emissao');
update public.notas_fiscais set status = 'a_cancelar' where status = 'erro_cancelamento';
alter table public.notas_fiscais
  alter column status set default 'pendente',
  add constraint notas_fiscais_status_check
    check (status in ('pendente', 'emitida', 'cancelada', 'a_cancelar'));

do $$
begin
  if not exists (select 1 from vault.secrets where name = 'notas_a_emitir_secret') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'notas_a_emitir_secret');
  end if;
end $$;

create or replace function public.conferir_segredo_notas_a_emitir(p_segredo text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select decrypted_secret = p_segredo from vault.decrypted_secrets
      where name = 'notas_a_emitir_secret'),
    false
  );
$$;

revoke all on function public.conferir_segredo_notas_a_emitir(text) from public, anon, authenticated;
grant execute on function public.conferir_segredo_notas_a_emitir(text) to service_role;

-- Só chama a função quando há algo na fila, ou no dia 1 (conferência do mês).
create or replace function public.disparar_notas_a_emitir()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  segredo text;
begin
  if extract(day from (now() at time zone 'America/Sao_Paulo')) <> 1 and not exists (
    select 1 from public.notas_fiscais where status in ('pendente', 'a_cancelar')
  ) then
    return;
  end if;
  select decrypted_secret into segredo from vault.decrypted_secrets
    where name = 'notas_a_emitir_secret';
  if segredo is not null then
    perform net.http_post(
      url := 'https://egzwkyqpkexgrhbxwcvb.supabase.co/functions/v1/notas-a-emitir',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-notas-a-emitir-secret', segredo),
      body := '{}'::jsonb
    );
  end if;
end;
$$;

revoke all on function public.disparar_notas_a_emitir() from public, anon, authenticated;
