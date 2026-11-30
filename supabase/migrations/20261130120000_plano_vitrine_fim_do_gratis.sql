-- PAY-57 (decisão da Sil em 30/11/2026): plano Vitrine (R$ 19,90), fim do Grátis
-- e garantia de 7 dias em todo plano.
--
-- 1. A conta nova deixa de ganhar o teste de 7 dias do Pro. Ela nasce com
--    plano 'confere', que desde hoje quer dizer "sem plano" (conta travada até
--    assinar; ver src/lib/planos.ts). Quem está no meio do teste termina normal:
--    encerrar_testes_pro() devolve pra 'confere', que agora é travada.
-- 2. A Vitrine online (loja e cupom) passa a aceitar o plano 'vitrine'.
--
-- As cotas do antigo Grátis (assert_cota_confere, registrar_pedido, cartões)
-- olham só 'confere'/'cancelada': o Vitrine fica sem limite de produtos e de
-- pedidos sem precisar mexer nelas.

create or replace function public.teste_pro_no_cadastro()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  -- Desligado em 30/11/2026 (PAY-57): sem teste grátis, a conta nova escolhe um
  -- plano em /assinar. A trigger fica, vazia, pra não mexer na ordem das outras.
  return new;
end;
$function$;

-- Loja e cupom da Vitrine online: troca a lista de planos aceitos dentro da
-- definição atual, sem recopiar as funções inteiras (registrar_pedido_loja é
-- longa e mudou várias vezes). Falha se o trecho esperado não estiver lá.
do $$
declare
  r record;
  v_def text;
  v_novo text;
begin
  for r in
    select p.oid, p.proname
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.proname in ('registrar_pedido_loja', 'cupom_da_loja')
  loop
    v_def := pg_get_functiondef(r.oid);
    v_novo := replace(
      v_def,
      $t$not in ('projete', 'beta', 'controle')$t$,
      $t$not in ('projete', 'beta', 'controle', 'vitrine')$t$
    );
    if v_novo = v_def then
      raise exception 'PAY-57: % não tem a lista de planos esperada', r.proname;
    end if;
    execute v_novo;
  end loop;
end;
$$;
