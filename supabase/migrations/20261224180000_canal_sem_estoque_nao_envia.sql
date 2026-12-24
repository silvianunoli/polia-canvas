-- Peça por encomenda ligada a um anúncio (VND-46): produto que não controla estoque
-- na Pólia não manda saldo para o marketplace. Antes ia zero, e zero pausa o anúncio.
-- Mesma função de 20261024180000, com o filtro de produtos.controla_estoque.
create or replace function public.enfileirar_estoque_canal(p_sku_ids uuid[])
returns integer
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_total integer;
begin
  insert into canal_fila_estoque (user_id, canal, sku_id, pendente, pedido_em, tentativas, erro)
  select distinct v.user_id, v.canal, v.sku_id, true, now(), 0, null
    from anuncio_vinculos v
    join canal_conexoes c
      on c.user_id = v.user_id and c.canal = v.canal
     and c.status = 'conectada' and c.cuida_estoque
    join produto_skus s on s.id = v.sku_id
    join produtos p on p.id = s.produto_id and p.controla_estoque
   where v.sku_id = any (p_sku_ids) and v.sincroniza_estoque
  on conflict (canal, sku_id) do update
     set pendente = true, pedido_em = now(), tentativas = 0, erro = null;
  get diagnostics v_total = row_count;
  return v_total;
end;
$$;
