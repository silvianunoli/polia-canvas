// Frase do que o plano libera, por tela de origem. Usada pela /upgrade e pela
// /assinar (que desde 09/10/2026 recebe quem está no Grátis direto, com os
// dois planos lado a lado: pedido da Sil, "não vamos fazer a usuária pensar
// muito").

// O ganho concreto da área de onde ela veio. Sem rota conhecida, cai no fallback.
// "{plano}" vira o nome do plano que a tela pede: Resumo, Encomenda, Raio-x e
// Projeção são do Pro até 30/11/2026 e do Premium depois (virada de preços).
export const GANHO_POR_ROTA: Record<string, string> = {
  "/financeiro":
    "Aqui entra tudo que entrou e saiu, e o Premium mostra quanto a marca lucrou no mês.",
  // Botão "Resumo pro contador" do Financeiro: a tela já abre no Premium, o
  // que é do Pro é o resumo (08/10/2026).
  "/financeiro/resumo": "O {plano} monta o resumo do mês pro contador, em PDF e CSV.",
  // Produtos, Calculadora, Pedidos e Vitrine online abrem a partir do Vitrine
  // (PAY-57, 30/11/2026). A Encomenda da Calculadora segue no Premium.
  "/produtos": "O {plano} abre os Produtos sem limite, com foto, variação, custo e preço.",
  "/calculadora": "O {plano} abre a Calculadora de preço pra produto e serviço.",
  "/catalogo":
    "O {plano} abre a Vitrine online: a cliente escolhe a peça e o pedido entra no quadro.",
  // Nome do plano pelo {plano}, nunca fixo: fixar o Premium aqui já vendeu por
  // R$ 29,90 uma tela que só abria no Pro e contradizia o selo logo acima.
  "/raiox": "O {plano} lê o seu mês e devolve onde o dinheiro está vazando.",
  "/projecao": "O {plano} mostra quantas vendas fecham o mês e quantas pagam o seu salário.",
  // Rotas pagas que caíam no fallback genérico (08/10/2026).
  "/marca": "O Premium escreve o documento da sua Marca a partir do que o Planejamento já sabe.",
  "/mercado": "O Premium monta o Mapa de Mercado a partir das respostas do Planejamento.",
  "/calendario": "O Premium abre o Calendário, com o dia de entrega de cada pedido no mês.",
  "/clientes": "O Premium mostra cada cliente com o status do pedido, da espera à entrega.",
  "/vendas":
    "O Premium registra cada venda, baixa o estoque sozinho e mostra quais produtos mais vendem e mais lucram.",
  "/pedidos": "O {plano} abre o quadro de Pedidos sem limite, do combinado à entrega.",
  "/metas": "O Premium abre as Metas: até 3 ativas por vez, com o quanto falta.",
  // Planner e Caderno: só a conta interna desde 28/10/2026 (ficam pra ela).
  "/caderno": "O Premium tira o limite do Caderno: notas sem teto.",
  "/planner": "O Premium tira o limite do Planner: quadros sem teto.",
  "/aimer": "O Premium abre o Assistente pra tirar dúvida, com teto diário.",
};

// Telas que abrem no Grátis com limite. Sem frase própria, o fallback não
// pode dizer "essa tela abre": ela já está aberta, o que muda é o limite
// ("aumenta", não "tira": a IA do Planejamento tem teto até no Pro).
// Desde o fim do Grátis (PAY-57) só sobram as ferramentas internas e o teto da IA.
export const ROTAS_COM_COTA = ["/caderno", "/planner", "/planejamento"];

/** O ganho concreto pra tela de onde ela veio, no nome do plano que a tela pede. */
export function fraseDoGanho(rota: string | undefined, tituloDoPlano: string): string {
  const rotaComCota = !!rota && ROTAS_COM_COTA.some((r) => rota.startsWith(r));
  return (
    (rota ? GANHO_POR_ROTA[rota]?.replace("{plano}", tituloDoPlano) : undefined) ??
    (rotaComCota
      ? `O ${tituloDoPlano} aumenta o limite.`
      : `Assinando o ${tituloDoPlano}, essa tela abre na sua conta na hora.`)
  );
}
