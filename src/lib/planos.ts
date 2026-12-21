// Fonte única do mapa de planos. Nome visível Vitrine/Premium/Pro; chave interna
// vitrine/controle/projete, que fica porque está no banco, nas migrations e nos
// segredos do Stripe.
//
// FIM DO GRÁTIS (PAY-57, decisão da Sil em 30/11/2026): não existe mais plano
// gratuito. A chave "confere" (o antigo Grátis) e "cancelada" passam a ser
// "sem plano": a conta fica travada até assinar, com os dados guardados. Abre
// só Configurações, Ajuda, Chamados e a tela de assinar. O plano de entrada é o
// Vitrine (R$ 14,90 desde PAY-64; nasceu a R$ 19,90), que abre Vitrine online, Produtos, Pedidos e Calculadora.
// Todo plano tem 7 dias de garantia: cancelou nesse prazo, o valor volta.

export type Plano = "beta" | "confere" | "vitrine" | "controle" | "projete" | "cancelada";
/**
 * Nível de acesso. "confere" = sem plano (conta travada); como tier de ROTA quer
 * dizer "abre até pra conta sem plano". "vitrine" = plano Vitrine. "controle" =
 * Premium e Pro (o exclusivo do Pro é o portão de `ROTAS_PROJETE`).
 */
export type Tier = "confere" | "vitrine" | "controle";
export type TierPago = "vitrine" | "controle" | "projete";

const ORDEM_TIER: Record<Tier, number> = { confere: 0, vitrine: 1, controle: 2 };

/** Dias de garantia de todo plano pago (PAY-57): cancelou nesse prazo, o valor volta inteiro. */
export const DIAS_GARANTIA = 7;

// beta = acesso total, tratado à parte (nunca passa pelo tier system).
// controle/projete = tier "controle". vitrine = tier "vitrine".
// confere/cancelada/valor desconhecido = tier "confere" (sem plano, travada).
export function ehBeta(plano: string | null | undefined): boolean {
  return plano === "beta";
}

export function tierDoPlano(plano: string | null | undefined): Tier {
  if (plano === "controle" || plano === "projete") return "controle";
  if (plano === "vitrine") return "vitrine";
  return "confere";
}

/** Tem um plano que dá acesso (pago ou beta). Falso = conta travada. */
export function temPlanoAtivo(plano: string | null | undefined): boolean {
  return ehBeta(plano) || tierDoPlano(plano) !== "confere";
}

/**
 * Direito às features exclusivas do Pro. Existe porque o tier system só tem
 * dois níveis (confere/controle) e o Pro mora dentro do "controle" — a
 * pergunta "tem Pro?" não é respondível por `tierDoPlano`.
 *
 * Inclui `beta`, que é acesso total: a checagem `plano === "projete"` estava
 * copiada em seis arquivos e reprovava conta beta em todos eles.
 */
export function temProjete(plano: string | null | undefined): boolean {
  return ehBeta(plano) || plano === "projete";
}

/**
 * Vitrine online (/catalogo e /loja): Premium e Pro desde 22/11/2026 (Sil:
 * "precisa valer para a conta premium tbm"). Antes era só do Pro. A ligação
 * do site feito pela Pólia Lab (catálogo online por domínio) segue no Pro.
 * Desde 30/11/2026 (PAY-57) também é o coração do plano Vitrine.
 */
export function temVitrine(plano: string | null | undefined): boolean {
  return temProjete(plano) || plano === "controle" || plano === "vitrine";
}

// ── Virada de preços (PAY-43/44/45, decisão da Sil em 30/10/2026) ───────────
// O Premium vai a R$ 39,90 e ganha Projeção, Calculadora de encomenda e
// Resumo pro contador (e o Raio-x, desligado em 12/12/2026); o Pro vai a R$ 79,90. Era pra 01/12 e a Sil antecipou pra
// 06/11/2026. Quem já assinou segue no Price em que nasceu no Stripe e, se for
// Premium, ganha os quatro recursos sem pagar mais. Quem recebeu a promessa do
// preço por e-mail ainda paga o antigo até 30/11 (src/lib/fundadora.ts). Trocar
// a data aqui muda preço, lista de recursos, travas e checkout juntos.
export const VIRADA_PRECOS = "2026-11-06T00:00:00-03:00";
const VIRADA_MS = Date.parse(VIRADA_PRECOS);

