-- Um produto em mais de uma coleção (22/12/2026, Sil: "um produto precisa poder estar em duas
-- coleções ao mesmo tempo"). Categoria continua uma só (produtos.categoria_id).
-- produto_colecoes passa a ser a fonte da verdade. produtos.colecao_id fica como LEGADO: guarda
-- a coleção principal (a de menor ordem) pra clientes antigos e telas que ainda leem a coluna.

create table if not exists public.produto_colecoes (
  produto_id uuid not null references public.produtos(id) on delete cascade,
  colecao_id uuid not null references public.produto_categorias(id) on delete cascade,
  user_id uuid not null,
  ordem integer not null default 0,
  created_at timestamptz not null default now(),
  primary key (produto_id, colecao_id)
);
create index if not exists produto_colecoes_colecao_idx on public.produto_colecoes (colecao_id);
create index if not exists produto_colecoes_user_idx on public.produto_colecoes (user_id);

alter table public.produto_colecoes enable row level security;
create policy "Colecoes do produto: dona lê" on public.produto_colecoes for select using (user_id = auth.uid());
create policy "Colecoes do produto: dona cria" on public.produto_colecoes for insert with check (user_id = auth.uid());
create policy "Colecoes do produto: dona edita" on public.produto_colecoes for update using (user_id = auth.uid());
create policy "Colecoes do produto: dona apaga" on public.produto_colecoes for delete using (user_id = auth.uid());

-- Produto e coleção têm que ser da mesma dona, e a categoria tem que ser do tipo coleção.
create or replace function public.produto_colecoes_conferir()
returns trigger language plpgsql set search_path to 'public', 'pg_temp' as $$
begin
  if not exists (select 1 from produtos p where p.id = new.produto_id and p.user_id = new.user_id) then
    raise exception 'produto de outra conta' using errcode = '42501';
  end if;
  if not exists (select 1 from produto_categorias c where c.id = new.colecao_id and c.user_id = new.user_id and c.tipo = 'colecao') then
    raise exception 'a coleção precisa ser uma coleção desta conta' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger produto_colecoes_conferir before insert or update on public.produto_colecoes
  for each row execute function public.produto_colecoes_conferir();

-- Mantém produtos.colecao_id = coleção principal.
create or replace function public.produto_colecoes_sincronizar()
returns trigger language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare v_id uuid := coalesce(new.produto_id, old.produto_id);
begin
  update produtos set colecao_id = (
    select pc.colecao_id from produto_colecoes pc where pc.produto_id = v_id
     order by pc.ordem, pc.created_at, pc.colecao_id limit 1)
   where id = v_id
     and colecao_id is distinct from (
       select pc.colecao_id from produto_colecoes pc where pc.produto_id = v_id
        order by pc.ordem, pc.created_at, pc.colecao_id limit 1);
  return null;
end $$;
create trigger produto_colecoes_sincronizar after insert or update or delete on public.produto_colecoes
  for each row execute function public.produto_colecoes_sincronizar();

-- Cliente antigo que ainda grava produtos.colecao_id: a coleção entra na tabela (soma, não apaga).
create or replace function public.produtos_colecao_legado_para_tabela()
returns trigger language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
begin
  if pg_trigger_depth() > 1 or new.colecao_id is null then return null; end if;
  insert into produto_colecoes (produto_id, colecao_id, user_id)
  values (new.id, new.colecao_id, new.user_id) on conflict do nothing;
  return null;
end $$;
create trigger produtos_colecao_legado_para_tabela after insert or update of colecao_id on public.produtos
  for each row execute function public.produtos_colecao_legado_para_tabela();

-- Backfill: cada produto com colecao_id vira uma linha.
insert into public.produto_colecoes (produto_id, colecao_id, user_id)
select p.id, p.colecao_id, p.user_id from public.produtos p where p.colecao_id is not null
on conflict do nothing;

-- Cupom por coleção vale em qualquer coleção do produto.
create or replace function public.cupom_vale_produto(c public.catalogo_cupons, p public.produtos)
returns boolean language sql stable set search_path to 'public', 'pg_temp' as $$
  select coalesce(
    c.alcance = 'todos'
    or (c.alcance = 'categoria' and p.categoria_id = any (c.alcance_ids))
    or (c.alcance = 'colecao' and exists (
          select 1 from produto_colecoes pc where pc.produto_id = p.id and pc.colecao_id = any (c.alcance_ids)))
    or (c.alcance = 'produtos' and p.id = any (c.alcance_ids)),
    false);
$$;
