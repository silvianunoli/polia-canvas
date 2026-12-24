-- Ficha do anúncio (VND-49). Aplicar ANTES do deploy: o cadastro passa a ler a coluna.
alter table public.produtos
  add column if not exists ficha_anuncio jsonb not null default '{}'::jsonb;

comment on column public.produtos.ficha_anuncio is
  'Marca, modelo, material, cor, medidas da peça e extras para os marketplaces. Ver src/lib/fichaAnuncio.ts.';

-- O que foi respondido na ficha de cada marketplace, para o próximo anúncio já vir preenchido.
create table if not exists public.anuncio_respostas (
  produto_id uuid not null references public.produtos (id) on delete cascade,
  canal text not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  categoria_id text not null,
  categoria_nome text,
  respostas jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (produto_id, canal)
);

create index if not exists anuncio_respostas_categoria_idx
  on public.anuncio_respostas (user_id, canal, categoria_id, updated_at desc);

-- Só o servidor lê e grava: sem política, ninguém mais entra.
alter table public.anuncio_respostas enable row level security;
revoke all on public.anuncio_respostas from anon, authenticated;