export function depoisDaVirada(agora: number = Date.now()): boolean {
  return agora >= VIRADA_MS;
}

/**
 * Projeção, Calculadora de encomenda e Resumo pro contador: Pro (e
 * beta) antes da virada, Premium também a partir dela.
 */
export function temNumerosDoMes(
  plano: string | null | undefined,
  agora: number = Date.now(),
): boolean {
  if (temProjete(plano)) return true;
  return depoisDaVirada(agora) && plano === "controle";
}

/** Plano que vende esses quatro recursos, pro portão e pro link de upgrade. */
export function tierDosNumeros(agora: number = Date.now()): TierPago {
  return depoisDaVirada(agora) ? "controle" : "projete";
}

// Rotas que abrem só no Pro. Elas passam pelo guard de tier (são "controle")
// e são barradas por um portão dentro da própria página. Sem esta lista, a barra
// lateral não tem como saber que são pagas e mostra três itens SEM cadeado que a
// usuária do Premium não consegue usar. A Projeção desce pro Premium na
// virada de preços. O Plano de conteúdo saiu da Pólia One em 02/11/2026.
const ROTAS_PROJETE = ["/agenda-redes"];
const ROTAS_PROJETE_ATE_A_VIRADA = ["/projecao"];

export function ehRotaProjete(pathname: string, agora: number = Date.now()): boolean {
  const rotas = depoisDaVirada(agora)
    ? ROTAS_PROJETE
    : [...ROTAS_PROJETE, ...ROTAS_PROJETE_ATE_A_VIRADA];
  return rotas.some((p) => bateRota(p, pathname));
}

/**
 * Qual plano pago a rota exige — pra nomear o certo na tela de upgrade. Rota
 * que abre até sem plano (Configurações, Ajuda) devolve o Vitrine, o de entrada.
 */
export function tierPagoDaRota(pathname: string, agora: number = Date.now()): TierPago {
  if (ehRotaProjete(pathname, agora)) return "projete";
  return tierMinimoDaRota(pathname) === "controle" ? "controle" : "vitrine";
}

/**
 * Link da tela de upgrade já com o plano que a rota exige (Pro pra Agenda das
 * redes, Vitrine pra Produtos e Pedidos, Premium pro resto). Com "controle"
 * fixo, a usuária via "Recurso do plano Premium" numa tela do Pro.
 */
export function hrefUpgrade(rota: string): string {
  return `/upgrade?rota=${encodeURIComponent(rota)}&tier=${tierPagoDaRota(rota)}`;
}

/**
 * Direito de USO da tela, não só de entrar nela: soma a trava de rota (tier) com
 * o portão Pro de dentro da página. É o que a navegação deve consultar pra
 * decidir se mostra cadeado — `rotaLiberada` sozinha diz que a rota está livre
 * pro Premium, o que é verdade pro roteador e mentira pra usuária.
 */
export function recursoLiberado(pathname: string, plano: string | null | undefined): boolean {
  if (!rotaLiberada(pathname, plano)) return false;
  if (ehRotaProjete(pathname)) return temProjete(plano);
  return true;
}

