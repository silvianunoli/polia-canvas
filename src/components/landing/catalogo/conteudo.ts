import type { PerguntaFrequente } from "@/lib/jsonld";
import { OFERTA_CATALOGO } from "@/lib/ofertaCatalogo";

/**
 * O que muda de uma landing de catálogo pra outra. Hoje só existe a geral
 * (/vitrine-online). As segmentadas que a Sil planejou (crochê, papelaria, impressão
 * 3D...) entram como outro objeto deste tipo e uma rota de poucas linhas; a página,
 * os preços, os limites e a garantia continuam num lugar só (PaginaCatalogo.tsx e
 * src/lib/ofertaCatalogo.ts).
 *
 * Copy do briefing da Sil de 18/12/2026 (a versão compacta, em seis seções, que
 * vende primeiro e organiza depois). Mudança de texto passa por ela.
 */

const PASTA = "/marketing/landing/catalogo";

/** O pedido das telas ilustrativas do "antes e depois". Um exemplo por landing. */
export type PedidoDeExemplo = {
  loja: string;
  produto: { nome: string; preco: number; foto: string };
  cliente: string;
  cor: string;
  prazoDias: number;
};

export type Segmento = {
  nome: string;
  exemplos: string;
  /** Sem foto, o cartão é tipográfico: melhor que uma foto que não é do segmento. */
  foto?: { src: string; alt: string };
  /** Endereço da landing do segmento, quando ela existir. Sem ele, não há link. */
  href?: string;
};

/** Print de uma tela do catálogo demonstrativo, na ordem em que a cliente compra. */
export type TelaDaCompra = { titulo: string; src: string; alt: string };

export type CatalogoDemo = {
  nome: string;
  descricao: string;
  url: string;
  imagem: { src: string; alt: string };
  /** Aviso honesto sobre o que é esse catálogo. */
  aviso: string;
  /** false enquanto a Sil não escolher: trava a publicação (ofertaCatalogo.test.ts). */
  confirmada: boolean;
  /** Os quatro primeiros passos da compra, em prints da loja de verdade. */
  telas: [TelaDaCompra, TelaDaCompra, TelaDaCompra, TelaDaCompra];
  /** O quinto passo: o pedido das telas, como chega no WhatsApp da loja. */
  pedido: {
    titulo: string;
    cliente: string;
    produto: string;
    variacao: string;
    preco: number;
    sinalPercentual: number;
  };
};

export type ConteudoCatalogo = {
  /** Identifica a landing no checkout e no analytics. */
  origem: string;
  caminho: string;
  seo: { titulo: string; descricao: string };
  hero: { apoio: string; titulo: string; subtitulo: string; texto: string };
  perguntasRepetidas: string[];
  pedido: PedidoDeExemplo;
  segmentos: Segmento[];
  demo: CatalogoDemo;
  perguntas: PerguntaFrequente[];
};

const { diasGarantia } = OFERTA_CATALOGO;

