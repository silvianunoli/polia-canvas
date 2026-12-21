-- ONE-277 (decisão da Sil em 21/12/2026): o plano Vitrine guarda até 300 produtos
-- ativos. É o número que a landing /vitrine-online anuncia desde 17/12/2026
-- ("Até 300 produtos cadastrados"); até aqui o sistema não aplicava teto nenhum.
--
-- O guard da tela (src/lib/cotaProdutos.ts) é só aviso: quem garante o teto é o
-- Postgres, do mesmo jeito das cotas da conta sem plano (assert_cota_confere,
-- 20260727130000). Trigger separada de propósito: aquela serve produtos, quadros e
-- notas e olha só 'confere'/'cancelada'; esta olha só 'vitrine' e só produtos.
--
-- Regra:
--   * Conta: produto ativo (arquivado = false). Inativo não conta.
--   * INSERT de produto ativo com 300 ativos: recusado.
--   * UPDATE que reativa (arquivado true -> false) com 300 ativos: recusado.
--   * Editar, desativar e excluir nunca são recusados. Quem desceu do Premium com
--     mais de 300 ativos segue editando tudo; só não cadastra nem reativa até
--     ficar abaixo do teto. Nada é apagado nem escondido.
--   * Premium, Pro, beta e a conta sem plano não passam por aqui.
--
-- Na data desta migration nenhuma conta está no plano Vitrine e a conta com mais
-- produtos ativos tem 20: a trava não recusa nada do que já existe.
--
-- O número 300 mora também em src/lib/planos.ts (COTA_VITRINE_PRODUTOS). Mudou
-- lá, muda aqui (argumento da trigger).

create or replace function public.assert_limite_produtos_vitrine()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_plano text;
  v_limite integer := tg_argv[0]::integer;
  v_ativos integer;
begin
  -- Só interessa a linha que fica ativa depois da gravação.
  if new.arquivado then
    return new;
  end if;
  -- No UPDATE, só a reativação conta. Edição de produto que já estava ativo passa.
  if tg_op = 'UPDATE' and old.arquivado is not distinct from new.arquivado then
    return new;
  end if;

  select plano into v_plano from public.profiles where id = new.user_id;
  if v_plano is distinct from 'vitrine' then
    return new;
  end if;

  -- Duas gravações da mesma conta ao mesmo tempo contariam 299 cada uma e as
  -- duas passariam. A trava por conta dura até o fim da transação.
  perform pg_advisory_xact_lock(hashtextextended('limite_produtos_vitrine:' || new.user_id::text, 0));

  select count(*) into v_ativos
    from public.produtos
   where user_id = new.user_id
     and arquivado = false
     and id is distinct from new.id;

  if v_ativos >= v_limite then
    raise exception 'Limite do plano Vitrine atingido (% produtos ativos). Desative um produto ou assine o Premium pra cadastrar mais.', v_limite
      using errcode = 'P0001';
  end if;

  return new;
end;
$$;

comment on function public.assert_limite_produtos_vitrine() is
  'Trigger do teto de produtos ativos do plano Vitrine (ONE-277). Argumento: limite (integer).';

drop trigger if exists limite_vitrine_produtos on public.produtos;
create trigger limite_vitrine_produtos
  before insert or update of arquivado on public.produtos
  for each row execute function public.assert_limite_produtos_vitrine('300');

-- Menor privilégio: roda só como trigger, nunca por RPC. Função nova nasce com
-- EXECUTE pra PUBLIC, então o revoke inclui PUBLIC (lição da 20260727170000).
revoke execute on function public.assert_limite_produtos_vitrine() from public, anon, authenticated;
