-- Uma chave por loja (ONE-291, pedido da Sil em 31/12/2026).
-- Até aqui produtos.no_catalogo valia pra Vitrine online E pra Loja da marca:
-- tirar os produtos da Vitrine esvaziou a loja da Mundo de Aimer (ONE-290).
-- Agora no_catalogo é só da Vitrine online (e do catálogo por domínio) e
-- na_loja_marca é só da Loja da marca.
-- Aplicar ANTES do código: a lista de Produtos passa a ler a coluna nova.

alter table public.produtos
  add column if not exists na_loja_marca boolean not null default false;

comment on column public.produtos.na_loja_marca is
  'Aparece e vende na Loja da marca (lojas_marca). A Vitrine online usa no_catalogo.';

-- Nenhuma loja muda no dia da troca: quem está ligado hoje segue ligado nas duas.
update public.produtos set na_loja_marca = true where no_catalogo and not na_loja_marca;

-- As quatro funções da loja trocam só o nome da coluna, a partir da definição que
-- está no ar. create or replace mantém dono e permissões.
do $$
declare
  v_fn regprocedure;
  v_def text;
begin
  foreach v_fn in array array[
    'public.loja_marca_publica(text, text)'::regprocedure,
    'public.loja_checkout_abrir(text, jsonb, text, text, text, text, uuid, text)'::regprocedure,
    'public.loja_envio_preparar(text, jsonb, text)'::regprocedure,
    'public.loja_favorito_definir(text, uuid, boolean)'::regprocedure
  ] loop
    v_def := pg_get_functiondef(v_fn);
    if (length(v_def) - length(replace(v_def, 'no_catalogo', ''))) / length('no_catalogo') <> 1 then
      raise exception '% não tem exatamente um no_catalogo: conferir antes de trocar', v_fn;
    end if;
    execute replace(v_def, 'no_catalogo', 'na_loja_marca');
  end loop;
end;
$$;