// Tier mínimo por prefixo de rota. Não listado = "controle" por padrão (nega
// por padrão). Onboarding e Assinar ficam de fora — são isentos por completo,
// tratados em _authenticated.tsx, não aqui.
// Desde 30/11/2026 (PAY-57): "confere" aqui = abre até pra conta sem plano.
const ROTAS_TIER: { prefixo: string; tier: Tier }[] = [
  // Painel é a tela inicial do Vitrine; conta sem plano vai pra /assinar.
  { prefixo: "/painel", tier: "vitrine" },
  // Abas do app Android (AND-07): Hoje é o Painel enxuto e Mais só lista as
  // telas, cada uma com o próprio cadeado.
  { prefixo: "/hoje", tier: "vitrine" },
  { prefixo: "/mais", tier: "confere" },
  { prefixo: "/configuracoes", tier: "confere" },
  { prefixo: "/chamados", tier: "confere" },
  { prefixo: "/como-usar", tier: "confere" }, // tutorial narrado: a conta travada também lê
  // Loja da marca (22/11/2026): serviço do Pólia Lab, vale pra quem tem a loja, em qualquer plano.
  { prefixo: "/loja-da-marca", tier: "confere" },
  // O plano Vitrine (PAY-57): Produtos (até 300 ativos, ONE-277), Pedidos sem limite,
  // Calculadora e a Vitrine online.
  { prefixo: "/produtos", tier: "vitrine" },
  { prefixo: "/calculadora", tier: "vitrine" },
  { prefixo: "/pedidos", tier: "vitrine" },
  { prefixo: "/catalogo", tier: "vitrine" },
  // Planejamento, Marca, Mercado, Planner e Caderno: só a conta interna
  // (lib/ferramentasInternas), que é beta.
  { prefixo: "/planejamento", tier: "controle" },
  { prefixo: "/planner", tier: "controle" },
  { prefixo: "/caderno", tier: "controle" },
  // Assistente e Metas saíram do plano de entrada com o fim do Grátis (PAY-57).
  { prefixo: "/aimer", tier: "controle" },
  { prefixo: "/metas", tier: "controle" },
  // Raio-x desligado em 12/12/2026 (decisão da Sil): a rota só leva ao Painel, e
  // abre pra qualquer conta pra link antigo de e-mail não cair no /upgrade.
  { prefixo: "/raiox", tier: "confere" },
  { prefixo: "/projecao", tier: "controle" },
  { prefixo: "/agenda-redes", tier: "controle" },
  { prefixo: "/clientes", tier: "controle" },
  // Vendas e Mais vendidos (VND-03): Premium até a Sil fechar o VND-01.
  { prefixo: "/vendas", tier: "controle" },
  { prefixo: "/financeiro", tier: "controle" },
  { prefixo: "/calendario", tier: "controle" },
  { prefixo: "/mercado", tier: "controle" },
];

function bateRota(prefixo: string, pathname: string): boolean {
  return pathname === prefixo || pathname.startsWith(prefixo + "/");
}

export function tierMinimoDaRota(pathname: string): Tier {
  const encontrada = ROTAS_TIER.find((r) => bateRota(r.prefixo, pathname));
  return encontrada?.tier ?? "controle";
}

export function rotaLiberada(pathname: string, plano: string | null | undefined): boolean {
  if (ehBeta(plano)) return true;
  return ORDEM_TIER[tierDoPlano(plano)] >= ORDEM_TIER[tierMinimoDaRota(pathname)];
}

export const COTAS_CONFERE = {
  produtos: 5,
  planner: 1,
  caderno: 1,
  // Cartões de quadro do Planner (tarefas com quadro_id), somando todos os
  // quadros. Decisão da Sil em 07/10/2026; o banco trava igual
  // (assert_cota_cartoes, migration 20261008210000).
  cartoes: 100,
} as const;

/**
 * Teto de produtos ativos do plano Vitrine (ONE-277, 21/12/2026). É o número que a
 * landing /vitrine-online anuncia (ofertaCatalogo.ts lê daqui). Premium e Pro
 * seguem sem teto. O banco trava igual: assert_limite_produtos_vitrine, migration
 * 20261221190000. Produto inativo não conta, como na cota antiga.
 */
export const COTA_VITRINE_PRODUTOS = 300;

