-- Pedido entregue no marketplace vai sozinho para "Entregue" no quadro (VND-54).
-- shopee-sync, ml-sync e tiktok-sync chamam quando o canal informa a entrega.
-- Só anda para a frente e só mexe no andamento: o dinheiro continua "a receber",
-- porque o canal repassa depois. Venda sem andamento (anterior ao quadro) e
-- cancelada ficam como estão. entregue_em é gravado pelo gatilho vendas_entregue_em.

create or replace function public.entregar_venda_canal(
  p_user_id uuid,
  p_canal text,
  p_id_externo text
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if p_canal is null or p_canal not in ('tiktok_shop', 'shopee', 'mercado_livre') then
    raise exception 'Canal inválido' using errcode = 'check_violation';
  end if;
  update vendas
     set andamento = 'entregue'
   where user_id = p_user_id and canal = p_canal and id_externo = p_id_externo
     and status <> 'cancelada'
     and andamento in ('a_fazer', 'em_producao', 'pronto');
  return found;
end;
$$;

revoke all on function public.entregar_venda_canal(uuid, text, text)
  from public, anon, authenticated;
grant execute on function public.entregar_venda_canal(uuid, text, text) to service_role;
