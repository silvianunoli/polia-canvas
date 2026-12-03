-- Novidade no sino: aviso na hora do pedido da Vitrine online (ONE-272).
-- Entra junto com o gatilho (20261202120100), nunca antes: sem ele o e-mail
-- ainda não sai e a janela anunciaria o que não existe.
insert into public.novidades (titulo, texto, link, link_rotulo) values
  ('Pedido novo da Vitrine online chega por e-mail na hora',
   'Quando a cliente confirma um pedido na Vitrine online, a Pólia One manda um e-mail com o nome dela, os produtos e o total, e um aviso no celular pra quem usa o app. O pedido continua entrando em Pedidos e no sino. O aviso desliga em Configurações, em Notificações.',
   '/pedidos', 'Abrir os Pedidos');
