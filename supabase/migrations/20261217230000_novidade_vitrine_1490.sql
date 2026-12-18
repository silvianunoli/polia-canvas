-- Novidade (sino): plano Vitrine a R$ 14,90 por mês e R$ 119,90 por ano (PAY-64, 17/12/2026).
-- Aplicar junto com o deploy do código (regra do sino), nunca antes.
insert into public.novidades (titulo, texto, link, link_rotulo)
select
  'Plano Vitrine agora a R$ 14,90 por mês',
  'O plano Vitrine passou de R$ 19,90 pra R$ 14,90 por mês, ou R$ 119,90 no ano. Ele abre a Vitrine online, Produtos, Pedidos e a Calculadora de preço, com os mesmos 7 dias de garantia.',
  '/assinar',
  'Ver os planos'
where not exists (
  select 1 from public.novidades where titulo = 'Plano Vitrine agora a R$ 14,90 por mês'
);
