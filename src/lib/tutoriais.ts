// Tutoriais por ferramenta da Pólia One (28/10/2026, pedido da Sil: "não um
// vídeo só"). Cada ferramenta do menu tem uma página com o clipe narrado dela
// (recorte do tour de 5 minutos, ver lib/tutorial.ts) e o passo a passo escrito.
//
// O texto saiu do código de cada tela, não de memória: rótulo entre aspas é o
// que está escrito na tela. Mudou um botão ou uma regra numa tela, revise o
// tutorial dela aqui. O mesmo conteúdo serve o app (/como-usar/$slug) e o site
// público (/tutorial/$slug).
//
// `trecho` aponta as cenas do vídeo (id da cena, ou "primeira-última"). Cada
// trecho tem um mp3 curto em public/video-tutorial/trechos/, cortado por
// polia-one-tutorial/gerar_versao_app.py; o teste confere que o arquivo existe.
// Sem `trecho`, a página mostra só o passo a passo: Anúncios nos canais fica sem
// clipe porque só o Mercado Livre conecta. O vídeo foi refeito em 06/11/2026 (ONE-143).

import {
  COTA_VITRINE_PRODUTOS,
  VIRADA_PRECOS,
  ehRotaProjete,
  tierMinimoDaRota,
  tiersPagos,
} from "@/lib/planos";

