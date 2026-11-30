-- Novidade do lucro sobre o custo na Calculadora (ONE-268, 30/11/2026).
-- Aplicar junto com o deploy do código.
insert into public.novidades (titulo, texto, link, link_rotulo)
select
  'O lucro da Calculadora agora é sobre o custo',
  'Em "Quanto quer lucrar (%)", a porcentagem vai em cima do custo: com 100%, a peça que custa R$ 50 dá R$ 50 de lucro. A taxa e o imposto entram por cima. Produtos já salvos mantêm o preço até você recalcular.',
  '/calculadora',
  'Abrir a Calculadora'
where not exists (
  select 1 from public.novidades where titulo = 'O lucro da Calculadora agora é sobre o custo'
);
