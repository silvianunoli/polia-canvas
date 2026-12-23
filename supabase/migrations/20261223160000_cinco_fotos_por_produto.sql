-- Até 5 fotos por produto (23/12/2026, Sil: "o tiktok pede para colocar 5 fotos como
-- obrigatório"). Eram 4 desde ONE-163. Só abre a posição 4 em produto_fotos; a tela
-- usa MAX_FOTOS_PRODUTO (src/lib/loja.ts). Junto, o aviso no sino.

alter table public.produto_fotos drop constraint produto_fotos_ordem_check;
alter table public.produto_fotos add constraint produto_fotos_ordem_check check (ordem between 0 and 4);

insert into public.novidades (titulo, texto, link, link_rotulo)
values (
  'Cada produto agora leva até 5 fotos',
  'Em Produtos, o espaço "Fotos" passou de 4 para 5 fotos por produto. As mesmas fotos aparecem na Vitrine online e na loja da marca, e seguem para os anúncios dos marketplaces.',
  '/produtos',
  'Abrir Produtos'
);