/** Mensagem do limite de cartões, igual na tela e no erro do banco. */
export const MSG_LIMITE_CARTOES =
  "Essa conta guarda até 100 cartões no Planner. Pra criar mais, assine o Premium.";

// O teto de 3 metas ativas NÃO entra aqui de propósito. Ele não é cota de
// plano: é regra de foco, vale igual pro plano Grátis, pro Premium e pro Pro
// ("Até 3 metas ativas por vez, pra o foco não se dividir." está na própria
// tela). Fonte única: LIMITE_METAS_ATIVAS em src/lib/metaDoMes.ts.
// Também não ganhou trigger no banco como produtos/quadros/notas
// (20260727130000): a trigger materializar_planejamento cria "Meta do mês" e
// "Meta pessoal" a partir do Planejamento, que é módulo do plano Grátis — uma cota
// no banco faria o salvar do Planejamento explodir pra quem já tem 3 metas.

// A cota de geração por IA NÃO mora aqui. Fonte única: CONFIG_POR_PLANO em
// src/lib/planejamentoIa.functions.ts (Grátis 1/mês, Premium 30, Pro 60),
// contada na tabela `ia_geracoes` no servidor. A constante de documentação que
// existia neste ponto dizia que a feature não estava implementada, o que deixou
// de ser verdade em 14/08/2026, e duplicava o teto do plano gratuito em dois
// lugares que podiam divergir em silêncio.

// ── Lista de benefícios ──────────────────────────────────────────────────────
// Fonte única da lista de cada plano (23/10/2026, pedido da Sil): /planos,
// /assinar e as landings (home, /landing-a, /landing-b, /premium-a, /premium-b)
// leem daqui. Antes cada landing tinha a própria cópia e todas pararam no que
// existia em setembro, sem Vendas, Estoque, Orçamento nem Contas a pagar.
//
// Selo "Novo": recurso que entrou há pouco, até a data de `novoAte` (inclusive).
// Vence sozinho pra não ficar "Novo" pra sempre.
// Selo "Em breve": planejado e com card no Kanban, ainda não está no ar. O plano
// de cada um segue a proposta de 23/10; o VND-01 (plano de cada parte do módulo
// Vendas) ainda está aberto com a Sil.

export type SeloBeneficio = "novo" | "em-breve";

export type Beneficio = {
  /** Estável, pra landing escolher a ordem e o item em destaque sem depender do texto. */
  id: string;
  texto: string;
  emBreve?: boolean;
  /** AAAA-MM-DD. Mostra "Novo" até esse dia. */
  novoAte?: string;
  /** Só pra quem ainda não tem conta (o teste do Pro): a /assinar, logada, não mostra. */
  soParaVisitante?: boolean;
};

// Vendas, Estoque, Orçamento, Taxas, Kit e combo, Clientes, Contas a pagar e
// Insumos entraram no ar em 23/10/2026. Trinta dias de "Novo".
const NOVO_OUT_2026 = "2026-11-22";