export const CONTEUDO_GERAL: ConteudoCatalogo = {
  origem: "vitrine-online",
  caminho: "/vitrine-online",
  seo: {
    titulo: "Catálogo Virtual para Vender pelo WhatsApp | Pólia One",
    descricao:
      "Seu catálogo virtual aberto 24 horas: suas clientes escolhem os produtos e enviam o pedido organizado para o seu WhatsApp. Pólia One a partir de R$ 14,90 por mês, sem comissão por venda.",
  },
  hero: {
    apoio: "Catálogo virtual inteligente",
    titulo: "Seu negócio aberto 24 horas por dia, 7 dias por semana. Mesmo enquanto você dorme.",
    subtitulo:
      "Automatize o recebimento de pedidos, potencialize suas vendas e transforme um único link em uma vitrine profissional com a identidade da sua marca.",
    texto:
      "Com a Pólia One, suas clientes conhecem seus produtos, escolhem suas opções e enviam pedidos diretamente para o seu WhatsApp, a qualquer hora do dia.",
  },
  perguntasRepetidas: [
    "Qual é o valor?",
    "Tem outras cores?",
    "Pode me mandar fotos?",
    "Qual é o prazo de produção?",
    "Como faço para pedir?",
  ],
  pedido: {
    loja: "Ateliê da Ana",
    produto: { nome: "Bolsa artesanal", preco: 89.9, foto: `${PASTA}/produto-bolsa.webp` },
    cliente: "Marina Costa",
    cor: "Bege",
    prazoDias: 7,
  },
  segmentos: [
    {
      nome: "Crochê e artesanato",
      exemplos: "Bolsas, amigurumis e peças feitas à mão",
      foto: {
        src: `${PASTA}/segmento-croche.webp`,
        alt: "Mãos fazendo crochê no sofá, com uma bolsa bege pronta e um cesto de novelos ao lado.",
      },
    },
    {
      nome: "Papelaria personalizada",
      exemplos: "Convites, caixinhas e cadernos",
      foto: {
        src: `${PASTA}/segmento-papelaria.webp`,
        alt: "Mulher montando caixinhas coloridas de papel, com a máquina de recorte na mesa.",
      },
    },
    { nome: "Impressão 3D", exemplos: "Chaveiros, topos de bolo e peças sob medida" },
    { nome: "Sublimação", exemplos: "Camisetas, almofadas e azulejos" },
    {
      nome: "Velas e sabonetes",
      exemplos: "Aromas, kits e lembranças",
      foto: {
        src: `${PASTA}/segmento-velas.webp`,
        alt: "Mãos amarrando a embalagem de um sabonete artesanal, com velas em potes de vidro na bancada.",
      },
    },
    { nome: "Acessórios e semijoias", exemplos: "Brincos, colares e pulseiras" },
    {
      nome: "Confeitaria",
      exemplos: "Doces, bolos e caixas para festa",
      foto: {
        src: `${PASTA}/segmento-confeitaria.webp`,
        alt: "Mãos enrolando brigadeiros na mesa, com as caixas de doces prontas ao lado.",
      },
    },
    { nome: "Costura criativa", exemplos: "Necessaires, estojos e bolsinhas" },
    {
      nome: "Brindes personalizados",
      exemplos: "Lembrancinhas, kits e presentes",
      foto: {
        src: `${PASTA}/segmento-brindes.webp`,
        alt: "Mãos dando o laço numa sacolinha de lembrancinha, com a fileira de sacolinhas prontas ao fundo.",
      },
    },
  ],
  demo: {
    // Escolha da Sil em 17/12/2026 ("Loja de exemplo"): a loja de exemplo da própria
    // Pólia One, numa conta de teste. É um catálogo real e funcional, com produtos e
    // preços de exemplo; o aviso do topo da loja diz isso. Pedido feito lá cai na
    // conta de teste, nunca numa cliente.
    nome: "Doces da Ana",
    descricao: "Loja de exemplo da Pólia One, com doces feitos por encomenda.",
    url: "https://one.usepolia.com.br/loja/doces-da-ana",
    imagem: {
      src: `${PASTA}/demo-doces-da-ana.webp`,
      alt: "Catálogo da Doces da Ana aberto no celular: o aviso de loja de exemplo, o banner Monte a mesa de doces da festa com fotos de brigadeiros, a chamada Doce de festa, feito por encomenda e os botões Ver os produtos e Como encomendar.",
    },
    aviso: "Os produtos e os preços não são reais.",
    confirmada: true,
    // Prints da loja de exemplo no ar, tirados em 18/12/2026. Mudou a loja, refazer.
    telas: [
      {
        titulo: "Acessa o catálogo",
        src: `${PASTA}/passo-1-catalogo.webp`,
        alt: "Início do catálogo da Doces da Ana no celular, com o banner Monte a mesa de doces da festa e a chamada Doce de festa, feito por encomenda.",
      },
      {
        titulo: "Conhece os produtos",
        src: `${PASTA}/passo-2-produtos.webp`,
        alt: "Lista de produtos do catálogo, com as categorias Todos, Brigadeiros e Bolos e cada doce com foto e preço.",
      },
      {
        titulo: "Escolhe as opções",
        src: `${PASTA}/passo-3-opcoes.webp`,
        alt: "Página da Caixa de brigadeiros gourmet: preço de R$ 42, feito sob encomenda, a opção Sortida escolhida entre três e o botão Adicionar ao carrinho.",
      },
      {
        titulo: "Monta o carrinho",
        src: `${PASTA}/passo-4-carrinho.webp`,
        alt: "Carrinho do catálogo com uma Caixa de brigadeiros gourmet sortida, campo de observações, a forma de entrega e o botão Confirmar pedido.",
      },
    ],
    pedido: {
      titulo: "Envia o pedido pelo WhatsApp",
      cliente: "Marina Costa",
      produto: "Caixa de brigadeiros gourmet, 6 un.",
      variacao: "Sortida",
      preco: 42,
      sinalPercentual: 50,
    },
  },
  perguntas: [
    {
      pergunta: "Preciso entender de tecnologia?",
      resposta:
        "Não. Você cria seu catálogo, personaliza sua vitrine, cadastra seus produtos e recebe um link para compartilhar com suas clientes.",
    },
    {
      pergunta: "Minha cliente pode fazer um pedido mesmo quando eu estiver offline?",
      resposta:
        "Sim. Seu catálogo permanece disponível para que suas clientes conheçam os produtos, escolham suas opções e enviem pedidos pelo WhatsApp a qualquer hora.",
    },
    {
      pergunta: "Funciona para produtos personalizados e sob encomenda?",
      resposta:
        "Sim. Você pode apresentar opções de personalização, condições comerciais e prazos de produção.",
    },
    {
      pergunta: "Como recebo os pagamentos das minhas vendas?",
      resposta: "Você combina diretamente com suas clientes a forma de pagamento pelo WhatsApp.",
    },
    {
      pergunta: "Existe comissão sobre minhas vendas?",
      resposta: "Não. A Pólia One cobra apenas o valor da assinatura.",
    },
    {
      pergunta: "Posso conhecer antes de contratar?",
      resposta: "Sim. Você pode explorar o catálogo demonstrativo antes de assinar.",
    },
    {
      pergunta: "Posso cancelar minha assinatura?",
      resposta: `Sim. Você pode cancelar a renovação e solicitar o reembolso integral dentro dos primeiros ${diasGarantia === 7 ? "sete" : diasGarantia} dias da contratação.`,
    },
  ],
};
