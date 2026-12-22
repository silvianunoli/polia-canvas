-- Ícone da coleção separado da capa (Sil, 22/12/2026): o ícone vai na bolinha da home e a
-- capa, no cartão de Explore por coleção. Sem ícone, a loja segue usando a capa.
-- A dona grava direto em produto_categorias (RLS "dona edita"), como já faz com a capa.
alter table public.produto_categorias
  add column if not exists icone_path text;

-- Loja pública: cada categoria leva icone_path além de capa_path. O resto é igual.
create or replace function public.loja_marca_publica(p_dominio text, p_previa text default null)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public', 'pg_temp'
as $function$
declare
  v_loja public.lojas_marca;
  v_nome text;
  v_logo text;
  v_previa boolean;
begin
  select * into v_loja from lojas_marca where dominio = lower(btrim(p_dominio)) and ativa;
  if not found then
    return null;
  end if;
  select coalesce(nullif(btrim(v_loja.nome), ''), nullif(btrim(business_name), '')), v_loja.logo_path
    into v_nome, v_logo
    from profiles where id = v_loja.user_id;
  if v_nome is null then
    return null;
  end if;

  v_previa := coalesce(p_previa, '') = v_loja.previa_token;

  -- Em breve sem o link de teste: só o que a página Em breve mostra.
  if v_loja.em_breve and not v_previa then
    return jsonb_build_object(
      'dominio', v_loja.dominio,
      'nome', v_nome,
      'logo_path', v_logo,
      'indexar', false,
      'prazo_dias_uteis', v_loja.prazo_dias_uteis,
      'tema', v_loja.tema,
      'conteudo', jsonb_strip_nulls(jsonb_build_object(
        'instagram', v_loja.conteudo -> 'instagram',
        'whatsapp', v_loja.conteudo -> 'whatsapp'
      )),
      'legal', v_loja.legal,
      'categorias', '[]'::jsonb,
      'mais_vendidos', '[]'::jsonb,
      'produtos', '[]'::jsonb,
      'em_breve', jsonb_build_object('texto', v_loja.em_breve_texto, 'previa', false)
    );
  end if;

  return jsonb_build_object(
    'dominio', v_loja.dominio,
    'nome', v_nome,
    'logo_path', v_logo,
    'indexar', v_loja.indexar and not v_loja.em_breve,
    'prazo_dias_uteis', v_loja.prazo_dias_uteis,
    'tema', v_loja.tema,
    'conteudo', v_loja.conteudo,
    'legal', v_loja.legal,
    'em_breve', case when v_loja.em_breve
      then jsonb_build_object('texto', v_loja.em_breve_texto, 'previa', true) end,
    'categorias', coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'nome', c.nome, 'slug', c.slug, 'tipo', c.tipo, 'capa_path', c.capa_path, 'icone_path', c.icone_path) order by c.ordem, c.nome)
        from produto_categorias c where c.user_id = v_loja.user_id
    ), '[]'::jsonb),
    'mais_vendidos', coalesce((
      select jsonb_agg(t.produto_id order by t.qtd desc, t.produto_id)
        from (
          select i.produto_id, sum(i.quantidade) qtd
            from venda_itens i
            join vendas v on v.id = i.venda_id
           where v.user_id = v_loja.user_id
             and v.status <> 'cancelada'
             and v.data >= current_date - 90
             and i.produto_id is not null
           group by i.produto_id
        ) t
    ), '[]'::jsonb),
    'produtos', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p.id,
        'nome', p.nome,
        'descricao', p.descricao,
        'detalhes', p.detalhes_loja,
        'preco', preco_que_vale(p),
        'preco_de', case when preco_que_vale(p) < p.preco_venda then p.preco_venda end,
        'categoria_id', p.categoria_id,
        'colecao_id', p.colecao_id,
        'colecao_ids', coalesce((
          select jsonb_agg(pc.colecao_id order by pc.ordem, pc.created_at, pc.colecao_id)
            from produto_colecoes pc where pc.produto_id = p.id
        ), '[]'::jsonb),
        'sob_encomenda', not p.controla_estoque,
        'prazo_dias_uteis', p.prazo_dias_uteis,
        'eixos', p.eixos_variacao,
        'criado_em', p.created_at,
        'foto_url', p.foto_url,
        'fotos', coalesce((
          select jsonb_agg(f.path order by f.ordem) from produto_fotos f where f.produto_id = p.id
        ), '[]'::jsonb),
        'tem_saldo', exists (
          select 1 from produto_skus s
           where s.produto_id = p.id and not s.arquivado
             and (select coalesce(sum(m.quantidade), 0) from estoque_movimentos m where m.sku_id = s.id) > 0
        ),
        'variacoes', coalesce((
          select jsonb_agg(jsonb_build_object(
            'id', s.id,
            'nome', s.variacao,
            'opcoes', s.opcoes,
            'preco', s.preco_venda,
            'foto_path', s.foto_path,
            'tem_saldo', (select coalesce(sum(m.quantidade), 0) from estoque_movimentos m where m.sku_id = s.id) > 0
          ) order by s.variacao)
            from produto_skus s
           where s.produto_id = p.id and not s.arquivado and s.variacao is not null
        ), '[]'::jsonb)
      ) order by p.catalogo_ordem nulls last, p.created_at desc, p.nome collate "pt-BR-x-icu", p.id)
        from produtos p
       where p.user_id = v_loja.user_id and not p.arquivado and p.no_catalogo
         and (p.foto_url like 'https://%' or exists (select 1 from produto_fotos f where f.produto_id = p.id))
    ), '[]'::jsonb)
  );
end;
$function$;