/** Data de hoje em Brasília, AAAA-MM-DD (o "Novo" vence à meia-noite daqui, não às 21h). */
function hojeEmBrasilia(agora: Date): string {
  return new Date(agora.getTime() - 3 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export function seloDoBeneficio(b: Beneficio, agora: Date = new Date()): SeloBeneficio | null {
  if (b.emBreve) return "em-breve";
  if (b.novoAte && hojeEmBrasilia(agora) <= b.novoAte) return "novo";
  return null;
}

/**
 * A mesma lista com alguns itens na frente, pra cada landing abrir pelo que ela
 * promete (a /landing-a vende a Calculadora, a /premium o Financeiro). Os "Em
 * breve" ficam sempre por último, depois do que já está no ar.
 */
export function beneficiosNaOrdem(lista: Beneficio[], primeiros: string[] = []): Beneficio[] {
  const frente = primeiros
    .map((id) => lista.find((b) => b.id === id))
    .filter((b): b is Beneficio => !!b);
  const resto = lista.filter((b) => !primeiros.includes(b.id));
  return [...frente, ...resto.filter((b) => !b.emBreve), ...resto.filter((b) => b.emBreve)];
}

// O que o plano Grátis inclui.
// Recursos no ar que faltavam na lista entraram em 27/10/2026 (COPY-36): teste do
// Pro, Calculadora detalhada, importar planilha, tutorial e chamados.
// O Planejamento, os documentos de Marca e Mercado e a cota de IA dele saíram das
// três listas em 31/10/2026 (decisão da Sil): o Planejamento saiu da Pólia One e
// vira ferramenta do Pólia Lab. A cota continua em CONFIG_POR_PLANO pra conta
// interna, só não é mais vendida.
export const BENEFICIOS_GRATIS: Beneficio[] = [
  {
    // GRW-66 e ONE-136 (src/lib/testePro.ts): conta nova nasce no Pro por 7 dias.
    id: "teste-pro",
    texto: "Conta nova começa com 7 dias de Pro. Completou os primeiros passos, ganha mais 7.",
    soParaVisitante: true,
  },
  {
    // ONE-107 e ONE-109. A Encomenda é a única parte que trava (Pro).
    id: "calculadora",
    texto:
      "Calculadora de preço pra produto e serviço: material pelo pacote, mão de obra pelo tempo, custo fixo rateado e o seu salário na conta, com simulação de desconto",
  },
  { id: "catalogo", texto: "Catálogo de até 5 produtos" },
  {
    // ONE-121. Só .csv: o card fala em XLSX, o código não aceita.
    id: "importar-produtos",
    texto: "Produtos entram de uma planilha (CSV), com revisão antes de gravar",
  },
  { id: "metas", texto: "Até 3 metas ativas por vez" },
  // Planner e Caderno saíram das usuárias em 28/10/2026; Pedidos entrou no lugar.
  { id: "pedidos", texto: "Quadro de Pedidos com até 15 pedidos abertos" },
  { id: "assistente", texto: "Poly, a assistente de IA, pra tirar dúvida, com teto diário" },
  {
    // /como-usar e /chamados abrem em todo plano (ROTAS_TIER).
    id: "tutorial-suporte",
    texto: "Tutorial narrado de cada parte e suporte por chamado, direto na ferramenta",
  },
];

// O plano Vitrine (PAY-57, 30/11/2026): a porta de entrada depois do fim do Grátis.
const INFO_VITRINE: InfoTierPago = {
  titulo: "Vitrine",
  // PAY-64 (17/12/2026, decisão da Sil): R$ 14,90 / R$ 119,90. Nasceu a 19,90 / 199.
  precoMensal: 14.9,
  precoAnual: 119.9,
  base: "Pra vender com tudo anotado:",
  beneficios: [
    {
      id: "vitrine",
      texto:
        "Vitrine online da marca: a cliente escolhe a peça, a variação e confirma, e o pedido entra no quadro",
      novoAte: "2026-12-31",
    },
    {
      id: "catalogo",
      texto: `Até ${COTA_VITRINE_PRODUTOS} produtos, com foto, variação, custo e preço`,
    },
    { id: "pedidos", texto: "Quadro de Pedidos sem limite, do combinado à entrega" },
    {
      id: "calculadora",
      texto:
        "Calculadora de preço pra produto e serviço: material pelo pacote, mão de obra pelo tempo, custo fixo rateado e o seu salário na conta, com simulação de desconto",
    },
    {
      id: "importar-produtos",
      texto: "Produtos entram de uma planilha (CSV), com revisão antes de gravar",
    },
    {
      id: "tutorial-suporte",
      texto: "Tutorial narrado de cada parte e suporte por chamado, direto na ferramenta",
    },
  ],
};

export type InfoTierPago = {
  titulo: string;
  precoMensal: number;
  precoAnual: number;
  /** Linha de abertura da lista, sem selo nem ícone. */
  base: string;
  beneficios: Beneficio[];
  destaque?: boolean;
};

// Preço e o que cada plano pago abre — mesmo conteúdo usado no checkout
// (src/routes/_authenticated/assinar.tsx) e na tela de upgrade
// (src/routes/_authenticated/upgrade.tsx), pra não duplicar em dois lugares.
// Vale até a virada; depois, TIERS_PAGOS_DEZ_2026 (o nome ficou da data antiga).
// Lido sempre por `tiersPagos()`, nunca direto, pra a troca acontecer na hora.
const TIERS_PAGOS_ATE_NOV_2026: Record<TierPago, InfoTierPago> = {
  vitrine: INFO_VITRINE,
  controle: {
    titulo: "Premium",
    precoMensal: 29.9,
    precoAnual: 299,
    base: "Tudo do Grátis, mais:",
    beneficios: [
      {
        id: "catalogo",
        texto: "Catálogo sem limite: cada produto com o custo, o preço e quanto a marca lucra",
      },
      {
        id: "vendas",
        texto: "Vendas: cada venda registrada baixa o estoque e entra sozinha no Financeiro",
        novoAte: NOVO_OUT_2026,
      },
      {
        id: "estoque",
        texto: "Estoque por variação, e kit ou combo que baixa cada item",
        novoAte: NOVO_OUT_2026,
      },
      {
        id: "mais-vendidos",
        texto: "Mais vendidos, Curva ABC e os produtos parados na prateleira",
        novoAte: NOVO_OUT_2026,
      },
      {
        id: "taxas",
        texto:
          "Taxa de cada forma de receber, e quanto o preço deixa no Pix, no cartão e no marketplace",
        novoAte: NOVO_OUT_2026,
      },
      {
        id: "orcamento",
        texto: "Orçamento com a cara da marca, que a cliente aprova pelo link e vira venda",
        novoAte: NOVO_OUT_2026,
      },
      {
        id: "financeiro",
        texto:
          "Financeiro com o que entrou, o que saiu e quanto a marca lucrou no mês, com cada pedido entregue já somado",
      },
      {
        // ONE-124, no ar desde 11/10 (6fa92f8).
        id: "importar-extrato",
        texto:
          "Extrato do banco (OFX ou CSV) e nota fiscal (XML) entram no Financeiro sem digitar, com revisão linha a linha antes",
      },
      {
        id: "contas-pagar",
        texto: "Contas a pagar com vencimento, e as que repetem todo mês",
        novoAte: NOVO_OUT_2026,
      },
      {
        // ONE-123 (status da negociação ao pós-venda) e o Exportar CSV de /clientes.
        id: "clientes",
        texto:
          "Clientes com o status de cada pedido, da negociação ao pós-venda, e a lista em CSV quando precisar",
      },
      {
        id: "quem-compra",
        texto: "Quem voltou a comprar, quem sumiu, e um link pra captar contatos novos",
        novoAte: NOVO_OUT_2026,
      },
      {
        id: "pedidos",
        // A agenda do Google saiu do Calendário em 02/11/2026 (decisão da Sil).
        texto: "Pedidos sem limite e o Calendário com o dia de cada entrega",
      },
      {
        // ONE-133, no ar desde 23/10 (7430af6)
        id: "insumos",
        texto: "Materiais e receitas: o material sai do estoque quando a peça fica pronta",
        novoAte: NOVO_OUT_2026,
      },
      {
        // ONE-134, no ar desde 23/10 (0003d40), na aba Estoque e na de Insumos,
        // sem trava de Pro. Até 24/10 esta lista dizia "Em breve" no Pro (COPY-33).
        id: "reposicao",
        texto: "Sugestão de reposição: o que repor e quanto, pelo giro de cada produto e insumo",
        novoAte: NOVO_OUT_2026,
      },
    ],
    destaque: true,
  },
  projete: {
    titulo: "Pro",
    precoMensal: 47.9,
    precoAnual: 479,
    base: "Tudo do Premium, mais:",
    beneficios: [
      {
        id: "projecao",
        texto: "Projeção: quantas vendas faltam pra empatar, pra se pagar e pra bater a meta",
      },
      { id: "encomenda", texto: "Calculadora de encomenda sob medida" },
      // O Plano de conteúdo saiu da Pólia One em 02/11/2026 (decisão da Sil).
      { id: "resumo-contador", texto: "Resumo do mês pro contador, em PDF e CSV" },
      { id: "assistente", texto: "A Poly lê os números da conta antes de responder" },
      {
        // ONE-148/ONE-149, 29/10/2026: só no Pro. Desce pro Premium em 22/11/2026
        // (Sil): entra em IDS_QUE_DESCEM e sai da lista do Pro depois da virada.
        id: "vitrine",
        texto:
          "Vitrine online ligada aos Pedidos: o pedido que a cliente confirma na vitrine entra no quadro, com a variação de cada peça",
        novoAte: "2026-11-28",
      },
      {
        // VND-05 (TikTok Shop), VND-30 (Mercado Livre) e VND-17 (Shopee). COPY-34, 27/10/2026.
        id: "marketplaces",
        texto:
          "TikTok Shop, Mercado Livre e Shopee ligados à Pólia One: o pedido vira venda, o estoque baixa e a taxa entra na conta",
        emBreve: true,
      },
      {
        // VND-08
        id: "whatsapp",
        texto: "Mensagem de pós-venda pelo WhatsApp, no dia certo depois da entrega",
        emBreve: true,
      },
      {
        // ONE-135
        id: "conferencia",
        texto: "Conferência do que o marketplace pagou em cada pedido",
        emBreve: true,
      },
    ],
  },
};

// Os três recursos que descem do Pro pro Premium na virada, na ordem em que
// entram na lista do Premium (logo depois do Financeiro). "Novo" em dezembro.
const IDS_QUE_DESCEM = ["projecao", "resumo-contador", "encomenda"];
// A Vitrine online saiu do Pro em 22/11 e, desde 30/11 (PAY-57), mora no plano
// Vitrine, que o Premium inclui inteiro ("Tudo do Vitrine").
const IDS_QUE_SAEM_DO_PRO = [...IDS_QUE_DESCEM, "vitrine"];
// O que o Premium repetia do Vitrine (pedidos sem limite) sai da lista dele. O
// catálogo fica, com texto próprio: no Vitrine são até 300 produtos (ONE-277) e
// o Premium tira o teto.
const IDS_DO_PREMIUM_QUE_O_VITRINE_JA_TEM = ["pedidos"];
const CATALOGO_DO_PREMIUM = { id: "catalogo", texto: "Produtos sem limite de quantidade" };
const NOVO_DEZ_2026 = "2026-12-31";

function montarTiersDez2026(): Record<TierPago, InfoTierPago> {
  const { controle, projete } = TIERS_PAGOS_ATE_NOV_2026;
  const descem = IDS_QUE_DESCEM.map((id) => {
    const b = projete.beneficios.find((x) => x.id === id);
    if (!b) throw new Error(`Benefício "${id}" não está na lista do Pro.`);
    return { ...b, novoAte: NOVO_DEZ_2026 };
  });
  const premiumSemRepetir = controle.beneficios
    .filter((b) => !IDS_DO_PREMIUM_QUE_O_VITRINE_JA_TEM.includes(b.id))
    .map((b) => (b.id === "catalogo" ? CATALOGO_DO_PREMIUM : b));
  const posFinanceiro = premiumSemRepetir.findIndex((b) => b.id === "financeiro") + 1;
  return {
    vitrine: INFO_VITRINE,
    controle: {
      ...controle,
      precoMensal: 39.9,
      precoAnual: 399,
      base: "Tudo do Vitrine, mais:",
      beneficios: [
        ...premiumSemRepetir.slice(0, posFinanceiro),
        ...descem,
        ...premiumSemRepetir.slice(posFinanceiro),
        // A agenda do Google saiu do Calendário em 02/11/2026 (decisão da Sil).
        { id: "calendario", texto: "Calendário com o dia de cada entrega" },
        // Metas e Assistente eram do Grátis; com o fim dele (PAY-57) começam no Premium.
        { id: "metas", texto: "Até 3 metas ativas por vez" },
        { id: "assistente", texto: "Poly, a assistente de IA, pra tirar dúvida, com teto diário" },
      ],
    },
    projete: {
      ...projete,
      // PAY-57 (30/11/2026): Pro desce de R$ 79,90 pra R$ 69,90.
      precoMensal: 69.9,
      precoAnual: 699,
      beneficios: projete.beneficios.filter((b) => !IDS_QUE_SAEM_DO_PRO.includes(b.id)),
    },
  };
}

const TIERS_PAGOS_DEZ_2026 = montarTiersDez2026();

/** Preço e lista de cada plano pago no momento `agora` (antes ou depois da virada). */
export function tiersPagos(agora: number = Date.now()): Record<TierPago, InfoTierPago> {
  return depoisDaVirada(agora) ? TIERS_PAGOS_DEZ_2026 : TIERS_PAGOS_ATE_NOV_2026;
}

/**
 * A vantagem do anual em palavras. Premium e Pro custam 10 mensalidades
 * ("2 meses de presente"); o Vitrine não segue essa conta desde PAY-64, então
 * a linha sai do preço em vez de ficar escrita à mão.
 */
export function vantagemDoAnual(tier: Pick<InfoTierPago, "precoMensal" | "precoAnual">): string {
  const cheio = tier.precoMensal * 12;
  if (Math.abs(tier.precoAnual - tier.precoMensal * 10) < 0.5)
    return "2 meses de presente no anual";
  const pct = Math.floor(((cheio - tier.precoAnual) / cheio) * 100);
  return `${pct}% de economia no anual`;
}

/** O preço de antes da virada, em qualquer data (ver src/lib/fundadora.ts). */
export function tiersPagosDeFundadora(): Record<TierPago, InfoTierPago> {
  return TIERS_PAGOS_ATE_NOV_2026;
}

/**
 * O que está sendo assinado, em palavras, pro diálogo de pagamento:
 * "Premium, R$ 29,90 por mês". Antes o diálogo dizia só "Assinatura da Pólia
 * One" e o botão Confirmar não mostrava plano nem preço (PAY-31, 08/10/2026).
 * Chave desconhecida volta null. `tiers` é o que a conta vê, quando não é o
 * preço público (tiersPagosDaConta).
 */
export function resumoDoPlano(
  plano: string | null | undefined,
  agora: number = Date.now(),
  tiers: Record<TierPago, InfoTierPago> = tiersPagos(agora),
): string | null {
  const [tier, ciclo] = (plano ?? "").split("_");
  const valor = valorDoPlano(plano, agora, tiers);
  if (valor === null || !ehTierPago(tier)) return null;
  const preco = valor.toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${tiers[tier].titulo}, R$ ${preco} ${ciclo === "anual" ? "por ano" : "por mês"}`;
}

// Valor cobrado por chave de plano ("controle_mensal" etc.), pro evento
// purchase do GA4. Chave desconhecida volta null em vez de inventar valor.
export function valorDoPlano(
  plano: string | null | undefined,
  agora: number = Date.now(),
  tiers: Record<TierPago, InfoTierPago> = tiersPagos(agora),
): number | null {
  const [tier, ciclo] = (plano ?? "").split("_");
  if (!ehTierPago(tier)) return null;
  if (ciclo === "mensal") return tiers[tier].precoMensal;
  if (ciclo === "anual") return tiers[tier].precoAnual;
  return null;
}

function ehTierPago(t: string | undefined): t is TierPago {
  return t === "vitrine" || t === "controle" || t === "projete";
}