// Preço fixado na data da virada, sem ler o relógio: esta lista monta quando o
// módulo carrega, e no Worker o relógio ainda não anda nessa hora. Com `tiersPagos()`
// a página saiu do servidor com o preço de antes da virada (06/11/2026).
const PRECOS = tiersPagos(Date.parse(VIRADA_PRECOS));
function reaisDoPlano(v: number): string {
  return `R$ ${v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export const GRUPOS_TUTORIAL = [
  "Primeiros passos",
  "Produto, preço e venda",
  "Dinheiro e números",
  "Clientes e rotina",
] as const;

export type GrupoTutorial = (typeof GRUPOS_TUTORIAL)[number];

/**
 * "Todos" = a tela abre até pra conta sem plano (Configurações, Ajuda). Desde o fim
 * do Grátis (PAY-57, 30/11/2026) não existe plano gratuito: o de entrada é o Vitrine.
 */
export type PlanoVisivel = "Todos" | "Vitrine" | "Premium" | "Pro";

export type Tutorial = {
  slug: string;
  nome: string;
  grupo: GrupoTutorial;
  /** Tela no app que o botão "Abrir" leva. */
  rota: string;
  /** Rótulo do botão que abre a tela. */
  abrir: string;
  /** Uma frase: pra que a tela serve. */
  resumo: string;
  /** Outras telas que este tutorial explica (o atalho "Como usar esta tela" delas cai aqui). */
  outrasRotas?: string[];
  /** Quando o plano não sai só da rota (ex.: a tela abre, mas conectar é do Pro). */
  plano?: PlanoVisivel;
  trecho?: string;
  /**
   * Ferramenta só da conta interna (Planner, 28/10/2026, lib/ferramentasInternas):
   * fica fora da lista, da busca e do "anterior/próximo", mas o link "Como usar
   * esta tela" continua achando ela pra quem tem acesso.
   */
  interno?: boolean;
  passos: { titulo: string; itens: string[] }[];
  bomSaber: string[];
  duvidas: { pergunta: string; resposta: string }[];
};

const LISTA = [
  {
    slug: "primeiro-acesso",
    nome: "Primeiro acesso",
    grupo: "Primeiros passos",
    rota: "/painel",
    abrir: "Abrir o Painel",
    resumo:
      "Os três primeiros passos que abrem numa janela no Painel: lançar a próxima encomenda, marcar como entregue e ver o lucro, e calcular o preço de um produto.",
    passos: [
      {
        titulo: "Antes dos passos: o nicho",
        itens: [
          'Na primeira vez do dia que o Painel abre, a janela "Primeiros passos" aparece e pergunta qual é o nicho da marca.',
          'Clique no que mais combina, como "Papelaria e presentes" ou "Comida e doces". Um clique já salva. Nenhum serviu? Clique em "Outro ramo".',
        ],
      },
      {
        titulo: "Os três passos",
        itens: [
          '"Lançar a próxima encomenda": clique em "Quero lançar a encomenda →". No quadro de Pedidos, "Anotar o primeiro pedido" guarda a cliente, o que ela pediu e o dia da entrega. Com o catálogo vazio, "Cadastrar o produto" abre o cadastro ali mesmo e o pedido continua. Quem vende serviço lê "Lançar o próximo pedido".',
          '"Marcar como entregue e ver o lucro": clique em "Quero abrir o quadro de Pedidos →" e passe o pedido até "Entregue". O cartão do pedido mostra quanto ele lucra. Sem o custo do produto, o cartão avisa "falta o custo pra mostrar o lucro".',
          '"Calcular o preço de um produto": clique em "Quero calcular meu preço →". Sem anúncio de nicho, escolha antes "Produto", "Serviço" ou "Os dois". A Calculadora abre na aba certa e, se ainda não houver preço calculado, guarda esse primeiro sozinha.',
          'O contador "N de 3" acompanha. Com os três feitos e o nicho respondido, a janela para de abrir.',
        ],
      },
    ],
    bomSaber: [
      "Só o primeiro passo que falta fica aceso. Os outros esperam a vez.",
      'A janela abre sozinha uma vez por dia em cada aparelho. Fechou? O botão "Primeiros passos · N de 3", ao lado do botão principal do Painel, abre de novo.',
      "A conta já nasce no plano escolhido na assinatura. Todo plano tem 7 dias de garantia: cancelou nesse prazo, a Pólia devolve o valor inteiro.",
      'O nome da marca fica em Configurações, em "Seu negócio", junto com o logo e a cor.',
      'No alto da tela ficam o "Suporte" e o sino. O sino junta pedido novo da loja, resposta do suporte e novidade da Pólia One. O "Suporte" leva pra "Abrir um chamado", "Seus chamados", "Central de ajuda" e "Rever o tour". No menu lateral, "Suporte" fica logo abaixo de "Configurações" e abre os chamados. No app, o "Suporte" e o sino ficam na aba Mais.',
    ],
    duvidas: [
      {
        pergunta: "Dá pra pular a pergunta do nicho",
        resposta:
          "Não. Os passos só abrem depois dela, porque o nicho muda as sugestões das outras telas. É um clique.",
      },
      {
        pergunta: "O que acontece se a assinatura acabar",
        resposta:
          "A conta fica parada, com tudo guardado: abrem só Configurações, Ajuda, Chamados e a tela de assinar. Assinou de novo, tudo volta como estava.",
      },
    ],
  },
  {
    slug: "painel",
    nome: "Painel",
    grupo: "Primeiros passos",
    rota: "/painel",
    abrir: "Abrir o Painel",
    resumo:
      "A tela de todo dia: quanto falta pro mês, o que entrou, quanto a marca lucrou e as entregas da semana.",
    passos: [
      {
        titulo: "Ler o Painel",
        itens: [
          "A frase do topo muda com o mês. Sem venda no mês, ela aponta os Pedidos. Com venda, mostra quanto falta pra fechar as contas ou a Meta do mês.",
          'O botão logo abaixo é o próximo passo: "Quero lançar um pedido →" sem venda no mês, ou o registro e o Financeiro depois dela. Enquanto faltam Primeiros passos, o botão "Primeiros passos · N de 3" fica ao lado e abre a janela deles.',
          'Os cartões "Receita · mês", "Pedidos · mês" e "Quanto lucrou · mês" resumem o mês.',
          '"Pedidos · mês" conta as vendas do mês, pagas e a receber, o mesmo número da tela Vendas, mais as entradas de venda ou serviço lançadas à mão. "Receita · mês" soma só o que já entrou, então pedido a receber aparece nos pedidos antes de aparecer na receita.',
          '"Quanto lucrou · mês" desconta o custo de cada produto vendido, o mesmo lucro da tela Vendas, soma as entradas que não vieram de venda e tira as saídas do mês. A frase embaixo do número diz de onde ele veio.',
          'O bloco "Produtos e vendas · mês" mostra os produtos "Ativos", os "Inativos" (arquivados), os que estão "Sem estoque" e o "Ticket médio", que é o que as clientes pagaram no mês dividido pelo número de vendas. Embaixo, os três "Mais vendidos" e os três "Menos vendidos" do mês, por unidades. "Menos vendidos" inclui produto ativo que não vendeu nada, com "sem venda" do lado.',
          'Com pedido aberto no quadro de Pedidos, o cartão "Entregas" mostra as de hoje, as de amanhã, as atrasadas e quanto entra na semana. "Abrir o quadro" leva pra ele.',
        ],
      },
      {
        titulo: "Registrar uma entrada pelo Painel",
        itens: [
          'No bloco "Entrou e saiu este mês", clique em "Registrar". No plano Vitrine, com venda no mês, o botão "Registrar entrada ou saída" do topo abre o mesmo registro.',
          'Escolha "Entrada" ou "Saída", preencha o "Valor (R$)" e a "Data".',
          'Escolha a categoria. Venda entra como "Venda de produto" ou "Prestação de serviço".',
          'Clique em "Salvar lançamento".',
        ],
      },
    ],
    bomSaber: [
      "No Vitrine, o Painel lança entradas e saídas só do mês atual. O histórico dos outros meses fica no Financeiro, do Premium.",
      'A Meta do mês nasce em Metas, em "Criar a Meta do mês".',
      'Saída lançada em "Insumos / estoque" não sai de novo do "Quanto lucrou": o material já está no custo de cada produto vendido.',
      'Saída em "Compra de equipamento" também fica fora do "Quanto lucrou": a máquina se paga aos poucos, pela reserva.',
      '"Sem estoque" conta só produto com "Controlar estoque deste produto" marcado e nada na prateleira. Produto feito por encomenda, com o estoque desligado, não entra. Venda cancelada não conta no ticket médio nem nos mais vendidos.',
      'Sem venda registrada no mês, o "Quanto lucrou" é entradas menos saídas, e a frase embaixo do número mostra a conta. A compra de equipamento fica fora, com o valor dito na frase. Venda de produto sem custo entra inteira, e a frase diz quantas são. Venda recebida cuja entrada foi apagada do Financeiro sai do lucro.',
      'Venda "a receber" já conta no "Quanto lucrou" do mês em que foi feita, como no cartão de Vendas. A frase embaixo do número diz quanto ainda vai entrar.',
    ],
    duvidas: [
      {
        pergunta: 'Por que "Quanto lucrou" é menor do que entrou',
        resposta:
          "Porque desconta o custo de cada produto vendido, além das saídas do mês. Vendeu 2 cadernos de R$ 23,08 com custo de R$ 15 cada: entraram R$ 46,16 e a marca lucrou R$ 16,16.",
      },
      {
        pergunta: 'Registrei dinheiro e "Pedidos" continua em zero',
        resposta:
          'Pedidos conta só as entradas com a categoria "Venda de produto" ou "Prestação de serviço". Edite o lançamento e troque a categoria.',
      },
      {
        pergunta: "Dá pra lançar o mês passado no Vitrine",
        resposta:
          "Não. No Vitrine vale só o mês atual. Os outros meses ficam no Financeiro, do Premium.",
      },
    ],
  },
  {
    slug: "planejamento",
    nome: "Planejamento",
    grupo: "Primeiros passos",
    rota: "/planejamento",
    // Marca e Mapa de Mercado são documentos que nascem dos módulos 1 e 2.
    outrasRotas: ["/marca", "/mercado"],
    // Saiu das usuárias em 31/10/2026 (vira ferramenta do Pólia Lab): fora da
    // lista e da busca. Sem a flag `planejamento`, as rotas levam pro Painel.
    interno: true,
    abrir: "Abrir o Planejamento",
    resumo:
      "O documento vivo da marca: seis módulos, do porquê ela existe até onde ela vai. Cada resposta vira preço, meta e conta do mês nas outras telas.",
    passos: [
      {
        titulo: "Responder um módulo",
        itens: [
          'Abra o Planejamento e clique em "Começar o Módulo N" ou "Continuar o Módulo N".',
          'Escreva no campo "Escreva aqui…". A resposta se salva sozinha um segundo depois que você para de digitar.',
          'Clique em "Salvar e continuar" pra ir pra próxima seção. Na última, o botão vira "Concluir módulo".',
          "No fim do módulo, a ferramenta que nasce dele já abre: a Marca, o Mapa de Mercado, o Catálogo, o Financeiro, o Guia de presença ou as Metas.",
        ],
      },
      {
        titulo: "Pedir ajuda à Poly",
        itens: [
          "Escreva um começo, mesmo curto. O botão só aparece com o campo preenchido.",
          'Clique em "Completar com a Poly".',
          'O rascunho aparece no próprio campo e já fica salvo. Escolha "Usar este rascunho", "Descartar" ou "Gerar outro".',
        ],
      },
      {
        titulo: "Voltar e editar depois",
        itens: [
          'Na tela do Planejamento, cada módulo feito tem "Editar →".',
          "A mudança vai junto pras telas que usam aquela resposta.",
        ],
      },
    ],
    bomSaber: [
      "O Planejamento é só da conta interna. A Marca, o Mapa de Mercado e o Financeiro nascem dos módulos dele.",
      "Os módulos abrem em ordem, porque cada resposta usa a anterior.",
      "Cada seção precisa de pelo menos uma resposta pra fechar.",
      "A ajuda da IA vale nos módulos 1, 2, 3 e 6, com um número de usos por mês.",
      "O Módulo 4, Quanto vale, guarda a conta do mês e a Meta do mês: mínimo, mês bom e celebrar.",
    ],
    duvidas: [
      {
        pergunta: "Por que o botão da IA não aparece",
        resposta:
          "O campo está vazio, a seção é do Módulo 4 ou 5, ou os usos do mês acabaram. Os usos voltam no dia 1º.",
      },
      {
        pergunta: "Dá pra pular pro Módulo 3",
        resposta:
          "Não. Os módulos abrem em ordem. Os que já foram feitos dá pra reabrir quando quiser.",
      },
    ],
  },
  {
    slug: "assistente",
    nome: "Poly, a assistente",
    grupo: "Primeiros passos",
    rota: "/aimer",
    abrir: "Falar com a Poly",
    resumo:
      "A Poly é a assistente de IA, no balão do canto da tela: responde dúvidas sobre como usar a Pólia One e sobre o negócio.",
    trecho: "assistente",
    passos: [
      {
        titulo: "Fazer uma pergunta",
        itens: [
          "Clique no botão quadrado no canto de baixo, à direita, em qualquer tela.",
          'Escolha um exemplo, como "Meu preço cobre os custos?", ou escreva a sua pergunta.',
          'Aperte Enter ou clique em "Enviar". Shift e Enter pulam linha.',
          '"copiar" copia a resposta. O ícone de seta em círculo começa uma conversa nova.',
        ],
      },
    ],
    bomSaber: [
      "A Poly é do Premium e do Pro. Perguntas por dia: 30 no Premium e 100 no Pro.",
      "No Pro, a Poly lê os números do mês antes de responder. Nos outros planos, ela responde sem olhar a conta.",
      "A conversa acompanha a troca de tela, mas não fica guardada. Recarregou a página, ela recomeça.",
      "Dúvida de imposto ou de contrato é com o contador ou o advogado.",
      "As respostas são escritas por IA e podem errar. Vale conferir antes de decidir.",
    ],
    duvidas: [
      {
        pergunta: "A Poly sabe os meus números",
        resposta: "Só no Pro.",
      },
      {
        pergunta: "Por que não consigo mais escrever",
        resposta: "As perguntas do dia acabaram. Elas voltam no dia seguinte.",
      },
    ],
  },
  {
    slug: "planos",
    nome: "Planos e assinatura",
    grupo: "Primeiros passos",
    rota: "/configuracoes",
    outrasRotas: ["/assinar"],
    abrir: "Abrir Configurações",
    resumo:
      "O que abre em cada plano, a garantia de 7 dias, onde ver o seu plano e como trocar, mudar o cartão ou cancelar.",
    // trecho "plano" fora desde 30/11/2026 (PAY-57): o clipe fala do Grátis e dos
    // 7 dias de Pro da conta nova, que acabaram. Volta quando a narração nova sair.
    passos: [
      {
        titulo: "Ver o seu plano",
        itens: [
          'Abra Configurações e desça até "Assinatura". Ali aparecem o plano, o valor e a próxima cobrança.',
          "No menu, a tela com cadeado abre em outro plano. Passando o mouse, o menu diz qual.",
        ],
      },
      {
        titulo: "Trocar de plano",
        itens: [
          'Em "Assinatura", clique em "Ver os planos".',
          'Escolha "Mensal" ou "Anual" e clique em "Mudar pro" plano que quiser.',
        ],
      },
      {
        titulo: "Mudar o cartão ou ver as faturas",
        itens: [
          'Em "Assinatura", clique em "Gerenciar assinatura". A página de pagamento abre numa aba nova.',
        ],
      },
      {
        titulo: "Cancelar",
        itens: [
          'Em "Assinatura", clique em "Cancelar assinatura" e confirme.',
          "Nos 7 primeiros dias da assinatura, o plano termina na hora e a Pólia devolve o valor inteiro, pelo mesmo meio de pagamento.",
          "Depois desse prazo, o plano continua até o fim do período já pago. Aí a conta fica parada até uma nova assinatura, com tudo guardado.",
        ],
      },
      {
        titulo: "Conta sem plano",
        itens: [
          "Conta sem assinatura ativa fica parada: os dados continuam guardados, e abrem só Configurações, Ajuda, Chamados e a tela de assinar.",
          "Na tela de assinar, escolha o plano e o ciclo e faça o pagamento. O acesso volta na hora, com tudo como estava.",
        ],
      },
    ],
    bomSaber: [
      `Vitrine, ${reaisDoPlano(PRECOS.vitrine.precoMensal)} por mês: Painel, Vitrine online, Produtos com até ${COTA_VITRINE_PRODUTOS} ativos, Pedidos sem limite e a Calculadora de preço. O resto do sistema aparece com cadeado no menu.`,
      `Premium, ${reaisDoPlano(PRECOS.controle.precoMensal)} por mês: tudo do Vitrine, mais Produtos sem limite, Vendas, Estoque, Financeiro, Clientes, Calendário, Metas, a assistente Poly, Projeção, Encomenda, Equipamentos e Resumo pro contador.`,
      `Pro, ${reaisDoPlano(PRECOS.projete.precoMensal)} por mês: tudo do Premium, mais a conexão com o Mercado Livre e a Poly lendo os números do mês antes de responder.`,
      `No anual, Premium e Pro custam 10 mensalidades: Premium ${reaisDoPlano(PRECOS.controle.precoAnual)} e Pro ${reaisDoPlano(PRECOS.projete.precoAnual)}. O Vitrine anual sai por ${reaisDoPlano(PRECOS.vitrine.precoAnual)}.`,
      "Todo plano tem 7 dias de garantia, contados da assinatura: cancelou nesse prazo, a Pólia devolve o valor inteiro. A renovação e a troca de plano não abrem um prazo novo.",
      "A Pólia One não tem plano gratuito nem teste do Pro pra conta nova. A conta nasce no plano escolhido, já pago.",
    ],
    duvidas: [
      {
        pergunta: "Se eu cancelar, perco os dados",
        resposta:
          "Não. A conta fica parada, mas tudo continua guardado. Assinou de novo, tudo volta como estava.",
      },
      {
        pergunta: "A minha conta era do plano Grátis. E agora",
        resposta:
          "O plano Grátis acabou em 30/11/2026. A conta segue com tudo guardado e abre de novo assim que um plano é assinado, a partir do Vitrine.",
      },
      {
        pergunta: "Como troco o cartão",
        resposta: 'Em Configurações, na parte "Assinatura", clique em "Gerenciar assinatura".',
      },
    ],
  },
  {
    slug: "produtos",
    nome: "Cadastro de produtos",
    grupo: "Produto, preço e venda",
    rota: "/produtos",
    abrir: "Abrir o Cadastro de produtos",
    resumo: "O catálogo da marca: o que ela vende, quanto custa e quanto lucra em cada venda.",
    passos: [
      {
        titulo: "Cadastrar um produto",
        itens: [
          'No topo da tela, clique em "+ Produto". O cadastro abre numa página própria, com "Voltar pros produtos" no topo.',
          'Em "O produto", preencha o "Nome" e escolha o "Tipo": "Produto físico", "Produto digital", "Serviço" ou "Encomenda (sob medida)".',
          'Em "Preço", coloque o "Preço de venda (R$)" e o "Custo de produção (R$)". Com o custo, o "Resumo do preço", ao lado, e a lista já mostram quanto a marca lucra por venda.',
          'Pra fazer a conta antes, clique em "Calcular o preço", na seção "Preço". A Calculadora abre ali mesmo e segue o "Tipo" escolhido: pede só os custos da peça e "Quanto quer lucrar (%)". Os custos fixos, o salário, as peças vendidas por mês, o imposto e a taxa de recebimento vêm de Financeiro, na aba "Custos da marca", e aparecem num resumo com "Mudar no Financeiro".',
          'Clique em "Usar esse preço" e o preço de venda e o custo são preenchidos no cadastro, que continuam dando pra mudar à mão. A conta fica guardada no produto quando você clica em "Salvar produto".',
          'Com o acréscimo de cada marketplace cadastrado em Marketplaces, a Calculadora e o "Resumo do preço" mostram o "Preço por canal": o da Loja da marca e da venda direta, sem acréscimo, e o de cada marketplace, pra pôr no anúncio.',
          'Pra fazer uma promoção, preencha o "Preço promocional (R$)", entre o preço de venda e o custo, com um valor menor que o preço de venda. Ele vira o preço que vale em todo o sistema: a Vitrine online e a Loja da marca cobram ele, o Novo pedido e a Nova venda já vêm com ele, e o lucro da lista e a Projeção contam com ele. Vazio, vale o preço de venda.',
          'Em "Fotos", clique em "Enviar foto" pra subir até 5 fotos do aparelho (JPG, PNG ou WEBP, até 3 MB). A primeira é a da vitrine; o "X" tira uma foto. Sem foto enviada, dá pra colar o link de uma imagem.',
          'Escreva também uma "Descrição curta" e uma "Observação interna", que só aparece pra você.',
          'Produto físico tem "Nota fiscal", com os "Dados fiscais (opcional)": NCM, origem, CSOSN e os outros dados da nota. Não precisa preencher pra salvar, mas os marketplaces, como o TikTok Shop, exigem NCM, "Natureza da operação", "CST de PIS e COFINS", "Origem", "CSOSN" e "Unidade de medida". A Shopee pede também "CFOP no mesmo estado" e "CFOP para outro estado". Na dúvida sobre os códigos, confirme com a contabilidade.',
          'No Premium e no Pro, marque "Mostrar na Vitrine online" pra o produto aparecer na Vitrine online. Na lista, a chave "Vitrine" faz o mesmo sem abrir o cadastro.',
          'Com "Mostrar na Vitrine online" marcado, escolha a "Categoria na vitrine" ou crie uma em "+ Nova categoria": a cliente filtra a vitrine por ela. Quem tem a Loja da marca escolhe a "Categoria" na parte "Na loja".',
          'Com preço promocional, a Vitrine online mostra o preço de venda riscado, o promocional em verde ao lado e o selo do desconto, como "-25%".',
          'Ainda no cadastro, escolha "Sob encomenda" (usa o prazo de produção da loja) ou "Pronta entrega" (sai depois da confirmação). Pronta entrega com o estoque ligado aparece como "Esgotado" quando o saldo zera.',
          'Logo abaixo, "A cliente escolhe a cor da paleta da loja" troca as variações pelas cores da paleta, sem estoque por cor. Em "Quantas cores a cliente pode escolher", escolha "Uma cor só", "Até 2 cores misturadas" ou "Até 3 cores misturadas". Em "Cor da foto (opcional)", escreva a cor que aparece na foto.',
          'Em "Sob consulta na vitrine", marque o que a cliente combina com você pelo WhatsApp. "Preço sob consulta" tira o preço e o carrinho e põe o botão "Consultar o preço no WhatsApp". "Cor sob consulta" e "Tamanho sob consulta" deixam pôr no carrinho, e o pedido chega avisando o que falta combinar.',
          'Pra escolher quem aparece primeiro na vitrine, digite um número no campo "Ordem", à esquerda da foto, na lista.',
          'No bloco "Variações e estoque", marque "Tem variação (cor, tamanho, versão)" quando o mesmo produto tem versões, como um chaveiro em dois modelos. Cada uma tem nome e "Preço (R$)" próprio; vazio, segue o preço de venda. "+ Variação" põe mais uma. O Novo pedido, a Nova venda, o orçamento e a Vitrine online usam o preço da variação escolhida.',
          'Com "Controlar estoque deste produto" marcado, o bloco pede "Quantidade agora" e "Estoque mínimo" (em cada variação, "Quantidade agora" e "Mínimo"). Abaixo do mínimo, o produto aparece como estoque baixo.',
          'Em "Códigos" ficam o "Código (SKU)" e o "EAN (código de barras)", do produto e de cada variação. Os dois são opcionais. "Gerar SKU" e "Gerar EAN" preenchem só o que estiver vazio, e os códigos entram quando você clica em "Salvar produto".',
          "O EAN gerado pela Pólia One começa com 2 e é de uso interno: serve pra etiqueta e controle da marca. Marketplaces e nota fiscal pedem o EAN oficial, emitido pela GS1 Brasil. Se a marca já tem o oficial, cole no campo.",
          'Clique em "Salvar produto". O botão só libera com nome e preço de venda preenchidos.',
        ],
      },
      {
        titulo: "Achar um produto no catálogo",
        itens: [
          'O campo "Buscar pelo nome" acha o produto sem diferença de maiúscula ou acento.',
          'O Catálogo é uma lista: "Ordem", foto, "Preço", "Custo", "Lucro" (o valor em reais e, embaixo, a porcentagem sobre o custo) e as chaves "Vitrine" e "Ativo". Produto em promoção mostra o preço de venda riscado e o promocional embaixo, com "por".',
          'Os filtros ao lado separam "Ativos", "Na Vitrine", "Fora da Vitrine", "Sem custo", "Inativos" e "Todos". O número de cada um aparece no botão. Quem tem a Loja da marca vê também "Na Loja da marca" e "Fora da Loja da marca".',
          'A lista abre pela "Ordem": primeiro os produtos com número, do 1 em diante, depois os sem número, do cadastro mais recente pro mais antigo. A Vitrine online segue a mesma ordem.',
          'Pra mudar a posição, digite o número no campo "Ordem" e aperte Enter ou saia do campo. Se outro produto já tem esse número, ele e os que vêm logo depois descem um. Apagar o número devolve o produto pro grupo sem número.',
          'Clique no título de uma coluna ("Ordem", "Produto", "Preço", "Custo", "Lucro" ou "Ativo") pra ordenar por ela. Clique de novo pra inverter. No celular, use "Ordenar por".',
        ],
      },
      {
        titulo: "Mexer em vários produtos de uma vez",
        itens: [
          'Marque a caixa à esquerda de cada produto. A caixa do título da lista marca todos os produtos que o filtro e a busca estão mostrando; no celular, é "Marcar todos".',
          'Com algum produto marcado, aparece embaixo da lista a barra com "Ativar", "Inativar" e "Excluir". No Premium e no Pro, também "Pôr na Vitrine" e "Tirar da Vitrine". Com a Loja da marca, "Pôr na Loja da marca" e "Tirar da Loja da marca".',
          "O botão que não mudaria nenhum produto marcado fica apagado. Quando só parte dos marcados muda, o número ao lado do nome do botão diz quantos.",
          '"Gerar SKU e EAN" cria os códigos dos produtos marcados e das variações deles. Código que já existe não muda.',
          '"Inativar" pede confirmação e dá pra desfazer: os produtos vão pro filtro "Inativos" e voltam com "Ativar".',
          '"Excluir" pede confirmação e não pode ser desfeito. Os produtos saem do catálogo, da Vitrine e do estoque; as vendas e os pedidos continuam no histórico, com o nome.',
          '"Pôr na Vitrine" vale só pros produtos ativos. Trocar de filtro desmarca tudo, e "Desmarcar", na barra, também.',
        ],
      },
      {
        titulo: "Trazer vários produtos de uma planilha",
        itens: [
          'Clique em "Mais", depois em "Importar planilha" e em "Escolher planilha". Se ajudar, baixe antes a planilha modelo.',
          "A planilha precisa de duas colunas: nome e preço de venda. Tipo, custo, onde vende, descrição, SKU e EAN são opcionais.",
          "Confira a lista. Produto com nome que já existe no catálogo vem desmarcado.",
          'Clique em "Importar N produtos". Se algo saiu errado, "Desfazer importação" volta tudo.',
        ],
      },
      {
        titulo: "Mexer num produto que já existe",
        itens: [
          'No menu "⋯" da linha, "Editar" abre a página do cadastro de novo.',
          '"Recalcular preço" abre o mesmo cadastro com a Calculadora já aberta na seção "Preço" e a conta salva preenchida. Ajuste, clique em "Usar esse preço" e depois em "Salvar produto". O preço antigo fica no histórico do produto.',
          'A chave "Ativo" desligada deixa o produto inativo: ele sai da Vitrine e das telas de venda, sem apagar nada, e vai pro filtro "Inativos". Ligar a chave de novo traz ele de volta.',
          'A chave "Vitrine" liga e desliga o produto na Vitrine online. Produto inativo não aparece na Vitrine, mesmo com ela ligada.',
          'Quem tem a Loja da marca vê também a chave "Loja da marca", que liga e desliga o produto só no site da marca. Uma chave não mexe na outra: dá pra tirar da Vitrine e deixar na Loja da marca.',
          'Pra apagar um produto de vez, abra o menu "⋯" da linha e clique em "Excluir". A Pólia One pede confirmação, porque a exclusão não pode ser desfeita: o produto sai do catálogo, da Vitrine e do estoque, com fotos, variações e receita. As vendas e os pedidos que já tinham ele continuam no histórico, com o nome.',
          "Produto que é peça de um kit não é excluído: o aviso diz qual kit usa ele. Tire ele do kit e exclua de novo.",
        ],
      },
      {
        titulo: "Materiais e receitas",
        itens: [
          'Na aba "Materiais e receitas", "Materiais" lista o que vai em cada peça, com o custo de cada um. "+ Novo material" cadastra mais um.',
          '"Receitas" mostra quanto de cada material vai numa peça. Os filtros "Sem receita" e "Com receita" separam o que falta montar. "Montar receita" abre a receita do produto.',
          '"Registrar produção" baixa o material das receitas quando as peças ficam prontas.',
          'Pra a Pólia One contar quanto tem de cada material, use "Entrada ou ajuste" no material. Daí aparecem o estoque, o mínimo e "O que comprar".',
        ],
      },
      {
        titulo: "Guardar os equipamentos da marca",
        itens: [
          'Na aba "Equipamentos", clique em "Adicionar equipamento".',
          'Preencha o "Nome", o "Preço (R$)" e os "Meses de uso". A tela mostra quanto reservar por mês.',
          'Quando comprar, clique em "Marcar como comprado", confira a "Data da compra" e o "Quanto pagou (R$)" e clique em "Registrar compra". A saída entra no Financeiro em "Compra de equipamento".',
          'Comprou errado? "Desfazer compra" exclui a saída e o equipamento volta pra planejado.',
          'O topo da aba mostra "Investido até agora", "Falta comprar" e "Reserva do mês".',
        ],
      },
    ],
    bomSaber: [
      `Produtos abre em todo plano, do Vitrine ao Pro. No Vitrine cabem até ${COTA_VITRINE_PRODUTOS} produtos ativos; no Premium e no Pro não há limite.`,
      'Produto inativo não conta nesse limite: desligar a chave "Ativo" de um produto abre espaço pra outro.',
      "Produto não se apaga, só fica inativo, pra não perder o histórico de venda.",
      "A planilha aceita .csv ou .txt, até 5 MB e até 1000 produtos por vez.",
      'As abas "Materiais e receitas", "Estoque" e "Equipamentos" ficam na mesma tela, ao lado do "Catálogo", cada uma com o número do que tem nela.',
      'A aba "Equipamentos" é do Premium e do Pro.',
      'Equipamento planejado entra na "Reserva do mês", mas não vira saída. Só a compra marcada aparece no Financeiro.',
    ],
    duvidas: [
      {
        pergunta: "Por que a lista não mostra o lucro",
        resposta:
          'Falta o custo. Sem ele, a linha mostra "sem custo" no custo e no lucro. Edite o produto e preencha o "Custo de produção (R$)".',
      },
      {
        pergunta: "O lucro da lista desconta taxa e imposto",
        resposta:
          'Só quando o preço veio da Calculadora. Use "Recalcular preço", no menu "⋯" da linha, ou "Calcular o preço" dentro do cadastro, pra entrar com essas porcentagens.',
      },
      {
        pergunta: 'O botão "+ Produto" ficou desligado',
        resposta: `O plano Vitrine guarda até ${COTA_VITRINE_PRODUTOS} produtos ativos, e a conta chegou nesse número. Desligue a chave "Ativo" de um produto que não vende mais, ou assine o Premium, que não tem limite de produtos.`,
      },
    ],
  },
  {
    slug: "calculadora",
    nome: "Calculadora de preço",
    grupo: "Produto, preço e venda",
    rota: "/calculadora",
    abrir: "Abrir a Calculadora",
    resumo:
      "Entram os custos reais da marca, sai o preço sugerido e quanto ele deixa de lucro depois das taxas.",
    trecho: "calculadora",
    passos: [
      {
        titulo: "Calcular o preço de um produto",
        itens: [
          'Escolha a aba: "Produto (físico/digital)", "Serviço (por hora)" ou "Encomenda (sob medida)".',
          'Em "Qual produto?", escreva o nome, como "Caderno A5". No Serviço o campo é "Qual serviço?" e na Encomenda, "Qual encomenda?".',
          'Em "Custos diretos (por unidade)", coloque matéria-prima, embalagem, mão de obra e outros custos de cada peça.',
          'Em "Custos fixos e salário", entram os custos fixos do mês, o "Pró-labore (seu salário)" e quantas peças a marca vende por mês, somando todos os produtos. Com os "Custos da marca" preenchidos no Financeiro, esses campos, a taxa e o imposto já vêm preenchidos numa conta nova. Dá pra mexer aqui pra simular, sem mudar o Financeiro. O botão "Puxar do Financeiro deste mês" traz os custos fixos que já estão lançados, e "Usar a reserva dos equipamentos" preenche a "Reserva de equipamento" com o total da aba "Equipamentos".',
          'Em "Sobre o preço de venda (%)", coloque a taxa da maquininha ou do marketplace, os impostos e, em "Quanto quer lucrar (%)", o lucro que a marca quer em cada venda. O lucro é uma porcentagem em cima do custo: com 100%, a peça que custa R$ 50 dá R$ 50 de lucro. A taxa e o imposto entram por cima, pra esse lucro chegar inteiro.',
          'O resultado mostra o "Preço sugerido", o custo por unidade, o "Preço mínimo (sem lucro)" pra não ter prejuízo e quanto a marca lucra. No Serviço também aparece o preço mínimo.',
          'Na "Encomenda (sob medida)", os custos fixos do mês entram em "Custos fixos (rateio do mês)", junto com quantas encomendas a marca faz por mês.',
        ],
      },
      {
        titulo: "Guardar o preço no catálogo",
        itens: [
          'No primeiro preço, a Pólia One guarda sozinha: com a conta parada por 2 segundos, o preço vai pro catálogo com o nome de "Qual produto?". Com o campo vazio, entra como "Primeiro produto" ou "Primeiro serviço".',
          'Pra trocar o nome depois de guardado, mude o "Qual produto?" e saia do campo. "Completar o cadastro" e "Ver no catálogo" ficam logo abaixo do preço.',
          'Logo abaixo do primeiro preço guardado vem "Anotar a primeira encomenda" ("Lançar o primeiro pedido" na aba Serviço). O botão abre o Novo pedido em Pedidos com esse produto já escolhido: falta só a cliente e o dia da entrega.',
          'A partir do segundo preço, clique em "Guardar esse preço". O cadastro do produto abre com o nome de "Qual produto?", o preço e o custo preenchidos: confira e clique em "Salvar produto".',
        ],
      },
      {
        titulo: "Recalcular um produto que já existe",
        itens: [
          'Em Produtos, no menu "⋯" da linha, clique em "Recalcular preço". O cadastro do produto abre com a Calculadora já aberta na seção "Preço".',
          'Ajuste os custos, clique em "Usar esse preço" e depois em "Salvar produto". O preço antigo fica no histórico do produto.',
          'A Calculadora também abre dentro de qualquer cadastro, em "Calcular o preço". Esta tela fica pra fazer uma conta sem cadastrar nada, como o preço de uma encomenda.',
        ],
      },
    ],
    bomSaber: [
      "A Calculadora abre em todo plano, do Vitrine ao Pro, e guarda o preço no produto. Calcular não conta no limite de produtos do Vitrine; guardar um produto novo conta.",
      'A aba "Encomenda (sob medida)" mostra o preço no Premium e no Pro.',
      "Com a Meta do mês criada, a Calculadora mostra quantas vendas desse produto fecham a meta.",
      'No Premium, "Quanto esse preço deixa em cada canal" compara o lucro por canal, com as taxas salvas em Vendas.',
      "Os valores aceitam o jeito de escrever do dia a dia: 1.500 é mil e quinhentos, e 12,50 é doze e cinquenta.",
      "No MEI, o imposto sobre a venda fica em 0: o DAS é um valor fixo e entra nos custos fixos do mês.",
    ],
    duvidas: [
      {
        pergunta: 'Por que o preço aparece como "R$ --"',
        resposta:
          'Aparece em três casos, e o motivo fica escrito logo abaixo do preço. Taxa e imposto somam 100% ou mais, e nenhum preço fecha a conta. Tem custo fixo ou pró-labore sem "Quantas peças a marca vende por mês" preenchido, e o custo inteiro cairia numa peça só. Ou algum campo tem um número que a conta não entende, marcado em vermelho.',
      },
      {
        pergunta: '"Quantas peças a marca vende por mês" é só deste produto',
        resposta:
          "Não, é de todos os produtos da marca. É esse número que divide os custos fixos e o salário entre as peças.",
      },
      {
        pergunta: "Pra onde foi o preço que eu calculei",
        resposta:
          'Pro catálogo, em Produtos, com o nome escrito em "Qual produto?". Se o campo ficou vazio, com o nome "Primeiro produto". Dá pra renomear quando quiser, e é esse nome que aparece no pedido.',
      },
    ],
  },
  {
    slug: "anuncios",
    nome: "Marketplaces",
    grupo: "Produto, preço e venda",
    rota: "/produtos/anuncios",
    // A volta do login de cada canal passa por /configuracoes/integracoes/*.
    outrasRotas: ["/configuracoes/integracoes"],
    abrir: "Abrir Marketplaces",
    resumo:
      "Conecta a loja da marca no marketplace e liga cada anúncio a um produto da Pólia, pra a venda baixar o estoque certo.",
    plano: "Pro",
    passos: [
      {
        titulo: "Antes de conectar: a conta de vendedora",
        itens: [
          "A marca precisa ter conta de vendedora aprovada no marketplace. A Pólia One não cria essa conta: ela lê os anúncios e os pedidos da loja que já existe lá.",
          "Abra a conta no próprio site do marketplace, com os dados da marca, e espere a aprovação antes de conectar.",
        ],
      },
      {
        titulo: "Conectar o canal de venda",
        itens: [
          'No menu, em "Cadastro de produtos", entre em "Marketplaces".',
          'No cartão do Mercado Livre, clique em "Conectar".',
          "Entre na conta da loja e autorize. Use a conta dona da loja, não a de colaboradora.",
          "Na volta, a Pólia One abre direto a tela de ligar os anúncios. Se a conexão não der certo, ela volta pra Marketplaces com o motivo.",
        ],
      },
      {
        titulo: "Ligar os anúncios aos produtos",
        itens: [
          'Em "Marketplaces", clique em "Ligar anúncios" no cartão do canal.',
          "A Pólia One já sugere o par de cada anúncio, primeiro pelo código (SKU) e depois pelo nome. Confira linha por linha.",
          'Em cada anúncio, escolha o produto da Pólia, "Criar produto novo na Pólia" ou "Não ligar".',
          'Pra trazer vários de uma vez, clique em "Marcar os sem par como produto novo". Antes, veja se algum já está no cadastro com outro nome, pra não duplicar. Anúncio com código (SKU) que já existe em outro produto não vira produto novo: escolha esse produto na lista.',
          'Clique em "Salvar N ligações". Nada fica ligado antes disso.',
        ],
      },
      {
        titulo: "Deixar o anúncio quase pronto no cadastro",
        itens: [
          'Em "Cadastro de produtos", abra o produto e, na seção "Marketplaces", clique em "Ficha do anúncio".',
          "Preencha marca, modelo, material, cor e medidas da peça. Marca em branco usa o nome do negócio.",
          'Em "Outras características", escreva o nome igual ao do marketplace, como "Quantidade de folhas", e o valor.',
          'Peso, medidas do pacote e prazo de produção também ficam aqui. Quem tem a Loja da marca preenche em "Na loja".',
          'Em "Anunciar produto", a ficha abre com esses dados. Confira antes de criar o anúncio.',
        ],
      },
      {
        titulo: "Criar um anúncio no Mercado Livre",
        itens: [
          'No cartão do Mercado Livre, clique em "Anunciar produto" e escolha um produto com foto.',
          "Confira título, descrição, categoria, ficha, medidas do pacote, tipo de anúncio e preço.",
          'Em "Quantidade à venda", o Mercado Livre exige um número. Peça por encomenda: coloque quantas dá pra produzir no prazo.',
          'Em produto com variações, preencha "Preço (R$)" e "Quantidade" de cada uma, em "Preço e quantidade de cada variação".',
          'Clique em "Criar anúncio pausado" (com várias variações, "Criar anúncios pausados"). Depois, em Anúncios, no Mercado Livre, procure entre os pausados, confira e reative.',
        ],
      },
      {
        titulo: "Deixar o estoque por conta da Pólia",
        itens: [
          'Com o canal conectado, ligue a chave "A Pólia cuida do estoque" no cartão da integração.',
          "Daí em diante, cada venda, entrada ou ajuste de estoque na Pólia atualiza a quantidade dos anúncios ligados.",
        ],
      },
    ],
    bomSaber: [
      "Conectar um canal é do Pro.",
      'Em "Acréscimo no preço por canal", cada marketplace ganha o seu % a mais, como 40% no Mercado Livre. Vale com ou sem conexão. O cadastro do produto mostra o preço de cada canal; a Pólia One não muda o preço do anúncio no marketplace.',
      'Os pedidos só começam a chegar em Vendas depois que os anúncios estão ligados, e entram como "a receber".',
      "No Mercado Livre, quantidade zero pausa o anúncio. Anúncio no Full continua com o estoque do Mercado Livre.",
      "Produto ou variação que nunca teve movimento de estoque começa com a quantidade que está no anúncio. Quem já tem movimento continua com o estoque da Pólia.",
      "No Mercado Livre, o produto novo vem também com fotos (até 5), descrição, peso e medidas da embalagem, quando o anúncio tem.",
      "Produto com variações vai pro Mercado Livre com o preço e a quantidade de cada uma, até 20. Na maioria das contas, cada variação vira um anúncio, agrupado com os outros; nas contas do modelo antigo, é um anúncio só e o preço precisa ser igual em todas.",
      "O EAN oficial, da GS1, vai junto com o anúncio. O que a Pólia gera é de uso interno e fica só no cadastro.",
      "Produto que não controla estoque na Pólia continua assim depois de anunciado: a quantidade fica só no Mercado Livre, e é lá que se muda.",
      "A Pólia não coloca anúncio no ar, não responde compradora e não guarda dados de quem comprou.",
      'O TikTok Shop ainda está em teste e não abre pra todas as contas. Onde já está liberado, "Anunciar produto" envia um produto da Pólia como rascunho, e a publicação é feita na Central do Vendedor do TikTok. Se a categoria sugerida não vier ou vier errada, use "Procurar categoria". Os "Dados fiscais" do cadastro não vão pela integração: a tela mostra eles pra colar na Central do Vendedor.',
      'Na lista de "Anunciar produto", cada produto já enviado mostra a situação no TikTok (rascunho, em análise, no ar ou reprovado, com o motivo quando o TikTok informa). Mudança no cadastro ou no TikTok não passa sozinha de um lado pro outro. Pra levar da Pólia pro TikTok, abra "Anunciar produto", clique em "Atualizar anúncio" e marque o que vai: "Preço", "Título e descrição", "Fotos do cadastro" ou "Peso e medidas do pacote". Rascunho continua rascunho; em anúncio no ar, o preço vale na hora e o restante passa pela análise do TikTok. O envio já liga o anúncio ao produto da Pólia; se algum ficar sem ligação, a lista mostra o botão "Ligar ao produto". Com a chave "A Pólia cuida do estoque" ligada, peça em pedido ainda não pago sai da conta: enquanto ele está aberto, o TikTok mostra essa quantidade a menos.',
      'A Shopee ainda está em teste e não abre pra todas as contas. Onde já está liberada, "Ligar anúncios" traz o produto novo com fotos (até 5), descrição, peso, medidas e preço de cada variação, já sem o acréscimo da Shopee, se houver um configurado. "Anunciar produto" cria o anúncio pausado, já ligado ao produto, e quem coloca no ar é você, na Central do Vendedor da Shopee.',
      'Na Shopee, "Atualizar anúncio" leva da Pólia só o que for marcado: "Preço", "Título e descrição", "Fotos do cadastro", "Peso e medidas do pacote" ou "Dados fiscais".',
      'Os "Dados fiscais" vão pra Shopee dentro do anúncio, em "Anunciar produto" ou "Atualizar anúncio": NCM, os dois CFOP, CSOSN, origem e unidade de medida. A Shopee aceita todos ou nenhum. O que for preenchido fica guardado no produto, e o próximo já abre com CFOP, CSOSN, origem e unidade do último: confira se valem pra ele. Na dúvida sobre os códigos, confirme com a contabilidade.',
      'Na Shopee, pedido pago vira venda "a receber" em alguns minutos, com a taxa que a Shopee informa: tudo o que ela desconta do repasse, como comissão, cupom da loja e a parte do frete que é sua. Pedido cancelado devolve o estoque. A Shopee pode mudar esse valor até concluir o pedido, e a venda na Pólia acompanha: enquanto isso aparece "Taxa prevista pela Shopee". Pedido com devolução fica com a taxa que já estava. Com a chave "A Pólia cuida do estoque" ligada, a quantidade dos anúncios ligados na Shopee segue a da Pólia. Peça em pedido ainda não pago sai da conta: enquanto ele está aberto, a Shopee mostra essa quantidade a menos.',
    ],
    duvidas: [
      {
        pergunta: "Chegou um pedido e o estoque não baixou",
        resposta:
          'O anúncio desse pedido não estava ligado a um produto. Abra "Ligar anúncios", ligue esse anúncio e salve. Os próximos pedidos já baixam o estoque.',
      },
      {
        pergunta: "Desconectar apaga as vendas que já entraram",
        resposta:
          "Não. Desconectar para a chegada de pedidos novos e desfaz as ligações. As vendas que já entraram continuam em Vendas.",
      },
    ],
  },
  {
    slug: "vendas",
    nome: "Vendas",
    grupo: "Produto, preço e venda",
    rota: "/vendas",
    abrir: "Abrir Vendas",
    resumo: "O que vendeu, por qual canal, pra quem e quanto a marca lucrou em cada venda.",
    trecho: "vendas",
    passos: [
      {
        titulo: "Registrar uma venda",
        itens: [
          'Clique em "+ Registrar venda".',
          'Preencha a "Data" e "Por onde vendeu": Instagram, WhatsApp, Presencial ou feira, Encomenda, Site ou Outro. Escolha a cliente, se quiser.',
          'Em "Itens", escolha o produto, a variação (quando tiver), a quantidade e confira o preço, que vem do catálogo. "+ Adicionar item" põe mais um produto na mesma venda.',
          'Se teve desconto, frete cobrado ou taxa da maquininha, preencha. A "Forma de recebimento" já puxa a taxa salva.',
          'Deixe marcado "Dinheiro já recebido" se o dinheiro já entrou. Desmarcado, a venda fica "a receber".',
          'Confira o resumo, com o total, quanto a marca lucra e como fica o estoque, e clique em "Registrar venda".',
        ],
      },
      {
        titulo: "Acompanhar e corrigir",
        itens: [
          'No topo, "Vendas", "Entrou", "A marca lucrou" e "Estoque baixo" resumem o período escolhido.',
          'Use as abas "Todas as vendas", "Mais vendidos", "Quem compra" e "Orçamentos".',
          'Abra uma venda pra "Marcar como recebida" ou "Cancelar venda". Cancelada, os itens voltam pro estoque e o lançamento sai do Financeiro.',
          'Em "Taxas de recebimento", salve a porcentagem de cada forma de pagamento. A Pólia One usa esses números no lucro de cada venda.',
          'Na parte "Marketplaces" do mesmo modal, preencha o que a Shopee, o TikTok Shop e o Mercado Livre cobram. Vende em outro lugar? "Adicionar marketplace" cria uma linha com o nome que você escrever. O TikTok Shop em branco segue a tarifa oficial do TikTok, até o TikTok informar a taxa do pedido.',
          'Pedido do TikTok Shop entra com "Taxa estimada do TikTok Shop". Quando o TikTok informa o valor, a Pólia One troca pela "Taxa prevista pelo TikTok Shop" e, depois do repasse, pela "Taxa do TikTok Shop", já com a comissão de quem indicou. O valor lançado no Financeiro acompanha.',
          '"Ver como quadro" abre o quadro de Pedidos, com os pedidos que têm dia de entrega.',
        ],
      },
    ],
    bomSaber: [
      "Vendas é do Premium e do Pro.",
      'Pedido anotado no quadro de Pedidos também é venda: aparece aqui pelo canal "Encomenda", no dia em que foi anotado.',
      "A venda daqui baixa o estoque e entra no Financeiro assim que o dinheiro é recebido.",
      'Pedidos do Mercado Livre entram sozinhos, como "a receber", quando o canal está conectado e os anúncios ligados.',
      "A venda sai de um produto do catálogo. Sem produto cadastrado, a tela pede pra ir em Produtos antes.",
    ],
    duvidas: [
      {
        pergunta: 'Por que a venda aparece "sem custo"',
        resposta:
          "Algum produto dessa venda estava sem custo no catálogo, então a Pólia One não tinha como calcular quanto lucrou. Preencha o custo em Produtos: as vendas que ficaram sem custo passam a usar esse custo, e o lucro se corrige.",
      },
      {
        pergunta: 'Qual a diferença pra "+ Venda" do Financeiro',
        resposta:
          "Nenhuma. O botão do Financeiro abre o mesmo formulário de Vendas: registra a venda, guarda o custo de cada produto, baixa o estoque e lança o dinheiro.",
      },
      {
        pergunta: "Como desfazer uma venda",
        resposta:
          'Abra a venda e clique em "Cancelar venda". O estoque e o Financeiro voltam, e a venda fica na lista como cancelada.',
      },
    ],
  },
  {
    slug: "financeiro",
    nome: "Financeiro",
    grupo: "Dinheiro e números",
    rota: "/financeiro",
    abrir: "Abrir o Financeiro",
    resumo: "Tudo o que entrou e saiu no mês, e quanto a marca lucrou no fim.",
    passos: [
      {
        titulo: "Lançar uma entrada ou uma saída",
        itens: [
          'No topo da tela, escolha o mês e clique em "+ Entrada" ou "+ Saída".',
          'Preencha o "Valor (R$)" e a "Data". A "Descrição" é opcional.',
          'Escolha a "Categoria". Se nenhuma servir, "+ nova categoria" cria a sua. Pra Projeção, só as categorias de custo fixo da lista (como "Espaço (aluguel)", "Internet e telefone" e "Marketing") contam como custo fixo; "Outros" e as criadas na hora ficam fora.',
          'Clique em "Salvar lançamento".',
          'Venda de produto vai por "+ Venda": ela abre o formulário de Vendas e guarda o custo de cada produto, que o "Lucro do mês" desconta.',
          'O que foi lançado no mês fica na aba "Lançamentos". "Todos", "Entradas" e "Saídas" filtram a lista.',
        ],
      },
      {
        titulo: "Trazer o extrato do banco",
        itens: [
          'Clique em "Mais", depois em "Importar extrato" e em "Escolher arquivo". Vale .ofx, .csv e .xml de nota fiscal, até vários de uma vez.',
          "Confira cada linha, troque o tipo ou a categoria quando precisar. Linha que já foi importada vem desmarcada.",
          'Clique em "Importar N lançamentos". "Desfazer importação" volta tudo, se precisar.',
        ],
      },
      {
        titulo: "Acompanhar o que falta receber",
        itens: [
          'A aba "A receber" junta as vendas marcadas como a receber em Vendas e as contas que você cadastra em "+ Nova conta a receber": fiado, resto de encomenda, parcela da cliente.',
          'Na conta nova, preencha o que vai receber, o valor e a data combinada. "Cliente" e "Documento" são opcionais, e "Dividir em parcelas" cria uma conta por mês.',
          'Quando o dinheiro cair, clique em "Recebi". Na conta, escolha a "Forma de recebimento": se a forma tem taxa cadastrada em Vendas, a Pólia One já mostra quanto deve cair, e você confere em "Valor que caiu (R$)".',
          'Só depois do "Recebi" o valor vira uma entrada do mês.',
        ],
      },
      {
        titulo: "Fechar o mês",
        itens: [
          'Na aba "Fechamento", os cartões mostram quanto entrou em cada forma de recebimento e quanto saiu em cada forma de pagamento, pra bater com o extrato do banco e o relatório da maquininha.',
          'Na entrada, a forma vem do que você escolhe em "Forma de recebimento": no lançamento, na venda e no "Recebi". Na saída, vem da "Forma de pagamento": no lançamento e na conta a pagar. Lançamento sem forma aparece em "Não informada".',
          '"Ver o dia a dia" abre a tabela de cada dia por forma, com as saídas ao lado. Embaixo dos cartões aparecem as taxas descontadas no recebimento e os juros pagos nas contas.',
          '"Baixar planilha do mês" baixa um arquivo que abre no Excel, com cliente ou fornecedor, documento, forma, valor original e valor pago ou recebido de cada lançamento.',
          '"Escolher período" (ou "Mais" e depois "Baixar relatório") baixa a mesma planilha por "Semana", "Mês", "Últimos 12 meses" ou "Escolher datas", com "Entradas e saídas", "Só entradas" ou "Só saídas". Vale pros últimos 12 meses.',
        ],
      },
      {
        titulo: "Cadastrar os custos da marca",
        itens: [
          'Na aba "Custos da marca", preencha uma vez o que a marca gasta todo mês e não é de uma peça só. A Calculadora de preço usa esses números em todo produto.',
          'Em "Custos fixos do mês", coloque o total ou clique em "Detalhar os custos fixos" pra preencher item por item. "Puxar do Financeiro deste mês" traz o que já foi lançado.',
          'Em "Salário e vendas", preencha o "Pró-labore (seu salário) (R$)", o mesmo da Projeção, e as "Peças vendidas por mês", somando todos os produtos. Com vendas registradas, a Pólia One sugere a média dos últimos 3 meses em "Usar".',
          'Em "Sobre cada venda (%)", preencha o "Imposto sobre a venda (%)" (no MEI, 0: o DAS entra nos custos fixos) e a "Taxa de recebimento (%)" da maquininha, do Pix ou do link.',
          'Clique em "Salvar os custos da marca". Mudou o aluguel ou o salário? É só voltar aqui e salvar de novo.',
        ],
      },
      {
        titulo: "Não esquecer as contas do mês",
        itens: [
          'Na aba "A pagar", clique em "+ Nova conta a pagar" e preencha a conta, o valor e o vencimento. "Fornecedor" e "Documento" (nota, boleto ou ID do Pix) são opcionais.',
          'Marque "Repete todo mês" pra conta fixa, ou "Dividir em parcelas" pra compra parcelada: a Pólia One cria uma conta por mês e mostra quanto fica cada parcela.',
          'Quando pagar, clique em "Paguei". Só aí ela vira uma saída do mês, com a "Forma de pagamento" que você escolheu no cadastro da conta (boleto, Pix, cartão...).',
          'Pagou com juros, com desconto, em outro dia ou de outro jeito? Use "Paguei em outra data ou valor" no menu da conta. A saída entra com o valor e a forma de pagamento que você marcar, e a conta guarda o original pra comparar.',
        ],
      },
    ],
    bomSaber: [
      "O Financeiro é do Premium e do Pro. No Vitrine, a entrada e a saída do mês são lançadas pelo Painel.",
      'A barra "Onde o mês está agora" compara o que entrou com a Meta do mês, que nasce em Metas. Ela aparece no mês de hoje, quando a meta existe.',
      'O mês escolhido no topo vale pra tela toda: os cartões "Entrou", "Saiu" e "Lucro do mês", a aba "Lançamentos" e o "Fechamento". "A pagar" e "A receber" mostram tudo o que está em aberto, de qualquer mês.',
      'O número ao lado de cada aba conta o que tem nela. Em "A pagar", ele fica vermelho quando tem conta atrasada.',
      '"Lucro do mês" é a mesma conta do "Quanto lucrou" do Painel: desconta o custo de cada produto vendido em Vendas, por isso pode ser menor que entradas menos saídas. Saída em "Insumos / estoque" não sai de novo, e "Compra de equipamento" fica fora.',
      "Excluir um lançamento não tem volta.",
      'No Premium e no Pro, "Resumo pro contador", no botão "Mais", baixa o mês em PDF ou CSV.',
    ],
    duvidas: [
      {
        pergunta: "Importar o mesmo extrato duas vezes duplica",
        resposta: "Não. A Pólia One reconhece as linhas que já entraram e deixa elas desmarcadas.",
      },
      {
        pergunta: "Editar uma parcela muda as outras",
        resposta:
          "Não. Cada parcela é uma conta: mudar o valor ou o vencimento de uma não mexe nas outras. Pra apagar o parcelamento inteiro, exclua parcela por parcela.",
      },
      {
        pergunta: "As vendas de Vendas aparecem aqui",
        resposta:
          'Aparecem em "Lançamentos" assim que o dinheiro é marcado como recebido. Enquanto estão a receber, ficam na aba "A receber", com o "Recebi" ali mesmo.',
      },
      {
        pergunta: "Marquei recebido por engano",
        resposta:
          'Na aba "A receber", abra "Ver as recebidas nos últimos 30 dias" e clique em "Desfazer". A venda de Vendas se corrige cancelando ela em Vendas.',
      },
      {
        pergunta: "Comprei insumo. Conta como custo fixo",
        resposta:
          'Lance na categoria "Insumos / estoque". A Projeção deixa essa categoria fora dos custos fixos, porque ela muda com a produção, e o "Lucro do mês" não tira essa saída de novo quando as vendas do mês têm o custo de cada produto.',
      },
      {
        pergunta: "Comprei uma máquina. Como lanço",
        resposta:
          'Cadastre na aba "Equipamentos", em Produtos, e clique em "Marcar como comprado". A saída aparece aqui em "Compra de equipamento" e fica fora do "Lucro do mês" e dos custos fixos. A parcela de cada mês entra no preço pela "Reserva de equipamento" da Calculadora e nos custos fixos da Projeção.',
      },
    ],
  },
  {
    slug: "metas",
    nome: "Metas",
    grupo: "Dinheiro e números",
    rota: "/metas",
    abrir: "Abrir Metas",
    resumo: "Até três metas acompanhadas por vez, em quantidade ou em reais, mais a Meta do mês.",
    trecho: "metas",
    passos: [
      {
        titulo: "Criar uma meta",
        itens: [
          'Clique em "Nova meta".',
          'Escreva a "Meta", por exemplo "chegar a 30 clientes fixas".',
          'Em "Formato da medida", escolha "Quantidade" ou "Dinheiro (R$)" e diga quanto quer alcançar.',
          'Preencha o "Valor atual, hoje" e, se quiser, a "Data alvo".',
          'Clique em "Criar meta".',
        ],
      },
      {
        titulo: "Criar a Meta do mês",
        itens: [
          'Clique em "Criar a Meta do mês" e diga quanto quer que entre no mês, em reais.',
          "Ela se atualiza sozinha: soma as entradas registradas no mês, as mesmas que o Painel e o Financeiro mostram.",
        ],
      },
      {
        titulo: "Atualizar e fechar",
        itens: [
          "Clique no valor atual do cartão, digite o novo e aperte Enter.",
          'Quando bater, clique em "Concluir". Abaixo de 100%, a Pólia One pede um segundo clique pra confirmar.',
          'No menu do cartão, "Arquivar" guarda a meta. As concluídas e arquivadas ficam em "Ver concluídas" e "Ver arquivadas", com "Reabrir".',
        ],
      },
    ],
    bomSaber: [
      "Metas é do Premium e do Pro.",
      "São até 3 metas ativas por vez. A Meta do mês não entra nessa conta.",
      "A Meta do mês não muda de nome: Painel, Financeiro, Calculadora e Projeção encontram ela por esse nome.",
    ],
    duvidas: [
      {
        pergunta: "Dá pra ter mais de 3 metas",
        resposta: "Ativas ao mesmo tempo, não. Conclua ou arquive uma pra abrir outra.",
      },
      {
        pergunta: "Por que não consigo digitar o valor da Meta do mês",
        resposta:
          "Porque ele vem das entradas do mês. Lance a entrada no Painel ou no Financeiro e a meta acompanha.",
      },
    ],
  },
  {
    slug: "projecao",
    nome: "Projeção e cenários",
    grupo: "Dinheiro e números",
    rota: "/projecao",
    abrir: "Abrir a Projeção",
    resumo:
      "Quantas vendas ainda faltam no mês pra empatar, pra pagar o seu salário e pra bater a Meta do mês, e o que muda se o preço ou o custo mexer.",
    // Sem `trecho` desde 24/11/2026 (ONE-241): o clipe narrado mostra a tela
    // antiga (total do mês, botões de cenário embaixo). Volta quando a
    // narração nova sair.
    passos: [
      {
        titulo: "Ler a projeção",
        itens: [
          'Abra a Projeção. Ela usa os produtos do catálogo, os custos fixos lançados no Financeiro (ou, sem nenhum lançado, os "Custos da marca"), a reserva da aba "Equipamentos", o que já entrou no mês e a Meta do mês.',
          '"Pra empatar" mostra quantas vendas ainda faltam pra pagar os custos fixos, com o total do mês ao lado.',
          '"Pra pagar o seu salário" soma o salário aos custos fixos.',
          '"Pra bater a meta" mostra quantas vendas faltam pra fechar a Meta do mês.',
        ],
      },
      {
        titulo: "Testar um cenário",
        itens: [
          'Clique em "E se eu cobrasse 10% a mais?" ou "E se meu custo caísse 10%?", logo abaixo do resultado. Os 10% saem sempre do valor real.',
          "Ou mexa nos campos: custos fixos, quanto quer tirar por mês, ticket médio, custo médio e Meta do mês.",
          'Durante o teste, a tela avisa "Simulação" e mostra embaixo de cada linha o número do seu mês real.',
          '"Voltar ao valor real" desfaz o teste.',
          'Gostou do salário e da meta? Clique em "Salvar salário e meta".',
        ],
      },
    ],
    bomSaber: [
      "A Projeção é do Premium e do Pro.",
      "Precisa de pelo menos um produto com preço. Faltando algo, a tela diz o quê e leva pra lá.",
      "Os custos fixos partem do último mês fechado. Se o mês atual já gastou mais, vale o mês atual.",
      'Só as saídas em categorias de custo fixo contam, como "Espaço (aluguel)", "Luz, água e gás", "Internet e telefone", "Ferramentas e assinaturas", "Marketing" e "Contador e imposto fixo". "Outros" e as categorias criadas na hora ficam fora, e o campo mostra quanto ficou.',
      'Sem nenhum custo fixo lançado no mês fechado nem no atual, a Projeção usa os "Custos da marca", da aba de mesmo nome no Financeiro.',
      'A "Reserva do mês" da aba "Equipamentos" entra nos custos fixos. O que já foi lançado no Financeiro em "Reserva de equipamento" naquele mês é descontado, pra não contar duas vezes.',
      "O salário parte do que foi salvo aqui e, sem isso, do pró-labore do mês passado. O pró-labore já tirado neste mês aparece só como informação.",
      '"Salvar salário e meta" guarda só esses dois. Os outros campos voltam ao valor real.',
    ],
    duvidas: [
      {
        pergunta: 'O que entra em "já entraram"',
        resposta:
          "Todas as entradas do mês no Financeiro, a mesma soma que enche a barra da Meta do mês em Metas.",
      },
      {
        pergunta: "Por que as vendas da meta são diferentes das de empatar",
        resposta:
          "A meta é o que precisa entrar, então divide pelo preço. Empatar é pagar os custos, então divide pelo lucro de cada venda.",
      },
      {
        pergunta: "Um produto ficou fora da média",
        resposta:
          'Ele está muito acima ou muito abaixo dos outros e puxaria a média. "Usar todos na média" põe ele de volta.',
      },
    ],
  },
  {
    slug: "clientes",
    nome: "Clientes",
    grupo: "Clientes e rotina",
    rota: "/clientes",
    abrir: "Abrir Clientes",
    resumo: "Cada cliente com contato, pedido, valor e status, do primeiro contato ao pós-venda.",
    trecho: "clientes",
    passos: [
      {
        titulo: "Cadastrar uma cliente",
        itens: [
          'Clique em "+ Adicionar".',
          'Preencha o "Nome". WhatsApp, outro contato e "De onde veio" ajudam a saber de onde vem a clientela.',
          'Escolha o "Status" e, se já tiver pedido, o produto e o "Valor da venda (R$)". Escolhendo o produto, o valor vem do catálogo.',
          'Clique em "Salvar".',
        ],
      },
      {
        titulo: "Acompanhar o pedido",
        itens: [
          "Clique no status da cliente na lista pra trocar.",
          'Antes do pedido: "Primeiro contato", "Orçamento enviado" ou "Pensando". No pedido: "Em espera", "Em produção", "Atrasado" ou "Entregue". Depois: "Pós-venda".',
          'Os filtros "Todas", "Leads", "Com pedido" e "Depois da entrega" separam a lista.',
        ],
      },
      {
        titulo: "Mandar a venda pro Financeiro",
        itens: [
          "O status da cliente organiza a lista e não lança dinheiro no Financeiro.",
          'Pedido do quadro: em Pedidos, leve o cartão até "Entregue" e clique em "Sim, lançar no Financeiro".',
          'Venda fora do quadro: clique no nome da cliente pra abrir a ficha e use "Registrar venda". O formulário pede o produto, baixa o estoque e lança no Financeiro.',
          'Venda sem produto cadastrado: no Financeiro, use "+ Entrada".',
        ],
      },
    ],
    bomSaber: [
      "Clientes é do Premium e do Pro.",
      '"Exportar CSV" baixa a lista completa, sempre com todas as clientes, sem olhar o filtro.',
      '"Link de captura" cria uma página pra cliente deixar o contato sozinha. Ela entra na lista como lead.',
      "Excluir uma cliente não tem volta, mas a venda já registrada continua no Financeiro.",
    ],
    duvidas: [
      {
        pergunta: 'Cadê o botão "Registrar venda" da lista',
        resposta:
          'Saiu, porque podia lançar em dobro uma venda que já tinha entrado por Pedidos. Agora a venda entra por Pedidos ou pela ficha da cliente. Quem já tinha registrado continua com "Registrada · ver no Financeiro".',
      },
      {
        pergunta: "Mudei o valor depois de registrar. O Financeiro muda",
        resposta: "Não. Edite o lançamento direto no Financeiro.",
      },
    ],
  },
  {
    slug: "planner",
    nome: "Planner",
    interno: true,
    grupo: "Clientes e rotina",
    rota: "/planner",
    abrir: "Abrir o Planner",
    resumo:
      "Um quadro por projeto, com colunas das ideias até o pronto. Cada cartão tem prazo e pode ficar ligado a uma meta.",
    passos: [
      {
        titulo: "Criar um quadro",
        itens: [
          'Clique em "Novo quadro" e dê um nome, como "Feira de artesanato".',
          'Clique em "Criar". O quadro abre na hora, com as colunas "Ideias & pendências", "Planejado", "Hoje", "Em progresso", "Pausado" e "Pronto".',
        ],
      },
      {
        titulo: "Trabalhar com os cartões",
        itens: [
          "Clique no + de uma coluna, escreva o nome do cartão e aperte Enter.",
          "Clique no cartão pra abrir os detalhes: tags, descrição, início, prazo, horário, horas por dia e a meta ligada.",
          'Arraste o cartão entre as colunas, ou use a seta "Avançar".',
          'Terminou? Marque a caixinha do cartão e confirme. Ele vai pro "Pronto".',
          'Os filtros "Hoje", "7 dias", "30 dias" e "Tudo" mostram só o que cai no período.',
        ],
      },
    ],
    bomSaber: [
      'O quadro "Pedidos" já vem pronto, é sempre o primeiro da lista e não conta no limite de quadros. Ele tem tutorial próprio.',
      "Sem limite de quadros nem de cartões.",
      "As colunas podem ser renomeadas no lápis, mas são sempre seis.",
      "Todo cartão com prazo aparece no Calendário.",
      "Apagar um cartão ou um quadro não tem volta.",
    ],
    duvidas: [
      {
        pergunta: 'O cartão sumiu com o filtro "Hoje"',
        resposta:
          'O período dele, do início ao prazo, não passa por hoje. Troque pra "Tudo" ou ajuste as datas.',
      },
      {
        pergunta: "Ligar o cartão a uma meta muda o progresso dela",
        resposta: "Não. A ligação serve pra lembrar a que meta o cartão responde.",
      },
    ],
  },
  {
    slug: "pedidos",
    nome: "Pedidos",
    grupo: "Clientes e rotina",
    rota: "/pedidos",
    abrir: "Abrir os Pedidos",
    resumo:
      "Um quadro pronto com cada pedido: a cliente, o que ela pediu, o dia da entrega e se já pagou. Na entrega, o dinheiro entra no Financeiro.",
    passos: [
      {
        titulo: "Anotar um pedido",
        itens: [
          'No menu, abra "Pedidos" e clique em "Novo pedido". Com o catálogo vazio, clique em "Cadastrar o produto": o cadastro abre ali mesmo e, salvo, o pedido continua.',
          'Em "Cliente", escolha da lista ou digite um nome novo.',
          'Em "Onde vendeu", escolha o canal: "Encomenda" (o que já vem marcado), Instagram, WhatsApp, "Vitrine online", "Loja da marca", Shopee, TikTok Shop, Mercado Livre e outros.',
          'Escolha o produto do catálogo, a variação (quando tiver) e a quantidade. O preço vem do catálogo. "+ mais um produto" põe outro item no mesmo pedido.',
          'Escolha o dia em "Entrega" e responda "Já pagou?".',
          'Em "Forma de pagamento", escolha Pix, Dinheiro, Débito, "Crédito à vista", "Crédito parcelado" ou "Link de pagamento", ou deixe "A definir". A taxa vem sozinha pela regra dessa forma nas taxas de recebimento, e dá pra digitar outra por cima.',
          'Em Shopee, TikTok Shop ou Mercado Livre, o pagamento é o próprio marketplace e a taxa vem da regra dele ("Taxa da Shopee", por exemplo). Sem regra cadastrada, clique em "Cadastrar as taxas de recebimento".',
          "Embaixo, o total mostra a taxa e quanto fica do pedido.",
          'Clique em "Anotar pedido". Ele entra em "A fazer".',
        ],
      },
      {
        titulo: "Mover o pedido até a entrega",
        itens: [
          'As colunas são "A fazer", "Em produção", "Pronto" e "Entregue". Arraste o cartão ou use a seta dele.',
          'Clique no cartão pra abrir o pedido. Em "Andamento" dá pra trocar a coluna; ali também se muda o dia da entrega ou se cancela.',
          'No pedido aberto, o bloco do pagamento mostra a forma e a taxa. Nos pedidos anotados à mão e nos da Vitrine online, troque a "Forma de pagamento" ou a taxa e clique em "Salvar o pagamento". Se o pedido já foi pago, o valor no Financeiro acompanha.',
          'Quando um pedido não pago chega em "Entregue", o cartão pergunta "O dinheiro já entrou?". "Sim, lançar no Financeiro" lança o valor.',
          "No topo, a Pólia One mostra as entregas de hoje, as de amanhã, as atrasadas e quanto entra na semana.",
        ],
      },
      {
        titulo: "Receber os pedidos da Vitrine online",
        itens: [
          'Monte a loja em "Vitrine online", no menu. Cada pedido que a cliente confirma na loja entra em "A fazer", com o nome e o WhatsApp dela, os produtos, a variação de cada um e o endereço na observação.',
          "Na hora em que a cliente confirma, a Pólia One manda um e-mail com o nome dela, os produtos e o total, e um aviso no celular se o app estiver instalado.",
          "A cliente continua indo pro WhatsApp da loja depois de confirmar. Se ela não mandar a mensagem, o pedido já está guardado aqui.",
        ],
      },
    ],
    bomSaber: [
      'O pedido é uma venda: baixa o estoque quando é anotado e aparece em Vendas, no canal escolhido em "Onde vendeu".',
      'Pedido pago na Shopee, no TikTok Shop ou no Mercado Livre entra sozinho em "A fazer", com a entrega marcada para 2 dias úteis depois da venda. A data pode ser mudada no pedido.',
      'Quando o marketplace informa que o pedido foi entregue, o cartão vai sozinho para "Entregue". O valor continua a receber: o cartão pergunta "O dinheiro já entrou?" e só lança no Financeiro depois do sim.',
      'Pedido da Loja da marca chega com a forma que o Mercado Pago informou (Pix, "Crédito à vista" ou "Crédito parcelado") e com a taxa do Mercado Pago. Pedido da Shopee, do TikTok Shop e do Mercado Livre mostra o nome do marketplace e a taxa dele. Nesses, o pagamento não muda no pedido.',
      'Pedido da Vitrine online chega com a forma "A definir": a cliente combina pelo WhatsApp, e a forma se escolhe depois, no pedido.',
      'Quando a cliente usa um cupom da Vitrine online, o pedido mostra o "Subtotal", a linha "Cupom" com o desconto e o "Total" já com desconto.',
      'Pedido da vitrine online entra como "a receber", com a entrega marcada pelo prazo de produção da loja, e aparece em Vendas no canal "Vitrine online". A cliente vira ficha em Clientes, pelo WhatsApp.',
      'Pedido pago na hora entra no Financeiro na hora. "Ainda não" deixa o valor a receber até a entrega.',
      "Atrasado é o pedido aberto com o dia da entrega já passado. O cartão avisa em vermelho.",
      '"Entregue" mostra o que foi entregue nos últimos 7 dias, contando a entrega combinada ou o dia em que o pedido chegou em "Entregue". Pedido atrasado que você finaliza hoje continua ali. Os mais antigos continuam em Vendas.',
      "O quadro de Pedidos abre em todo plano, do Vitrine ao Pro, sem limite de pedidos abertos.",
      'Lançar a próxima encomenda e levar um pedido até "Entregue" são os dois primeiros dos Primeiros passos do Painel.',
      'O cartão mostra quanto o pedido lucra quando o produto tem custo. Sem custo, ele avisa "falta o custo pra mostrar o lucro": coloque em Produtos e a Pólia One corrige a venda.',
      'Pedido novo que chega pela Vitrine online também aparece no sino, no alto da tela, com o nome da cliente e o valor, e chega por e-mail na hora. Pra desligar o e-mail, abra "Configurações" e, em "Notificações", desligue "Pedido novo da Vitrine online".',
      'Às 18h da véspera, a Pólia One manda um e-mail com os pedidos que têm entrega no dia seguinte e ainda não foram entregues, e um aviso no celular se o app estiver instalado. Sem entrega amanhã, não sai nada. Pra desligar, abra "Configurações" e, em "Notificações", desligue "Entregas de amanhã".',
    ],
    duvidas: [
      {
        pergunta: "Cancelei um pedido. O que acontece",
        resposta:
          "Os itens voltam pro estoque, o valor sai do Financeiro e o pedido sai do quadro. Em Vendas, ele fica como cancelado.",
      },
      {
        pergunta: "Combinei outro dia com a cliente",
        resposta: 'Abra o pedido, troque a data em "Entrega" e clique em "Salvar a nova data".',
      },
      {
        pergunta: "O pedido da vitrine veio com outro preço",
        resposta:
          "O preço é o que estava na vitrine na hora do pedido. Confirme com a cliente pelo WhatsApp antes de começar a produção.",
      },
    ],
  },
  {
    slug: "catalogo",
    nome: "Vitrine online",
    grupo: "Clientes e rotina",
    rota: "/catalogo",
    abrir: "Abrir a Vitrine online",
    resumo:
      "A loja da marca num endereço da Pólia, com os produtos, as fotos e as variações de Produtos. A cliente monta o carrinho e confirma, e o pedido cai em Pedidos.",
    // trecho "catalogo" fora desde 22/11/2026: o clipe mostra o menu antigo
    // ("Catálogo"). Volta quando a narração nova sair (card no Kanban).
    passos: [
      {
        titulo: "Abrir a loja",
        itens: [
          'No menu, abra "Vitrine online". Em "Endereço", confira o endereço da loja: ele fica em one.usepolia.com.br/loja/ seguido do nome que você escolher.',
          'Clique em "Salvar a loja", na barra embaixo da tela, e ligue "Loja aberta": o interruptor vale na hora, sem precisar salvar de novo. Com a loja aberta, o botão "Ver a loja" abre a vitrine como a cliente vê.',
          'Depois, quando alguma coisa muda, a barra "Salvar a loja" volta a aparecer presa embaixo da tela, com "Desfazer" pra voltar ao que estava salvo. "Loja aberta", capa, favicon, banners e as cores da paleta valem na hora e não passam por ela.',
        ],
      },
      {
        titulo: "Dar a cara da marca",
        itens: [
          'O logo e a cor vêm de Configurações, em "Logo e cor" ("Trocar o logo em Configurações" leva até lá). Em "Cara da loja", dá pra subir uma capa, trocar a cor de destaque e escrever a chamada e o texto de apoio.',
          'Ainda em "Cara da loja", "Subir um favicon" troca o ícone da aba do navegador: PNG quadrado, de 48 a 512 px (o ideal é 512 x 512), até 1 MB. Sem favicon, a aba mostra o ícone da Pólia.',
          "Sem capa, a loja monta a abertura com as fotos dos produtos.",
        ],
      },
      {
        titulo: "Pôr um banner rotativo",
        itens: [
          'Em "Banner rotativo", clique em "Subir o primeiro banner" e escolha uma imagem de qualquer tamanho, em JPG, PNG ou WEBP de até 15 MB. Cabem até 5.',
          'A janela "Ajustar o banner" mostra a parte da imagem que aparece na loja, em 1600 x 600 px. Em "Posição do corte", ande o corte pra cima e pra baixo (ou pros lados, se a imagem for deitada) e clique em "Usar este corte".',
          "Na vitrine, elas passam sozinhas no topo, uma a cada 5 segundos. As setas de cada banner mudam a ordem e a lixeira tira.",
          "Com banner, o nome da loja fica em cima dele e a capa sai do topo. A chamada, se tiver, aparece logo abaixo.",
        ],
      },
      {
        titulo: "Montar a paleta de cores",
        itens: [
          'Em "Paleta de cores", escolha a cor, escreva o código (opcional) e o nome e clique em "Adicionar cor". Cada cor salva na hora.',
          '"Colar várias de uma vez" aceita uma lista, uma cor por linha: código, nome e a cor no formato #RRGGBB (ex.: 801 Azul Bondi #6DA9D2).',
          'Pra cliente escolher a cor, abra o produto em Produtos e marque "A cliente escolhe a cor da paleta da loja". Na página do produto, as cores aparecem em bolinhas, com "Cor da foto" primeiro.',
          'Se o produto aceita "Até 2 cores misturadas" (ou 3), a cliente marca uma cor ou mistura até esse número, e o pedido chega com as cores na ordem em que ela tocou, por exemplo "Cores 812 Hibisco + 806 Off White".',
          '"Mostrar as cores na página inicial" põe uma faixa com a paleta logo abaixo do topo. As cores pra escolher ficam na página de cada produto, com o "Aviso sobre as cores" embaixo. Os dois valem depois de "Salvar a loja".',
        ],
      },
      {
        titulo: "Dizer como a loja vende",
        itens: [
          'Em "Como a loja vende", preencha o WhatsApp da loja, o Instagram, o prazo de produção em dias úteis, o sinal pra começar e como é a entrega.',
          "O prazo marca o dia da entrega de cada pedido no quadro. Com sinal acima de 0, a loja mostra quanto a cliente paga pra começar.",
          'Desligue "Pedir o endereço da cliente" quando a entrega é sempre combinada na conversa.',
          '"Aviso no topo da loja" mostra uma frase numa faixa no topo de todas as páginas da loja, como um prazo de Natal. Vazio, a faixa some.',
        ],
      },
      {
        titulo: "Criar um cupom de desconto",
        itens: [
          'Em "Cupons de desconto", no bloco "Novo cupom", escreva o "Código" (de 3 a 30 letras ou números, como NATAL10), escolha em "O que o cupom dá" ("Desconto em porcentagem (%)" ou "Desconto em reais (R$)") e o desconto.',
          'Em "Vale para", o desconto pode valer em "Todos os produtos", em "Uma categoria", em "Uma coleção" ou em "Produtos escolhidos", marcados na lista.',
          '"Vale até" e "Limite de usos" são opcionais: o cupom para de valer no fim do dia escolhido ou quando chega no limite. Clique em "Criar cupom". Ele salva na hora.',
          'Na loja, a cliente digita o código no carrinho e clica em "Aplicar". O desconto, o total e o sinal aparecem antes de ela confirmar, e a Pólia confere o cupom de novo quando grava o pedido.',
          "A chave de cada cupom liga e desliga. Cupom que nunca foi usado tem a lixeira; cupom usado só desliga, pra o pedido antigo continuar mostrando o código.",
        ],
      },
      {
        titulo: "Escolher os produtos, a ordem e as fotos",
        itens: [
          'Os produtos se montam em Produtos. No alto da Vitrine online, o resumo mostra quantos estão na vitrine e quantos estão sem foto, e "Abrir Produtos" leva até lá.',
          'Pra pôr ou tirar um produto, abra ele em Produtos e marque "Mostrar na Vitrine online", ou use a chave "Vitrine" na lista. Nome, preço e variações vêm de lá.',
          'Produto sem foto não aparece na loja, mesmo marcado: a lista de Produtos mostra "sem foto" ao lado da chave "Vitrine". Envie a foto no cadastro do produto e ele entra na loja.',
          'Quem aparece primeiro na vitrine se escolhe no campo "Ordem" da lista de Produtos: primeiro os produtos com número, depois os sem número, do cadastro mais recente pro mais antigo.',
          'A categoria e as fotos ficam no cadastro do produto: "Categoria na vitrine" e "Fotos" (até 5, a primeira é a da vitrine). Quando a categoria separa os produtos (duas categorias, ou uma e produtos sem categoria), a vitrine mostra botões pra cliente filtrar.',
        ],
      },
    ],
    bomSaber: [
      "O preço do pedido é sempre o de Produtos na hora da compra: a loja não deixa mudar o valor pelo navegador.",
      'Pedido da loja entra em Pedidos como "a receber", em "A fazer", e a cliente vira ficha em Clientes pelo WhatsApp.',
      "O endereço da loja fica com a marca: depois de usado, não passa pra outra conta.",
      'Produto de "Pronta entrega" ganha a etiqueta na vitrine. Pedido só com pronta entrega entra em Pedidos com entrega pra hoje; misturado com encomenda, vale o prazo de produção da loja.',
      "A Vitrine online abre em todo plano, do Vitrine ao Pro. Conta sem assinatura ativa fica com a loja fechada, mostrando que não está aberta agora; os produtos e as fotos continuam guardados.",
      'Cada pedido novo da loja aparece no sino, no alto da tela, e chega por e-mail na hora, com o nome da cliente, os produtos e o total. Quem usa o app recebe também um aviso no celular. O aviso desliga em Configurações, em Notificações, na chave "Pedido novo da Vitrine online".',
      'Em "Endereço", o bloco "No domínio da marca" pede a loja num endereço próprio, como suamarca.com.br. Quem liga o domínio é o Pólia Lab, como serviço à parte: "Pedir o domínio próprio" abre um chamado já escrito, e a resposta chega em Seus chamados. Com o domínio ligado, o bloco mostra o endereço.',
      'Com 8 produtos ou mais, a loja ganha o campo "Buscar produto": ele acha pelo nome, sem ligar pra acento, e soma com a categoria escolhida.',
      'Pedido com cupom chega em Pedidos com "Cupom" e o valor do desconto, e o Financeiro entra com o total já com desconto.',
      "Cupom de uma categoria, coleção ou produtos escolhidos dá desconto só neles. Se o carrinho não tem nenhum, a loja avisa e o pedido sai sem o cupom.",
      'Cupom "Só no Pix", "Só no cartão" ou de "Frete grátis" vale só na loja da marca, que cobra e calcula o frete. Na Vitrine online, a loja avisa a cliente e não aplica.',
    ],
    duvidas: [
      {
        pergunta: "Posso usar um domínio meu",
        resposta:
          "O domínio próprio (suamarca.com.br) é um serviço da Pólia Lab. Com ele, o domínio mostra a mesma Vitrine online, com tudo o que você monta aqui: banner, categorias, ordem, cores e produtos. Sem ele, a Vitrine online mora no endereço da Pólia.",
      },
      {
        pergunta: "A cliente precisa ter conta",
        resposta: "Não. Ela escolhe, preenche nome e WhatsApp e confirma.",
      },
      {
        pergunta: "Não recebi o e-mail do pedido novo",
        resposta:
          'O e-mail sai na hora em que a cliente confirma e vai pro e-mail da conta. Confira se a chave "Pedido novo da Vitrine online" está ligada em Configurações, em Notificações, e olhe a caixa de spam. Com ou sem e-mail, o pedido fica guardado em Pedidos.',
      },
    ],
  },
  {
    // Loja da marca (22/11/2026): o site próprio que o Pólia Lab monta (lojas_marca).
    // Interno porque só a conta com essa loja vê a tela; o "Como usar" acha pela rota.
    slug: "loja-da-marca",
    nome: "Loja da marca",
    grupo: "Clientes e rotina",
    rota: "/loja-da-marca",
    abrir: "Abrir a Loja da marca",
    resumo:
      "A página inicial do site próprio da marca, em abas: se a loja está aberta ou em Em breve, com link de teste, o nome e o logo, os banners do topo, o título de cada carrossel, a capa de cada coleção e os cupons de desconto, com regra de produto, de Pix ou cartão e de frete grátis.",
    interno: true,
    passos: [
      {
        titulo: "Deixar a loja em Em breve",
        itens: [
          'A tela tem seis abas: "Status da loja", "Nome e logo", "Banners", "Carrosséis", "Coleções" e "Cupons". A aba com mudança ainda não salva ganha um ponto ao lado do nome.',
          'Na aba "Status da loja", em "Loja aberta ou Em breve", marque "Em breve" e escreva a frase em "Frase da página Em breve", até 200 caracteres. Vazia, a página escreve "Em breve.".',
          'Clique em "Salvar". Em até 1 minuto o site mostra só o logo, a frase e o Instagram da loja. Nenhum produto aparece e ninguém compra.',
          'Pra testar a loja fechada, use "Seu link de teste": "Copiar link" ou "Abrir". No navegador onde o link for aberto, a loja abre inteira por 30 dias, com uma faixa avisando que é prévia, e a compra funciona de verdade. "Sair da prévia", na faixa, volta pra página Em breve.',
          'Pra abrir a loja pra todo mundo, marque "Aberta" e clique em "Salvar".',
        ],
      },
      {
        titulo: "Escolher os produtos da loja",
        itens: [
          'Em Produtos, ligue a chave "Loja da marca" na linha do produto, ou marque "Mostrar na Loja da marca" na parte "Na loja" do cadastro. Produto inativo ou sem foto não aparece.',
          'Pra ligar vários de uma vez, marque os produtos e clique em "Pôr na Loja da marca", na barra que aparece embaixo da lista. Em até 1 minuto a loja mostra.',
          'A chave "Vitrine" é da Vitrine online e não mexe na Loja da marca.',
        ],
      },
      {
        titulo: "Pôr o nome e o logo da loja",
        itens: [
          'Na aba "Nome e logo", escreva o nome em "Nome da loja" e clique em "Subir logo" (ou "Trocar logo"). Cabe JPG, PNG ou WEBP até 5 MB.',
          'Clique em "Salvar nome e logo". O nome e o logo aparecem no topo e no rodapé do site da loja. "Tirar" deixa a loja sem logo: no lugar, ela escreve o nome.',
        ],
      },
      {
        titulo: "Trocar os títulos",
        itens: [
          'Na aba "Carrosséis", cada bloco da página inicial tem o título e uma linha pequena em cima, opcional. Vazio, a loja usa o título padrão, que aparece em cinza no campo.',
          'Clique em "Salvar carrosséis". Em até 1 minuto a loja mostra o título novo. Se a aba "Banners" também tiver mudança, ela vai junto.',
        ],
      },
      {
        titulo: "Montar os banners",
        itens: [
          'Em "Banners do topo", clique em "Subir o primeiro banner" (ou "Adicionar banner"). Cabem até 5, em JPG, PNG ou WEBP até 5 MB: deitado, 1600 x 600 px, pro computador.',
          'Em "Celular", suba uma versão mais alta (800 x 800 px). Sem ela, o celular usa a do computador.',
          'Em "Link ao clicar", escreva o caminho da loja, como /categoria/natal, ou um endereço que comece com https://. Em "O que o banner diz", escreva o texto da imagem.',
          'Cada banner tem o próprio "Salvar este banner": ele grava só aquele banner, e o que estiver pendente nos outros fica como está. Banner novo aparece com a palavra "novo" e só entra na loja depois de salvar. A lixeira pergunta "Excluir este banner da loja?" e tira na hora. As setas mudam a ordem na hora, entre os banners já salvos. Em até 1 minuto a loja mostra o que mudou.',
        ],
      },
      {
        titulo: "Escolher o ícone e a capa das coleções",
        itens: [
          'Na aba "Coleções", em "Imagens das coleções", clique em "Subir ícone" e em "Subir capa". O ícone vai pra bolinha da home e a capa, pro cartão de Explore por coleção. Vale na hora, sem salvar. Sem ícone, a bolinha usa a imagem do cartão.',
          '"Tirar" volta pra foto do primeiro produto da coleção.',
        ],
      },
      {
        titulo: "Criar um cupom de desconto",
        itens: [
          'Na aba "Cupons", em "Cupons de desconto", preencha "Código", "O que o cupom dá" e o valor. "Vale até" e "Limite de usos" são opcionais. Clique em "Criar cupom": ele vale na hora, sem salvar.',
          'Desconto só em parte da loja: em "Vale para", escolha "Uma categoria", "Uma coleção" ou "Produtos escolhidos". Desconto só num pagamento: em "Forma de pagamento", escolha "Só no Pix" ou "Só no cartão".',
          'Frete grátis: em "O que o cupom dá", escolha "Frete grátis" e marque os estados, ou escreva a cidade, escolha o estado dela e clique em "Pôr a cidade". Sem estado nem cidade, vale para o Brasil todo.',
          "Na loja, a compradora digita o código no carrinho ou em Finalizar compra e vê o total antes de pagar. O pedido chega em Pedidos com o cupom.",
          "A chave liga e desliga o cupom. A lixeira só aparece em cupom que ainda não foi usado.",
        ],
      },
    ],
    bomSaber: [
      'O link de teste é só seu: quem tiver ele vê a loja inteira mesmo com Em breve. Se ele foi parar com outra pessoa, "Gerar um link novo" faz o de antes parar de abrir a loja, inclusive onde já foi aberto.',
      'O nome e o logo da loja são só dela. O "Logo e cor" de Configurações e o nome do negócio continuam valendo pro orçamento e pra Vitrine online, e trocar um não mexe no outro.',
      'O frete e a etiqueta pelo Melhor Envio ficam em "Envio da loja", logo abaixo de "Loja da marca" no menu lateral: ali se conecta a conta do Melhor Envio e se preenchem o CEP de onde os pacotes saem, a caixa padrão e o remetente.',
      "Os cupons são os mesmos da Vitrine online: o código vale nas duas lojas e os usos somam juntos.",
      "Na loja da marca, o cupom de desconto vale só nos produtos, nunca no frete, e deixa ao menos R$ 1,00 de produtos. O uso conta quando o pagamento entra: compra desistida não gasta o cupom.",
      'Cupom "Só no Pix" aparece no carrinho e no checkout como "Desconto no Pix", e o total no Pix vem destacado. Se a compradora pagar no cartão, paga o preço cheio e o cupom não conta uso.',
      "Cupom de frete grátis zera o frete quando o endereço da entrega é num estado ou numa cidade do cupom; a cidade vale com ou sem acento. Em outro endereço, o frete é cobrado e o cupom não conta uso.",
      'No frete grátis, a etiqueta continua sendo paga pela marca: o pedido chega em Pedidos com "Frete grátis pelo cupom" na observação.',
      "Cupom de Pix, de cartão ou de frete grátis não vale na Vitrine online, que não cobra nem calcula frete. Lá, só a regra de produto vale.",
      'O preço "de" riscado aparece sozinho na loja quando o produto tem "Preço promocional" em Produtos. Variação com preço próprio é vendida pelo preço dela, sem promoção.',
      "Categoria é o tipo do produto (Canecas, Papelaria) e aparece no menu do topo. Coleção é o tema da estampa (Natal, Clube das Exaustas) e aparece nas bolinhas e em Explore por coleção.",
      'A categoria e as coleções de cada produto se escolhem em Produtos, na parte "Na loja" do produto. A categoria é uma só. Em "Coleções", dá pra marcar mais de uma, e o produto aparece em cada uma delas.',
      'Ainda em "Na loja", "Detalhes do produto" monta a tabela que aparece na página do produto, na aba ao lado da descrição: uma linha por medida ou informação, como Capacidade e 325 ml. Cabem até 20 linhas; sem nenhuma, a aba não aparece.',
      'O primeiro carrossel, "Chegou agora", mostra os 12 produtos cadastrados por último. O carrossel com botões de categoria abre em "Todos", com as categorias misturadas.',
    ],
    duvidas: [
      {
        pergunta: "Onde mudo o produto, o preço ou a foto",
        resposta:
          "Em Produtos, inclusive o preço promocional. A Loja da marca cuida do nome e do logo da loja, da página inicial (títulos, banners e capas) e dos cupons.",
      },
    ],
  },
  {
    // Agenda das redes (ONE-155): fica fora da lista até abrir pras clientes
    // (depois das revisões do TikTok e da Meta). Hoje só admin vê a tela.
    slug: "agenda-redes",
    nome: "Agenda das redes",
    grupo: "Clientes e rotina",
    rota: "/agenda-redes",
    abrir: "Abrir a Agenda das redes",
    resumo:
      "O post da marca preparado uma vez, com o horário marcado, pra sair no Instagram e no TikTok da marca, conectados ali mesmo.",
    plano: "Pro",
    interno: true,
    passos: [
      {
        titulo: "Conectar as redes",
        itens: [
          'Na Agenda das redes, clique em "Conectar" no card do Instagram ou do TikTok e entre com a conta da marca. Com uma rede conectada, os cards ficam no fim da tela, em "Contas das redes", com o botão "Desconectar".',
          "O Instagram precisa ser conta profissional (comercial ou de criador de conteúdo).",
        ],
      },
      {
        titulo: "Montar o post",
        itens: [
          'Em "Agenda das redes", clique em "Novo post". Em "1. Arquivos", clique em "Adicionar" e escolha as fotos ou um vídeo. As setas mudam a ordem.',
          'Em "2. Onde sai", marque o Instagram, o TikTok ou os dois. Em "3. Legenda", escreva a legenda com as hashtags. Post de fotos no TikTok tem também um título opcional.',
        ],
      },
      {
        titulo: "Fazer as escolhas do TikTok",
        itens: [
          'Com o TikTok marcado, aparece "4. Regras do TikTok", com a conta onde o post vai sair. Em "Quem pode ver", escolha uma opção: nenhuma vem marcada, e o botão só libera depois da escolha.',
          "Marque se quem segue pode comentar e, em vídeo, fazer dueto e stitch. O que a conta desligou no TikTok aparece em cinza.",
          'Se o post divulga uma marca, produto ou serviço, ligue a opção e marque "Sua marca", "Conteúdo de marca" ou os dois. Conteúdo de marca não pode ficar "Só eu".',
        ],
      },
      {
        titulo: "Escolher o horário",
        itens: [
          'Em "Quando", escolha "Escolher dia e hora" (horário de Brasília, de 5 minutos até 60 dias à frente) ou "Publicar agora", e clique no botão.',
          'Na lista, cada post mostra como está em cada rede: agendado, publicando, publicado (com "ver post") ou não publicou, com o motivo.',
        ],
      },
    ],
    bomSaber: [
      "Foto vira JPEG antes de subir. O Instagram aceita até 10 fotos por post, de 4:5 (em pé) a 1,91:1 (deitada); o TikTok, até 35.",
      "Vídeo em MP4 ou MOV, de 3 segundos até 50 MB. O TikTok ainda limita a duração de acordo com a conta.",
      'Enquanto nenhuma rede começou a publicar, "Cancelar" tira o post da agenda e apaga os arquivos dele.',
      '"Publicar agora" começa a sair em até 1 minuto. Depois que sai, o post pode levar alguns minutos pra aparecer no perfil.',
      'Se a rede não confirmar se o post saiu, a Pólia não manda de novo: o post aparece como "não publicou", pedindo pra conferir no app da rede antes de agendar outra vez.',
    ],
    duvidas: [
      {
        pergunta: "Dá pra mandar story",
        resposta: "Ainda não. A Agenda das redes publica foto, carrossel e vídeo.",
      },
      {
        pergunta: "O que a Pólia faz na minha conta",
        resposta:
          "Só publica os posts agendados e confirmados na Pólia. Ela não lê mensagens, não comenta, não curte e não segue ninguém.",
      },
    ],
  },
  {
    slug: "calendario",
    nome: "Calendário",
    grupo: "Clientes e rotina",
    rota: "/calendario",
    abrir: "Abrir o Calendário",
    resumo:
      "O mês com as entregas, os lembretes da marca com aviso por e-mail, as contas a pagar, os feriados e as datas do comércio.",
    // A conexão com o Google Calendar saiu da Pólia One em 02/11/2026.
    // O clipe narrado (trecho "calendario") saiu em 24/11/2026 com os lembretes
    // (ONE-244): a tela ganhou filtros e o "Novo lembrete", e o vídeo mostra a
    // tela antiga. Volta quando a narração nova sair.
    passos: [
      {
        titulo: "Ver o mês",
        itens: [
          'Use "Mês anterior" e "Próximo mês" pra navegar. "Hoje" volta pro mês atual.',
          "Clique num dia pra ver o que cai nele: as entregas, com a cliente e o que vai no pedido, os lembretes, as contas a pagar, os feriados nacionais e as datas do comércio, como Dia das Mães e Black Friday.",
          'Os filtros "Entregas", "Lembretes", "Contas a pagar" e "Feriados e datas" ligam e desligam cada um na grade.',
        ],
      },
      {
        titulo: "Marcar um lembrete",
        itens: [
          'Clique em "Novo lembrete", ao lado de "Hoje", pra marcar no dia de hoje. Pra outro dia, clique no + do canto do dia, ou no dia e depois em "Novo lembrete".',
          'Escreva em "O que é", como "Mandar o relatório pra contabilidade". O "Dia" já vem com o dia que você clicou, e o "Horário (opcional)" aparece no lembrete e no aviso.',
          'Em "Repete", escolha "Não repete", "Toda semana", "Todo mês" ou "Todo ano". Todo mês num dia 29, 30 ou 31 cai no último dia dos meses que não têm esse dia.',
          'Em "Aviso por e-mail", escolha "No dia, às 8h", "1 dia antes, às 8h", "3 dias antes, às 8h", "1 semana antes, às 8h" ou "Não avisar". Com o app da Pólia One no celular, o aviso chega lá também.',
          'Se quiser, escreva uma "Observação (opcional)", como o que levar. Ela vai junto no e-mail. Depois, clique em "Salvar".',
        ],
      },
      {
        titulo: "Cuidar dos lembretes",
        itens: [
          "No painel do dia, o quadradinho ao lado do lembrete marca como feito. Lembrete feito fica riscado e não avisa mais naquele dia. Num lembrete que repete, só aquele dia fica feito; o próximo avisa normalmente.",
          "Numa data do comércio, o sino ao lado dela abre um lembrete já preenchido, com aviso 1 semana antes, pra dar tempo de preparar a marca.",
          'O lápis abre o lembrete pra mudar o que quiser. Lá dentro, "Apagar lembrete" tira ele do Calendário; num lembrete que repete, apaga todas as repetições.',
        ],
      },
      {
        titulo: "Anotar um pedido",
        itens: [
          'Clique no dia e depois em "Anotar um pedido". O quadro de Pedidos abre, e o pedido aparece aqui no dia da entrega.',
        ],
      },
    ],
    bomSaber: [
      "O Calendário é do Premium e do Pro.",
      'Pedido entregue continua no dia dele, riscado na grade. Conta paga também, com "paga" ao lado do valor.',
      "As contas a pagar aparecem no dia do vencimento. Elas são criadas e pagas no Financeiro.",
      "Os feriados são os nacionais. Feriado do estado e da cidade não aparece, porque muda de lugar pra lugar: dá pra marcar como lembrete. Carnaval e Corpus Christi aparecem como ponto facultativo.",
      'O aviso dos lembretes desliga em Configurações, em Notificações, na chave "Lembretes do Calendário".',
    ],
    duvidas: [
      {
        pergunta: "Meu pedido não aparece",
        resposta:
          'O Calendário mostra o pedido no dia da entrega, e o filtro "Entregas" precisa estar ligado. Pedido cancelado não aparece.',
      },
      {
        pergunta: "O aviso do lembrete não chegou",
        resposta:
          'O e-mail sai às 8h do dia escolhido em "Aviso por e-mail" e vai pro e-mail da conta. Confira se o lembrete tem aviso, se ele não foi marcado como feito e se a chave "Lembretes do Calendário" está ligada em Configurações. Olhe também a caixa de spam.',
      },
      {
        pergunta: "Cadê os compromissos do Google",
        resposta:
          "A conexão com o Google Calendar saiu da Pólia One em novembro de 2026. Os compromissos da marca entram como lembretes no próprio Calendário.",
      },
    ],
  },
  {
    // Slug e rota continuam "caderno": desde 28/10/2026 as notas ficaram só pra
    // conta interna e, pra todas, a tela é o guia de presença do Módulo 5. Interno
    // desde 31/10/2026: o guia nasce do Módulo 5 do Planejamento, que saiu das usuárias.
    slug: "caderno",
    interno: true,
    nome: "Guia de presença",
    grupo: "Primeiros passos",
    rota: "/caderno",
    abrir: "Abrir o guia de presença",
    resumo: "Os canais da marca, a voz e a bio, do jeito que o Módulo 5 do Planejamento respondeu.",
    passos: [
      {
        titulo: "Montar o guia",
        itens: [
          "Responda o Módulo 5 do Planejamento: por onde a cliente chega, como a marca fala e a bio.",
          'No fim do módulo, clique em "Abrir meu guia de presença". O guia mostra as respostas, prontas pra consultar.',
        ],
      },
      {
        titulo: "Mudar uma resposta",
        itens: ['No guia, clique em "Editar no Planejamento →". O guia muda junto.'],
      },
    ],
    bomSaber: [
      "O guia de presença abre em todo plano.",
      "Enquanto o Módulo 5 não tem resposta, o guia aparece em branco, com o atalho pro módulo.",
    ],
    duvidas: [
      {
        pergunta: "Cadê as minhas notas",
        resposta:
          "As notas saíram da Pólia One em outubro de 2026, mas continuam guardadas. Se precisar de alguma, fale com a Pólia pela Ajuda.",
      },
    ],
  },
] as const satisfies readonly Tutorial[];

export type SlugTutorial = (typeof LISTA)[number]["slug"];

export const TUTORIAIS: readonly Tutorial[] = LISTA;

/** Ordem de leitura: a dos grupos, e dentro do grupo a ordem da lista. */
const TODOS_ORDENADOS: readonly Tutorial[] = GRUPOS_TUTORIAL.flatMap((g) =>
  TUTORIAIS.filter((t) => t.grupo === g),
);

/** O que as usuárias veem na lista, na busca e no anterior/próximo. */
const ORDENADOS: readonly Tutorial[] = TODOS_ORDENADOS.filter((t) => !t.interno);

export function tutorialPorSlug(slug: string): Tutorial | undefined {
  return TUTORIAIS.find((t) => t.slug === slug);
}

/**
 * Tutorial da tela aberta, pro link "Como usar esta tela" do cabeçalho
 * (PaginaLogada). Vale a rota mais comprida que bate, contando `outrasRotas`:
 * /produtos/anuncios é Anúncios, não Produtos; /configuracoes/integracoes/tiktok
 * é Anúncios, não Planos; /planejamento/modulo/2 é Planejamento.
 */
export function tutorialDaRota(pathname: string): Tutorial | undefined {
  let achado: Tutorial | undefined;
  let tamanho = 0;
  for (const t of TODOS_ORDENADOS) {
    for (const rota of [t.rota, ...(t.outrasRotas ?? [])]) {
      const bate = pathname === rota || pathname.startsWith(rota + "/");
      if (bate && rota.length > tamanho) {
        achado = t;
        tamanho = rota.length;
      }
    }
  }
  return achado;
}

export function vizinhosDoTutorial(slug: string): {
  anterior: Tutorial | undefined;
  proximo: Tutorial | undefined;
} {
  const i = ORDENADOS.findIndex((t) => t.slug === slug);
  if (i < 0) return { anterior: undefined, proximo: undefined };
  return { anterior: ORDENADOS[i - 1], proximo: ORDENADOS[i + 1] };
}

/**
 * Plano que a tela pede, com o nome visível. Rota de tier "confere" abre até pra
 * conta sem plano (Configurações, Ajuda): "Todos". Rota "vitrine" é do Vitrine, o
 * plano de entrada desde o fim do Grátis (PAY-57, 30/11/2026).
 */
export function planoDoTutorial(t: Tutorial): PlanoVisivel {
  if (t.plano) return t.plano;
  if (ehRotaProjete(t.rota)) return "Pro";
  const tier = tierMinimoDaRota(t.rota);
  if (tier === "confere") return "Todos";
  return tier === "vitrine" ? "Vitrine" : "Premium";
}

/**
 * A tela abre em qualquer plano (o Vitrine é o de entrada e todo plano o inclui):
 * a lista não põe etiqueta e a página diz "todos os planos".
 */
export function abreEmTodoPlano(plano: PlanoVisivel): boolean {
  return plano === "Todos" || plano === "Vitrine";
}

function normalizar(s: string): string {
  return s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
}

/** Busca no nome, no resumo, nos passos e nas dúvidas. Menos de 2 letras: tudo. */
export function buscarTutoriais(termo: string): readonly Tutorial[] {
  const q = normalizar(termo.trim());
  if (q.length < 2) return ORDENADOS;
  return ORDENADOS.filter((t) =>
    normalizar(
      [
        t.nome,
        t.resumo,
        ...t.passos.flatMap((p) => [p.titulo, ...p.itens]),
        ...t.bomSaber,
        ...t.duvidas.flatMap((d) => [d.pergunta, d.resposta]),
      ].join(" "),
    ).includes(q),
  );
}

// Duração de cada trecho, em segundos, medida no corte de gerar_versao_app.py
// (tempos.json do vídeo). Mudou o vídeo, rode o gerador e atualize aqui; o
// teste confere que cada trecho daqui tem o mp3 dele.
const DURACAO_TRECHO: Record<string, number> = {
  primeiros: 12,
  "pedido-entrega": 47,
  painel: 19,
  produtos: 17,
  vendas: 19,
  catalogo: 12,
  calculadora: 12,
  financeiro: 19,
  metas: 11,
  projecao: 13,
  clientes: 15,
  calendario: 14,
  assistente: 18,
};

export const TRECHOS_USADOS = Object.keys(DURACAO_TRECHO);

/** "16 s" ou "1min27"; sem trecho, null. */
export function duracaoDoTrecho(trecho: string | undefined): string | null {
  if (!trecho) return null;
  const s = DURACAO_TRECHO[trecho];
  if (!s) return null;
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)}min${String(s % 60).padStart(2, "0")}`;
}
