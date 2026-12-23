-- Qual anúncio do TikTok saiu deste produto. Sem isto, o rascunho de produto
-- sem estoque ligado não tinha como ser achado para atualizar (VND-09).
alter table public.produtos add column if not exists tiktok_produto_id text
  check (tiktok_produto_id ~ '^\d{1,30}$');
