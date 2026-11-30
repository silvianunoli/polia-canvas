-- Painel de abertura na Loja da marca (30/11/2026, Sil: "os banners que estão no ar hoje
-- eu nao consigo excluir, so incluir novos"). O primeiro slide do topo da loja não é
-- banner: é o painel com a chamada, o texto e a capa (conteudo.chamada, subchamada e
-- capa_path), que só existia no banco. Agora a dona edita e esconde ele junto dos
-- banners. mostrar_painel = false tira o painel do carrossel; sem nenhum banner a
-- loja mostra o painel de qualquer jeito, pra o topo não ficar vazio.

drop function if exists public.loja_marca_salvar_vitrine(jsonb, jsonb);

create or replace function public.loja_marca_salvar_vitrine(p_rotulos jsonb, p_banners jsonb, p_painel jsonb default null)
 returns void
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := auth.uid();
  v_chave text;
  v_rotulo jsonb;
  v_rotulos jsonb;
  v_banner jsonb;
  v_banners jsonb := '[]'::jsonb;
  v_titulo text;
  v_acima text;
  v_link text;
  v_alt text;
  v_img text;
  v_cel text;
  v_conteudo jsonb;
  v_chamada text;
  v_sub text;
  v_capa text;
begin
  if v_uid is null then
    raise exception 'Sem sessão' using errcode = '42501';
  end if;
  if not exists (select 1 from lojas_marca where user_id = v_uid) then
    raise exception 'Conta sem loja da marca' using errcode = '42501';
  end if;
  if jsonb_typeof(p_rotulos) <> 'object' or jsonb_typeof(p_banners) <> 'array'
     or (p_painel is not null and jsonb_typeof(p_painel) <> 'object') then
    raise exception 'Formato inválido' using errcode = '22023';
  end if;
  select coalesce(conteudo, '{}'::jsonb) into v_conteudo from lojas_marca where user_id = v_uid;
  v_rotulos := coalesce(v_conteudo->'rotulos', '{}'::jsonb);
  if jsonb_typeof(v_rotulos) <> 'object' then
    v_rotulos := '{}'::jsonb;
  end if;
  if jsonb_array_length(p_banners) > 5 then
    raise exception 'Até 5 banners' using errcode = '22023';
  end if;

  for v_chave, v_rotulo in select * from jsonb_each(p_rotulos) loop
    if v_chave not in ('produtos', 'atalhos', 'destaques', 'rotina', 'universos', 'depoimentos', 'instagram') then
      raise exception 'Bloco desconhecido: %', v_chave using errcode = '22023';
    end if;
    v_titulo := nullif(btrim(coalesce(v_rotulo->>'titulo', '')), '');
    v_acima := nullif(btrim(coalesce(v_rotulo->>'acima', '')), '');
    if length(v_titulo) > 60 or length(v_acima) > 60 then
      raise exception 'Título até 60 caracteres' using errcode = '22023';
    end if;
    if v_titulo is null and v_acima is null then
      v_rotulos := v_rotulos - v_chave;
    else
      v_rotulos := v_rotulos || jsonb_build_object(
        v_chave, jsonb_strip_nulls(jsonb_build_object('titulo', v_titulo, 'acima', v_acima)));
    end if;
  end loop;

  for v_banner in select * from jsonb_array_elements(p_banners) loop
    v_img := btrim(coalesce(v_banner->>'imagem_path', ''));
    v_cel := nullif(btrim(coalesce(v_banner->>'imagem_celular_path', '')), '');
    v_link := nullif(btrim(coalesce(v_banner->>'link', '')), '');
    v_alt := btrim(coalesce(v_banner->>'alt', ''));
    if v_img = '' or split_part(v_img, '/', 1) <> v_uid::text or v_img like '%..%' then
      raise exception 'Imagem do banner inválida' using errcode = '22023';
    end if;
    if v_cel is not null and (split_part(v_cel, '/', 1) <> v_uid::text or v_cel like '%..%') then
      raise exception 'Imagem de celular inválida' using errcode = '22023';
    end if;
    if v_link is not null and (length(v_link) > 300 or v_link !~ '^(/[^/]|/$|https://)') then
      raise exception 'Link do banner inválido' using errcode = '22023';
    end if;
    if length(v_alt) > 160 then
      raise exception 'Descrição do banner até 160 caracteres' using errcode = '22023';
    end if;
    v_banners := v_banners || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object(
      'imagem_path', v_img, 'imagem_celular_path', v_cel, 'link', v_link, 'alt', v_alt)));
  end loop;

  v_conteudo := jsonb_set(jsonb_set(v_conteudo, '{rotulos}', v_rotulos, true), '{banners}', v_banners, true);

  -- Painel de abertura: só mexe quando a tela manda (chamada antiga, sem p_painel, não apaga nada).
  if p_painel is not null then
    v_chamada := nullif(btrim(coalesce(p_painel->>'chamada', '')), '');
    v_sub := nullif(btrim(coalesce(p_painel->>'subchamada', '')), '');
    v_capa := nullif(btrim(coalesce(p_painel->>'capa_path', '')), '');
    if length(v_chamada) > 80 then
      raise exception 'Chamada até 80 caracteres' using errcode = '22023';
    end if;
    if length(v_sub) > 200 then
      raise exception 'Texto do painel até 200 caracteres' using errcode = '22023';
    end if;
    if v_capa is not null and (split_part(v_capa, '/', 1) <> v_uid::text or v_capa like '%..%') then
      raise exception 'Imagem do painel inválida' using errcode = '22023';
    end if;
    v_conteudo := (v_conteudo - 'chamada' - 'subchamada' - 'capa_path' - 'mostrar_painel')
      || jsonb_strip_nulls(jsonb_build_object(
           'chamada', v_chamada,
           'subchamada', v_sub,
           'capa_path', v_capa,
           'mostrar_painel', coalesce((p_painel->>'mostrar')::boolean, true)));
  end if;

  update lojas_marca
     set conteudo = v_conteudo,
         updated_at = now()
   where user_id = v_uid;
end;
$function$;

revoke all on function public.loja_marca_salvar_vitrine(jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.loja_marca_salvar_vitrine(jsonb, jsonb, jsonb) to authenticated, service_role;
