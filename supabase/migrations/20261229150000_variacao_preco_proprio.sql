-- Variação com preço próprio para toda conta (ONE-288, 29/12/2026).
-- produto_skus.preco_venda já existia (Loja da marca). Aqui: o cadastro comum
-- grava o preço, a variação existe mesmo sem controle de estoque, a venda lê o
-- preço pela view e o pedido da Vitrine online cobra o da variação. Preço vazio
-- continua sendo o preço que vale no produto.

-- security_invoker precisa ser repetido: sem ele a view deixaria de respeitar a RLS.
create or replace view public.estoque_saldos
with (security_invoker = true) as
select
  s.id as sku_id,
  s.user_id,
  s.produto_id,
  s.variacao,
  s.sku,
  s.estoque_minimo,
  coalesce(sum(m.quantidade), 0)::integer as saldo,
  s.ean,
  s.preco_venda
from public.produto_skus s
left join public.estoque_movimentos m on m.sku_id = s.id
where not s.arquivado
group by s.id;

-- ── salvar_estoque_produto ─────────────────────────────────────────────────
-- Mesma assinatura. Muda: com o estoque desligado, a lista que vier é gravada
-- (sem movimento); lista vazia continua só desligando. "preco" só mexe no preço
-- quando a chave vem no item: quem não manda (ligar anúncios) não apaga.
create or replace function public.salvar_estoque_produto(
  p_produto_id uuid,
  p_controla boolean,
  p_variacoes jsonb default '[]'::jsonb
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_controla boolean := coalesce(p_controla, false);
  v_item jsonb;
  v_id uuid;
  v_nomeadas boolean;
  v_inicial integer;
  v_minimo integer;
  v_preco numeric;
begin
  if v_uid is null then
    raise exception 'Sem sessão' using errcode = 'insufficient_privilege';
  end if;
  perform 1 from produtos where id = p_produto_id and user_id = v_uid for update;
  if not found then
    raise exception 'Produto não encontrado' using errcode = 'no_data_found';
  end if;

  update produtos set controla_estoque = v_controla
  where id = p_produto_id and user_id = v_uid;
  if not v_controla and (p_variacoes is null or p_variacoes = '[]'::jsonb) then
    return;
  end if;

  if p_variacoes is null or jsonb_typeof(p_variacoes) <> 'array'
     or jsonb_array_length(p_variacoes) = 0 or jsonb_array_length(p_variacoes) > 200 then
    raise exception 'Variações inválidas' using errcode = 'check_violation';
  end if;
  select bool_or(nullif(btrim(e ->> 'variacao'), '') is not null)
    into v_nomeadas from jsonb_array_elements(p_variacoes) e;

  -- Arquiva o que saiu da lista (antes de inserir, pra liberar nome e código).
  update produto_skus s set arquivado = true
  where s.produto_id = p_produto_id and s.user_id = v_uid and not s.arquivado
    and not exists (
      select 1 from jsonb_array_elements(p_variacoes) e
      where nullif(e ->> 'id', '')::uuid = s.id
    )
    and (
      s.variacao is not null
      or (v_nomeadas and coalesce(
        (select sum(m.quantidade) from estoque_movimentos m where m.sku_id = s.id), 0) = 0)
    );

  for v_item in select * from jsonb_array_elements(p_variacoes) loop
    v_minimo := greatest(coalesce((v_item ->> 'minimo')::integer, 0), 0);
    v_inicial := greatest(coalesce((v_item ->> 'inicial')::integer, 0), 0);
    v_id := nullif(v_item ->> 'id', '')::uuid;
    v_preco := round((v_item ->> 'preco')::numeric, 2);
    if v_preco is not null and (v_preco <= 0 or v_preco > 1000000) then
      raise exception 'Preço inválido' using errcode = 'check_violation';
    end if;

    if v_id is not null then
      update produto_skus set
        variacao = nullif(btrim(v_item ->> 'variacao'), ''),
        sku = nullif(btrim(v_item ->> 'sku'), ''),
        estoque_minimo = v_minimo,
        preco_venda = case when v_item ? 'preco' then v_preco else preco_venda end
      where id = v_id and produto_id = p_produto_id and user_id = v_uid and not arquivado;
      if not found then
        raise exception 'Variação não encontrada' using errcode = 'no_data_found';
      end if;
    else
      insert into produto_skus (user_id, produto_id, variacao, sku, estoque_minimo, preco_venda)
      values (
        v_uid, p_produto_id, nullif(btrim(v_item ->> 'variacao'), ''),
        nullif(btrim(v_item ->> 'sku'), ''), v_minimo, v_preco
      ) returning id into v_id;
      if v_controla and v_inicial > 0 then
        insert into estoque_movimentos (user_id, sku_id, tipo, quantidade, motivo)
        values (v_uid, v_id, 'entrada', v_inicial, 'estoque inicial');
      end if;
    end if;
  end loop;
end;
$$;

-- ── Vitrine online: o item cobra o preço da variação escolhida ─────────────
create or replace function public.preco_do_item_loja(p public.produtos, p_escolha text)
returns numeric
language sql
stable
set search_path = public, pg_temp
as $$
  select coalesce(
    (select nullif(s.preco_venda, 0) from produto_skus s
      where not p.usa_paleta
        and s.id::text = p_escolha
        and s.produto_id = p.id and s.user_id = p.user_id and not s.arquivado),
    preco_que_vale(p));
$$;
revoke all on function public.preco_do_item_loja(public.produtos, text) from public, anon, authenticated;

-- Troca só os três trechos que cobram. Trecho fora do lugar para a migration.
do $troca$
declare
  r record;
  v_def text;
begin
  for r in
    select * from (values
      ('v_subtotal + v_qtd * round(preco_que_vale(v_produto), 2)',
       'v_subtotal + v_qtd * round(preco_do_item_loja(v_produto, v_escolha), 2)'),
      ('round(preco_que_vale(p), 2)', 'round(preco_do_item_loja(p, i ->> ''sku_id''), 2)'),
      ('round(preco_que_vale(v_produto), 2), v_custo_item',
       'round(preco_do_item_loja(v_produto, v_escolha), 2), v_custo_item')
    ) as t(velho, novo)
  loop
    v_def := pg_get_functiondef(
      'public.registrar_pedido_loja(text,text,jsonb,text,text,text,text,text)'::regprocedure);
    if (length(v_def) - length(replace(v_def, r.velho, ''))) <> length(r.velho) then
      raise exception 'Trecho % não achado exatamente uma vez', r.velho;
    end if;
    execute replace(v_def, r.velho, r.novo);
  end loop;
end;
$troca$;
