-- Taxa informada pelo marketplace no lugar da estimada (VND-50). O tiktok-sync lê
-- a previsão e o extrato do TikTok e chama ajustar_taxa_venda_canal.
--
-- taxa_origem: null = estimada pela Pólia (ou digitada na venda manual);
-- 'prevista' = o canal informou antes do repasse; 'real' = extrato fechado.

alter table public.vendas
  add column if not exists taxa_origem text,
  add column if not exists taxa_conferida_em timestamptz;

alter table public.vendas
  drop constraint if exists vendas_taxa_origem_check;
alter table public.vendas
  add constraint vendas_taxa_origem_check
  check (taxa_origem is null or taxa_origem in ('prevista', 'real'));

create or replace function public.ajustar_taxa_venda_canal(
  p_user_id uuid,
  p_canal text,
  p_id_externo text,
  p_receita numeric,
  p_taxa numeric,
  p_custo_envio numeric,
  p_origem text
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_venda public.vendas;
  v_taxa numeric := round(p_taxa, 2);
  v_envio numeric := round(p_custo_envio, 2);
  v_antes numeric;
begin
  if p_origem is null or p_origem not in ('prevista', 'real')
     or p_receita is null
     or v_taxa is null or v_taxa < 0 or v_taxa > 100000
     or v_envio is null or v_envio < 0 or v_envio > 100000 then
    raise exception 'Taxa do canal inválida' using errcode = 'check_violation';
  end if;

  select * into v_venda from vendas
    where user_id = p_user_id and canal = p_canal and id_externo = p_id_externo
    for update;
  if not found or v_venda.status = 'cancelada' then
    return false;
  end if;
  -- O extrato fechado não volta para previsão.
  if v_venda.taxa_origem = 'real' and p_origem = 'prevista' then
    return false;
  end if;
  -- Receita diferente do total (devolução, por exemplo): a taxa é de outra conta,
  -- e misturar as duas mostraria um lucro errado. Fica como estava.
  if abs(round(p_receita, 2) - v_venda.total) > 0.01 then
    return false;
  end if;

  v_antes := round(v_venda.total - v_venda.taxa_canal - coalesce(v_venda.custo_envio, 0), 2);
  update vendas
     set taxa_canal = v_taxa, custo_envio = v_envio, taxa_origem = p_origem
   where id = v_venda.id;

  -- Já recebida: o lançamento acompanha. Valor que ela editou no Financeiro fica.
  if v_venda.lancamento_id is not null then
    update lancamentos
       set valor = greatest(v_venda.total - v_taxa - v_envio, 0)
     where id = v_venda.lancamento_id and user_id = p_user_id and valor = v_antes;
  end if;
  return true;
end;
$$;

revoke all on function public.ajustar_taxa_venda_canal(uuid, text, text, numeric, numeric, numeric, text)
  from public, anon, authenticated;
grant execute on function public.ajustar_taxa_venda_canal(uuid, text, text, numeric, numeric, numeric, text)
  to service_role;
