import type { PerguntaFrequente } from "@/lib/jsonld";
import { OFERTA_CATALOGO } from "@/lib/ofertaCatalogo";

/**
 * O que muda de uma landing de catálogo pra outra. Hoje só existe a geral
 * (/vitrine-online). As segmentadas que a Sil planejou (crochê, papelaria, impressão
 * 3D...) entram como outro objeto deste tipo e uma rota de poucas linhas; a página,
 * os preços, os limites e a garantia continuam num lugar só (PaginaCatalogo.tsx e
 * src/lib/ofertaCatalogo.ts).
 *
 * Copy do briefing da Sil de 17/12/2026. Mudança de texto passa por ela.
 */

const PASTA = "/marketing/landing/catalogo";

export type ProdutoDeExemplo = { nome: string; preco: number; foto: string; etiqueta?: string };

/** A loja fictícia das telas ilustrativas. Um exemplo por landing. */
export type LojaDeExemplo = {
  nome: string;
  endereco: string;
  chamada: string;
  categorias: string[];
  /** Quatro produtos; o primeiro é o do pedido de exemplo. */
  produtos: [ProdutoDeExemplo, ProdutoDeExemplo, ProdutoDeExemplo, ProdutoDeExemplo];
  pedido: {
    cliente: string;
    cor: string;
    outrasCores: string[];
    prazoDias: number;
  };
};

export type Segmento = {
  nome: string;
  exemplos: string;
  /** Sem foto, o cartão é tipográfico: melhor que uma foto que não é do segmento. */
  foto?: { src: string; alt: string };
  /** Endereço da landing do segmento, quando ela existir. Sem ele, não há link. */
  href?: string;
};

export type CatalogoDemo = {
  nome: string;
  descricao: string;
  url: string;
  imagem: { src: string; alt: string };
  /** Aviso honesto sobre o que é esse catálogo. */
  aviso: string;
  /** false enquanto a Sil não escolher: trava a publicação (ofertaCatalogo.test.ts). */
  confirmada: boolean;
};

export type ConteudoCatalogo = {
  /** Identifica a landing no checkout e no analytics. */
  origem: string;
  caminho: string;
  seo: { titulo: string; descricao: string };
  hero: { apoio: string; titulo: string; texto: string };
  perguntasRepetidas: string[];
  conversaSemPolia: string[];
  loja: LojaDeExemplo;
  segmentos: Segmento[];
  demo: CatalogoDemo;
  perguntas: PerguntaFrequente[];
};

const { maxProdutos, diasGarantia } = OFERTA_CATALOGO;

export const CONTEUDO_GERAL: ConteudoCatalogo = {
  origem: "vitrine-online",
  caminho: "/vitrine-online",
  seo: {
    titulo: "Catálogo Virtual para Vender pelo WhatsApp | Pólia One",
    descricao:
      "Crie seu catálogo virtual personalizado, apresente seus produtos e receba pedidos organizados pelo WhatsApp. Conheça a Pólia One a partir de R$ 14,90 por mês.",
  },
  hero: {
    apoio: "Seu negócio merece mais praticidade",
    titulo: "Você abriu um negócio para vender, não para passar o dia respondendo mensagens.",
    texto:
      "Tenha um catálogo virtual com a cara da sua marca, onde suas clientes podem conhecer seus produtos, montar seus pedidos e enviar tudo organizado para o seu WhatsApp.",
  },
  perguntasRepetidas: [
    "Qual é o valor?",
    "Quais cores você tem?",
    "Tem disponível?",
    "Qual é o prazo de produção?",
    "Pode me mandar fotos dos modelos?",
  ],
  conversaSemPolia: [
    "Oi! Quanto custa essa bolsa?",
    "Tem outras cores?",
    "Me manda as fotos?",
    "Qual o prazo?",
    "Como faço para pedir?",
  ],
  loja: {
    nome: "Ateliê da Ana",
    endereco: "one.usepolia.com.br/loja/atelie-da-ana",
    chamada: "Feito à mão, pensado para presentear.",
    categorias: ["Todos", "Bolsas", "Casa", "Presentes"],
    produtos: [
      { nome: "Bolsa artesanal", preco: 89.9, foto: `${PASTA}/produto-bolsa.webp` },
      {
        nome: "Sabonete artesanal",
        preco: 18,
        foto: `${PASTA}/produto-sabonete.webp`,
        etiqueta: "Pronta entrega",
      },
      { nome: "Vela aromática", preco: 39.9, foto: `${PASTA}/produto-vela.webp` },
      { nome: "Kit lembrancinha", preco: 12.5, foto: `${PASTA}/produto-lembrancinha.webp` },
    ],
    pedido: {
      cliente: "Marina Costa",
      cor: "Bege",
      outrasCores: ["Rosa", "Azul", "Cinza"],
      prazoDias: 7,
    },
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
  },
  perguntas: [
    {
      pergunta: "Preciso ter um site para usar a Pólia One?",
      resposta:
        "Não. Ao criar seu catálogo virtual, você terá um link exclusivo para compartilhar com suas clientes, sem precisar contratar hospedagem ou desenvolver um site.",
    },
    {
      pergunta: "Preciso entender de tecnologia?",
      resposta:
        "Não. A Pólia One foi pensada para que pequenas empreendedoras possam criar e gerenciar seus próprios catálogos de maneira simples.",
    },
    {
      pergunta: "Posso usar o catálogo na bio do Instagram?",
      resposta:
        "Sim. Você pode compartilhar o link na bio do Instagram, pelo WhatsApp e nas suas outras redes sociais.",
    },
    {
      pergunta: "Quantos produtos posso cadastrar?",
      resposta: `Você pode cadastrar até ${maxProdutos} produtos, com até quatro imagens por produto, e organizá-los por categorias.`,
    },
    {
      pergunta: "Trabalho com produtos personalizados. Posso utilizar?",
      resposta:
        "Sim. A Pólia One permite apresentar opções de personalização e informar prazos de produção e condições comerciais.",
    },
    {
      pergunta: "Como recebo os pedidos das minhas clientes?",
      resposta:
        "Suas clientes escolhem os produtos, montam o carrinho e enviam o pedido organizado para o seu WhatsApp, onde você continua o atendimento.",
    },
    {
      pergunta: "Como recebo o pagamento das minhas vendas?",
      resposta:
        "Você combina diretamente com suas clientes a forma de pagamento dos pedidos. A Pólia One não realiza o processamento financeiro das vendas do seu catálogo.",
    },
    {
      pergunta: "A Pólia One cobra comissão sobre minhas vendas?",
      resposta:
        "Não. Você paga o valor da assinatura da plataforma. Não cobramos comissão sobre os pedidos recebidos.",
    },
    {
      pergunta: "Existe diferença entre o plano mensal e o anual?",
      resposta:
        "Não há diferença nas funcionalidades. O plano anual oferece um desconto em relação ao pagamento mensal.",
    },
    {
      pergunta: "Posso cancelar minha assinatura?",
      resposta: `Sim. Você pode cancelar a renovação da sua assinatura. Caso solicite a desistência dentro dos primeiros ${diasGarantia} dias da contratação, poderá receber o reembolso integral.`,
    },
    {
      pergunta: "Existe um plano gratuito?",
      resposta: `Não. Mas você pode conhecer nosso catálogo demonstrativo antes de assinar e contar com a garantia de ${diasGarantia} dias após a contratação.`,
    },
  ],
};
