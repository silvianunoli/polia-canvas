-- Pedido pago de marketplace (TikTok Shop, Mercado Livre, Shopee) entra no quadro
-- de Pedidos em "A fazer" (VND-09). Antes virava só venda, sem andamento. A data
-- de entrega é o prazo de postagem: 2 dias úteis depois da venda, sem contar
-- sábado e domingo (feriado não entra na conta; dá para mudar no pedido).
-- registrar_venda_canal é a mesma de 20261024220000, com andamento e entrega_em.

create or replace function public.dois_dias_uteis(p_data date)
returns date
language sql
immutable
set search_path = public
as $$
  select p_data + case extract(isodow from p_data)::int
    when 4 then 4  -- quinta: segunda
    when 5 then 4  -- sexta: terça
    when 6 then 3  -- sábado: terça
    else 2
  end;
$$;

create or replace function public.registrar_venda_canal(
  p_user_id uuid,
  p_canal text,
  p_id_externo text,
  p_data date,
  p_itens jsonb,
  p_taxa_canal numeric default 0,
  p_observacao text default null,
  p_custo_envio numeric default 0
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_id uuid;
  v_item jsonb;
  v_sku public.produto_skus;
  v_produto public.produtos;
  v_qtd integer;
  v_preco numeric;
  v_subtotal numeric := 0;
  v_custo numeric := 0;
  v_custo_conhecido boolean := true;
  v_custo_item numeric;
  v_taxa numeric := round(coalesce(p_taxa_canal, 0), 2);
  v_envio numeric := round(coalesce(p_custo_envio, 0), 2);
begin
  if p_user_id is null or p_canal not in ('tiktok_shop', 'shopee', 'mercado_livre')
     or nullif(btrim(p_id_externo), '') is null or char_length(p_id_externo) > 200 then
    raise exception 'Venda do canal inválida' using errcode = 'check_violation';
  end if;
  if p_itens is null or jsonb_typeof(p_itens) <> 'array'
     or jsonb_array_length(p_itens) = 0 or jsonb_array_length(p_itens) > 100 then
    raise exception 'Venda sem itens' using errcode = 'check_violation';
  end if;

  select id into v_id from vendas
    where user_id = p_user_id and canal = p_canal and id_externo = p_id_externo;
  if found then
    return v_id;
  end if;
  v_id := gen_random_uuid();

  -- Primeiro passe: valida e soma.
  for v_item in select * from jsonb_array_elements(p_itens) loop
    v_qtd := (v_item ->> 'quantidade')::integer;
    v_preco := round((v_item ->> 'preco_unitario')::numeric, 2);
    if v_qtd is null or v_qtd <= 0 or v_qtd > 100000 or v_preco is null or v_preco < 0 then
      raise exception 'Item com quantidade ou preço inválido' using errcode = 'check_violation';
    end if;
    v_subtotal := v_subtotal + v_qtd * v_preco;
  end loop;
  if v_taxa < 0 or v_envio < 0 then
    raise exception 'Valor negativo' using errcode = 'check_violation';
  end if;
  v_taxa := least(v_taxa, v_subtotal);
  -- O frete pode passar do preço (produto barato, envio caro): fica o valor real,
  -- só com o teto da coluna.
  v_envio := least(v_envio, 100000);

  begin
    insert into vendas (
      id, user_id, canal, id_externo, data, status, categoria,
      subtotal, desconto, frete, taxa_canal, custo_envio, total, observacao,
      andamento, entrega_em
    ) values (
      v_id, p_user_id, p_canal, p_id_externo, p_data, 'a_receber', 'Venda de produto',
      v_subtotal, 0, 0, v_taxa, v_envio, v_subtotal, left(nullif(btrim(p_observacao), ''), 500),
      'a_fazer', dois_dias_uteis(p_data)
    );
  exception when unique_violation then
    -- O mesmo pedido chegou duas vezes ao mesmo tempo: a outra chamada já registrou.
    select id into v_id from vendas
      where user_id = p_user_id and canal = p_canal and id_externo = p_id_externo;
    return v_id;
  end;

  -- Segundo passe: itens, custo e estoque.
  for v_item in select * from jsonb_array_elements(p_itens) loop
    v_qtd := (v_item ->> 'quantidade')::integer;
    v_preco := round((v_item ->> 'preco_unitario')::numeric, 2);
    v_sku := null;
    v_produto := null;
    if v_item ->> 'sku_id' is not null then
      select * into v_sku from produto_skus
        where id = (v_item ->> 'sku_id')::uuid and user_id = p_user_id and not arquivado
        for update;
      if found then
        select * into v_produto from produtos
          where id = v_sku.produto_id and user_id = p_user_id and not arquivado
          for share;
      end if;
    end if;

    if v_produto.id is not null then
      v_custo_item := custo_do_item(v_produto, p_user_id);
      insert into venda_itens (
        user_id, venda_id, produto_id, sku_id, produto_nome, variacao, quantidade,
        preco_unitario, custo_unitario
      ) values (
        p_user_id, v_id, v_produto.id, v_sku.id, v_produto.nome, v_sku.variacao, v_qtd,
        v_preco, v_custo_item
      );
      if v_produto.controla_estoque then
        insert into estoque_movimentos (user_id, sku_id, tipo, quantidade, venda_id)
        values (p_user_id, v_sku.id, 'venda', -v_qtd, v_id);
      end if;
    else
      -- Anúncio ainda sem produto da Pólia: a venda conta, o estoque não mexe.
      v_custo_item := null;
      insert into venda_itens (
        user_id, venda_id, produto_id, sku_id, produto_nome, variacao, quantidade,
        preco_unitario, custo_unitario
      ) values (
        p_user_id, v_id, null, null,
        left(coalesce(nullif(btrim(v_item ->> 'nome'), ''), 'Anúncio sem produto ligado'), 200),
        left(nullif(btrim(v_item ->> 'variacao'), ''), 80), v_qtd, v_preco, null
      );
    end if;

    if v_custo_item is null then
      v_custo_conhecido := false;
    else
      v_custo := v_custo + v_qtd * v_custo_item;
    end if;
  end loop;

  update vendas
     set custo_total = case when v_custo_conhecido then round(v_custo, 2) else null end
   where id = v_id;
  return v_id;
end;
$$;
