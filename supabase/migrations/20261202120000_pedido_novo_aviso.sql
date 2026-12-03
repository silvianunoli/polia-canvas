-- Aviso na hora do pedido da Vitrine online (ONE-272, escolha da Sil em
-- 02/12/2026: "Só e-mail e push"). Quando a cliente confirma um pedido na loja,
-- a dona recebe um e-mail com cliente, itens e total, e um push nos aparelhos
-- cadastrados. Até aqui o pedido só aparecia em Pedidos e no sino.
--
-- Esta migration não liga o envio: o gatilho entra em 20261202120100, depois do
-- teste num pedido da loja de teste (select public.disparar_pedido_novo('<venda>')).

-- Vale pros dois canais, ligado por padrão. Editável pela própria conta na
-- policy de update de profiles, que já congela plano e is_admin.
alter table public.profiles
  add column if not exists notif_pedidos_loja boolean not null default true;

-- Um aviso por pedido: a função marca aqui antes de enviar, como o
-- entregas_amanha_envios. Sem policy: só a service role lê e escreve.
create table if not exists public.pedido_novo_envios (
  venda_id uuid primary key references public.vendas (id) on delete cascade,
  criado_em timestamptz not null default now()
);

alter table public.pedido_novo_envios enable row level security;
revoke all on public.pedido_novo_envios from public, anon, authenticated;

-- Quem recebe e o que vai no aviso. Só pedido que a cliente confirmou no site
-- público (tem linha em catalogo_envios): o que a dona anota à mão no canal
-- "Vitrine online" fica de fora. Conta com e-mail confirmado e o aviso ligado,
-- pedido não cancelado e que ainda não foi avisado.
create or replace function public.alvo_pedido_novo(p_venda_id uuid)
returns table (user_id uuid, email text, tokens text[], pedido jsonb)
language sql
stable
security definer
set search_path = public
as $fn$
  select v.user_id,
         u.email::text,
         (select coalesce(array_agg(d.token), '{}'::text[])
            from public.push_aparelhos d
           where d.user_id = v.user_id),
         jsonb_build_object(
           'cliente', v.cliente_nome,
           'whatsapp', (select c.whatsapp from public.clientes c
                         where c.id = v.cliente_id and c.user_id = v.user_id),
           'subtotal', v.subtotal,
           'desconto', v.desconto,
           'total', v.total,
           'cupom', v.cupom_codigo,
           'entrega_em', v.entrega_em,
           'itens', (
             select coalesce(
               jsonb_agg(
                 jsonb_build_object(
                   'nome', i.produto_nome,
                   'variacao', i.variacao,
                   'quantidade', i.quantidade
                 )
                 order by i.created_at
               ),
               '[]'::jsonb
             )
             from public.venda_itens i
             where i.venda_id = v.id
           )
         )
    from public.vendas v
    join public.profiles p on p.id = v.user_id
    join auth.users u on u.id = v.user_id
   where v.id = p_venda_id
     and v.canal = 'catalogo'
     and v.status <> 'cancelada'
     and exists (select 1 from public.catalogo_envios e where e.venda_id = v.id)
     and p.notif_pedidos_loja
     and u.email is not null
     and u.email_confirmed_at is not null
     and not exists (select 1 from public.pedido_novo_envios n where n.venda_id = v.id);
$fn$;

revoke all on function public.alvo_pedido_novo(uuid) from public, anon, authenticated;
grant execute on function public.alvo_pedido_novo(uuid) to service_role;

do $$
begin
  if not exists (select 1 from vault.secrets where name = 'pedido_novo_secret') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'pedido_novo_secret');
  end if;
end $$;

create or replace function public.conferir_segredo_pedido_novo(p_segredo text)
returns boolean
language sql
stable
security definer
set search_path = public
as $fn$
  select coalesce(
    (select decrypted_secret = p_segredo from vault.decrypted_secrets
      where name = 'pedido_novo_secret'),
    false
  );
$fn$;

revoke all on function public.conferir_segredo_pedido_novo(text) from public, anon, authenticated;
grant execute on function public.conferir_segredo_pedido_novo(text) to service_role;

-- Enfileira a chamada da edge function com o id da venda. O pg_net só envia
-- depois do commit, então a função já encontra os itens gravados, e pedido
-- desfeito não gera aviso. Sem o segredo no Vault, não sai nada.
create or replace function public.disparar_pedido_novo(p_venda_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $fn$
declare
  segredo text;
begin
  if p_venda_id is null then
    return;
  end if;
  select decrypted_secret into segredo from vault.decrypted_secrets where name = 'pedido_novo_secret';
  if segredo is not null then
    perform net.http_post(
      url := 'https://egzwkyqpkexgrhbxwcvb.supabase.co/functions/v1/pedido-novo',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-pedido-novo-secret', segredo),
      body := jsonb_build_object('venda_id', p_venda_id)
    );
  end if;
end;
$fn$;

revoke all on function public.disparar_pedido_novo(uuid) from public, anon, authenticated;
