-- Dados da nota fiscal do produto (VND-09). Opcionais no cadastro; os marketplaces
-- exigem parte deles. Formato validado no app (src/lib/dadosFiscais.ts). Não sai em
-- nenhuma função pública (vitrine, loja da marca).
alter table public.produtos
  add column if not exists fiscal jsonb not null default '{}'::jsonb;

alter table public.produtos drop constraint if exists produtos_fiscal_objeto;
alter table public.produtos
  add constraint produtos_fiscal_objeto
  check (jsonb_typeof(fiscal) = 'object' and octet_length(fiscal::text) <= 4000);
