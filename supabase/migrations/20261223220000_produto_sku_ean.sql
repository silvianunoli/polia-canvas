-- SKU e EAN em todo produto e em toda variação. Os dois são opcionais.
-- Quem gera é o app (src/lib/codigosProduto.ts); aqui ficam as colunas, as travas e a
-- gravação das variações (produto_skus não aceita escrita direta do navegador).
-- Aplicar ANTES de publicar o app: o cadastro lê produtos.sku e produtos.ean.

alter table public.produtos
  add column if not exists sku text,
  add column if not exists ean text;
alter table public.produto_skus
  add column if not exists ean text;

alter table public.produtos drop constraint if exists produtos_sku_tamanho;
alter table public.produtos add constraint produtos_sku_tamanho
  check (sku is null or (char_length(sku) between 1 and 60 and sku = btrim(sku)));
alter table public.produtos drop constraint if exists produtos_ean_formato;
alter table public.produtos add constraint produtos_ean_formato
  check (ean is null or ean ~ '^([0-9]{8}|[0-9]{12,14})$');
alter table public.produto_skus drop constraint if exists produto_skus_ean_formato;
alter table public.produto_skus add constraint produto_skus_ean_formato
  check (ean is null or ean ~ '^([0-9]{8}|[0-9]{12,14})$');

-- Código que já existia no estoque de produto sem variação sobe pro produto.
update public.produtos p set sku = btrim(s.sku)
  from public.produto_skus s
 where s.produto_id = p.id and s.user_id = p.user_id
   and s.variacao is null and not s.arquivado
   and nullif(btrim(s.sku), '') is not null and p.sku is null;

-- Mesma regra das variações: código único por conta, entre os ativos.
create unique index if not exists produtos_user_sku_uniq
  on public.produtos (user_id, lower(sku))
  where sku is not null and not arquivado;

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
  s.ean
from public.produto_skus s
left join public.estoque_movimentos m on m.sku_id = s.id
where not s.arquivado
group by s.id;

-- ── Produto sem variação: a linha do estoque repete os códigos do produto ──
create or replace function public.produto_codigos_para_linha_padrao()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  update produto_skus set sku = new.sku, ean = new.ean
   where produto_id = new.id and user_id = new.user_id
     and variacao is null and not arquivado
     and (sku is distinct from new.sku or ean is distinct from new.ean);
  return null;
end;
$$;
revoke all on function public.produto_codigos_para_linha_padrao() from public, anon, authenticated;

drop trigger if exists produtos_codigos_para_linha_padrao on public.produtos;
create trigger produtos_codigos_para_linha_padrao
  after update of sku, ean on public.produtos
  for each row
  when (old.sku is distinct from new.sku or old.ean is distinct from new.ean)
  execute function public.produto_codigos_para_linha_padrao();

-- Estoque ligado depois (pelo cadastro, pela loja ou por um marketplace): a linha nova
-- herda o que falta. Código que chegou do marketplace sobe pro produto que não tem.
create or replace function public.linha_padrao_herda_codigos()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_sku text;
  v_ean text;
begin
  select sku, ean into v_sku, v_ean from produtos
   where id = new.produto_id and user_id = new.user_id;
  new.sku := coalesce(new.sku, v_sku);
  new.ean := coalesce(new.ean, v_ean);
  if v_sku is null and new.sku is not null and not exists (
    select 1 from produtos
     where user_id = new.user_id and lower(sku) = lower(new.sku) and not arquivado
  ) then
    update produtos set sku = btrim(new.sku)
     where id = new.produto_id and user_id = new.user_id;
  end if;
  return new;
end;
$$;
revoke all on function public.linha_padrao_herda_codigos() from public, anon, authenticated;

drop trigger if exists produto_skus_linha_padrao_codigos on public.produto_skus;
create trigger produto_skus_linha_padrao_codigos
  before insert on public.produto_skus
  for each row when (new.variacao is null)
  execute function public.linha_padrao_herda_codigos();

-- ── Cadastro: grava os códigos das variações, achadas pelo nome ────────────
-- p_itens: [{ "variacao": text, "sku": text|null, "ean": text|null }]
create or replace function public.salvar_codigos_variacoes(p_produto_id uuid, p_itens jsonb)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Sem sessão' using errcode = 'insufficient_privilege';
  end if;
  perform 1 from produtos where id = p_produto_id and user_id = v_uid for update;
  if not found then
    raise exception 'Produto não encontrado' using errcode = 'no_data_found';
  end if;
  if p_itens is null or jsonb_typeof(p_itens) <> 'array' or jsonb_array_length(p_itens) > 200 then
    raise exception 'Códigos inválidos' using errcode = 'check_violation';
  end if;

  update produto_skus s
     set sku = nullif(btrim(e ->> 'sku'), ''), ean = nullif(btrim(e ->> 'ean'), '')
    from jsonb_array_elements(p_itens) e
   where s.produto_id = p_produto_id and s.user_id = v_uid and not s.arquivado
     and s.variacao is not null
     and lower(s.variacao) = lower(btrim(e ->> 'variacao'));
end;
$$;
revoke all on function public.salvar_codigos_variacoes(uuid, jsonb) from public, anon;
grant execute on function public.salvar_codigos_variacoes(uuid, jsonb) to authenticated, service_role;

-- ── Lista de produtos: preenche só o que está vazio, vários de uma vez ─────
-- p_produtos e p_variacoes: [{ "id": uuid, "sku": text|null, "ean": text|null }]
create or replace function public.preencher_codigos(
  p_produtos jsonb,
  p_variacoes jsonb default '[]'::jsonb
)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Sem sessão' using errcode = 'insufficient_privilege';
  end if;
  if p_produtos is null or jsonb_typeof(p_produtos) <> 'array'
     or jsonb_array_length(p_produtos) > 500
     or p_variacoes is null or jsonb_typeof(p_variacoes) <> 'array'
     or jsonb_array_length(p_variacoes) > 5000 then
    raise exception 'Códigos inválidos' using errcode = 'check_violation';
  end if;

  update produtos p
     set sku = coalesce(p.sku, nullif(btrim(e ->> 'sku'), '')),
         ean = coalesce(p.ean, nullif(btrim(e ->> 'ean'), ''))
    from jsonb_array_elements(p_produtos) e
   where p.id = (e ->> 'id')::uuid and p.user_id = v_uid;

  update produto_skus s
     set sku = coalesce(s.sku, nullif(btrim(e ->> 'sku'), '')),
         ean = coalesce(s.ean, nullif(btrim(e ->> 'ean'), ''))
    from jsonb_array_elements(p_variacoes) e
   where s.id = (e ->> 'id')::uuid and s.user_id = v_uid
     and s.variacao is not null and not s.arquivado;
end;
$$;
revoke all on function public.preencher_codigos(jsonb, jsonb) from public, anon;
grant execute on function public.preencher_codigos(jsonb, jsonb) to authenticated, service_role;
