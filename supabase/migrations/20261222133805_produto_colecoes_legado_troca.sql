-- App antigo grava produtos.colecao_id: trocar A por B tira só A e põe B no lugar; as outras coleções ficam.
create or replace function public.produtos_colecao_legado_para_tabela()
returns trigger language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare v_antiga uuid; v_ordem integer;
begin
  if pg_trigger_depth() > 1 then return null; end if;
  if tg_op = 'UPDATE' then
    if new.colecao_id is not distinct from old.colecao_id then return null; end if;
    v_antiga := old.colecao_id;
  end if;
  if v_antiga is not null then
    delete from produto_colecoes where produto_id = new.id and colecao_id = v_antiga returning ordem into v_ordem;
  end if;
  if new.colecao_id is not null then
    -- A escolhida vira a principal: entra antes das outras.
    select least(coalesce(v_ordem, 0), coalesce(min(ordem) - 1, 0)) into v_ordem
      from produto_colecoes where produto_id = new.id and colecao_id <> new.colecao_id;
    insert into produto_colecoes (produto_id, colecao_id, user_id, ordem)
    values (new.id, new.colecao_id, new.user_id, v_ordem)
    on conflict (produto_id, colecao_id) do update set ordem = excluded.ordem;
  end if;
  return null;
end $$;

-- Funções de trigger não são para chamar pela API.
revoke execute on function public.produtos_colecao_legado_para_tabela() from public, anon, authenticated;
revoke execute on function public.produto_colecoes_sincronizar() from public, anon, authenticated;
revoke execute on function public.produto_colecoes_conferir() from public, anon, authenticated;
