-- Liga o aviso na hora do pedido da Vitrine online (ONE-272). Entra depois do
-- teste da função pedido-novo num pedido da loja de teste (ver 20261202120000).
--
-- O gancho é catalogo_envios: só registrar_pedido_loja (Vitrine online) e
-- registrar_pedido_catalogo (site do Lab) gravam nela, no fim do pedido, já com
-- os itens. Pedido repetido volta antes e não chega aqui. Falha neste gatilho
-- nunca derruba a venda.
create or replace function public.aviso_externo_de_pedido_do_catalogo()
returns trigger
language plpgsql
security definer
set search_path = public
as $fn$
begin
  if new.venda_id is not null then
    begin
      perform public.disparar_pedido_novo(new.venda_id);
    exception when others then
      raise warning 'aviso_externo_de_pedido_do_catalogo: %', sqlerrm;
    end;
  end if;
  return new;
end;
$fn$;

revoke execute on function public.aviso_externo_de_pedido_do_catalogo() from public, anon, authenticated;

drop trigger if exists catalogo_envios_aviso_externo on public.catalogo_envios;
create trigger catalogo_envios_aviso_externo
  after insert on public.catalogo_envios
  for each row execute function public.aviso_externo_de_pedido_do_catalogo();
