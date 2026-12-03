import { useRef, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Calculator, Check, ClipboardList, Minus, Package } from "lucide-react";
import { SiteFooter } from "@/components/site/SiteFooter";
import { Eyebrow } from "@/components/site/Editorial";
import { Reveal } from "@/components/site/Reveal";
import { SeloDoBeneficio } from "@/components/planos/SeloDoBeneficio";
import {
  BarraCtaMobile,
  BotaoCadastro,
  ComoFuncionaPassos,
  CORPO,
  FaqLanding,
  FotoLanding,
  FraseAncora,
  H2,
  LINHA_GARANTIA,
  ListaEditorial,
  Rotulo,
  Secao,
  type BuscaCadastro,
  type ItemLista,
} from "@/components/landing/BlocosLanding";
import { MockQuadroPedidos } from "@/components/landing/MocksLanding";
import {
  MockCaraDaMarca,
  MockCarrinhoVitrine,
  MockConfigDaLoja,
  MockPedidoAnotado,
  MockPedidoEnviado,
  MockPedidoWhatsapp,
  MockPrecoPrazo,
  MockProdutoVitrine,
  MockVitrineCelular,
} from "@/components/landing/MocksVitrine";
import { precoBR } from "@/components/landing/preco";
import { beneficiosNaOrdem, DIAS_GARANTIA, tiersPagos } from "@/lib/planos";

/**
 * Landing do Catálogo online (/vitrine-online, GRW-108, 02/12/2026). Pedido da Sil:
 * divulgar a Vitrine online com o desenho da home como ponto de partida e só o
 * plano de R$ 19,90 à mostra. Premium e Pro não aparecem em nenhum texto desta
 * página; o /planos, pra onde o botão leva, segue com os três.
 *
 * NOME (Sil, 02/12/2026): nesta página o recurso se chama "Catálogo online", e a
 * palavra "vitrine" não aparece em texto visível nem em rótulo de leitor de tela
 * (o teste trava). No sistema, no /planos e em planos.ts o recurso e o plano
 * seguem "Vitrine": por isso o endereço, a chave `vitrine` e os nomes dos
 * componentes ficaram como estavam. A seção "Quem fez" (a fundadora) saiu daqui
 * no mesmo pedido; ela segue na home.
 *
 * Copy aprovada por ela em cinco rodadas (01 e 02/12/2026). O título é dela.
 * Régua de peça de venda (CLAUDE.md da raiz): "você" pode prometer.
 *
 * O que a página promete saiu do código da loja (src/lib/loja.ts, routes/loja.*,
 * components/loja, routes/_authenticated/catalogo.tsx). Duas travas de verdade:
 * - O catálogo NÃO cobra nem calcula frete: pagamento e entrega se combinam no
 *   WhatsApp (pergunta do FAQ).
 * - O pedido entra sozinho na Pólia One e no sino, mas a mensagem do WhatsApp só
 *   chega quando a cliente toca em "Mandar o pedido no WhatsApp". Por isso o
 *   "automaticamente" do título está preso em "organizados", e o texto diz
 *   "chega escrito". O aviso de fato automático é o card ONE-272.
 * Ficaram de fora de propósito: a etiqueta "Esgotado" (depende do Estoque, que não
 * vem no Vitrine) e o domínio próprio (serviço do Pólia Lab, só citado no FAQ).
 *
 * Preço e lista do plano saem de tiersPagos(), dentro do componente: o relógio do
 * Worker não anda na carga do módulo.
 */

/* ───────────────────────────── conteúdo ───────────────────────────── */

const CTA = "Quero a minha loja no ar";

/**
 * O nome que esta página dá ao recurso e ao plano (ver NOME, no topo). Em
 * planos.ts o plano é "Vitrine" e a primeira linha da lista abre com "Vitrine
 * online": a página troca só esse começo, o resto do texto é o de planos.ts.
 */
const NOME_AQUI = "Catálogo online";
const comONomeDaqui = (texto: string) => texto.replace(/^Vitrine online/, NOME_AQUI);

const provasDoTopo = [
  "Sem comissão por pedido",
  "Produtos e pedidos sem limite",
  "Pronto pra bio do Instagram",
];

const perguntasDoDirect = ["Oi, quanto custa?", "Tem em outra cor?", "Me manda o catálogo?"];

const noDirectENaVitrine = [
  { direct: "Você responde o preço uma por uma", vitrine: "O preço está em cada peça" },
  { direct: "Manda foto por foto", vitrine: "Até 4 fotos por produto, num link só" },
  { direct: "“Tem em outra cor?”", vitrine: "A cliente escolhe a cor na paleta" },
  {
    direct: "Pedido perdido na conversa",
    vitrine: "Pedido anotado sozinho, com tudo o que ela escolheu",
  },
  { direct: "Só vende com você online", vitrine: "Aberto 24 horas" },
];

type BlocoDeRecursos = { titulo: string; itens: string[]; mock: ReactNode };

/**
 * Tudo o que a Vitrine tem hoje, em cinco blocos de venda. Cada linha foi
 * conferida no código; mudou a loja, muda aqui.
 */
const recursos: BlocoDeRecursos[] = [
  {
    titulo: "A cara da sua marca, não a da Pólia",
    itens: [
      "O seu logotipo no topo da loja.",
      "A cor da sua marca nos botões e nos detalhes.",
      "Capa de abertura. Sem capa, a loja monta a abertura com as fotos dos produtos.",
      "Banner rotativo: até 5 banners que passam sozinhos, um a cada 5 segundos. Você sobe a imagem de qualquer tamanho e ajusta o corte na hora.",
      "Chamada e texto de apoio escritos por você.",
      "O ícone da sua marca na aba do navegador.",
      "Endereço com o nome da marca, pronto pra bio do Instagram.",
      "Aviso no topo de todas as páginas, pra prazo de Natal, férias ou promoção.",
      "Faixa com as cores da sua paleta na página inicial.",
    ],
    mock: <MockCaraDaMarca />,
  },
  {
    titulo: "O produto mostrado do jeito que vende",
    itens: [
      "Até 4 fotos por produto, com galeria e miniaturas.",
      "Página própria pra cada peça, com descrição e link pra mandar no Direct. A foto aparece na prévia do link.",
      "Opções pra cliente escolher: tamanho, modelo, o que a peça tiver.",
      "Paleta de cores da loja: a cliente escolhe a cor em bolinhas, ou mistura até 3.",
      "Categorias com filtro, busca pelo nome e a ordem dos produtos escolhida por você.",
      "“Combine com”: cada página sugere outras peças da loja.",
    ],
    mock: <MockProdutoVitrine className="mx-auto max-w-[400px]" />,
  },
  {
    titulo: "Preço, promoção e prazo respondidos antes da pergunta",
    itens: [
      "Preço em cada peça.",
      "Promoção com o preço antigo riscado e o selo do desconto.",
      "Cupom de desconto em porcentagem ou em reais, com validade e limite de usos. Vale pra loja toda, pra uma categoria, pra uma coleção ou pra produtos escolhidos.",
      "Sinal pra começar: a loja mostra quanto a cliente paga pra garantir a encomenda.",
      "Etiqueta de pronta entrega ou sob encomenda, com o prazo de produção em dias úteis.",
      "Preço, cor ou tamanho sob consulta, com botão direto pro seu WhatsApp.",
      "Selos de prazo, sinal e entrega, montados com o que você configurou.",
      "“Como encomendar” em 4 passos, já escrito na loja.",
    ],
    mock: <MockPrecoPrazo />,
  },
  {
    titulo: "Carrinho de loja grande, pedido de conversa",
    itens: [
      "Carrinho com várias peças e quantidades.",
      "A cliente confirma só com nome e WhatsApp, sem criar conta e sem baixar aplicativo.",
      "Endereço com CEP que se preenche sozinho. Você escolhe se a loja pede ou não.",
      "“É presente pra outra pessoa?”, com o nome de quem vai receber.",
      "Campo de observação, pra preferência de cor, tamanho ou data.",
      "Cupom aplicado no carrinho, com o desconto, o total e o sinal antes de confirmar.",
      "Resumo do pedido pronto pra cliente te mandar no WhatsApp com um toque.",
      "Botão de compra sempre à vista no celular.",
      "Verificação contra robô e pedido falso.",
    ],
    mock: <MockPedidoEnviado />,
  },
  {
    titulo: "E você no controle",
    itens: [
      "Cada pedido chega anotado sozinho: a cliente, as peças, as cores e o dia da entrega, tudo num lugar só.",
      "Aviso no sino a cada pedido novo, com o nome da cliente e o valor.",
      "Você abre e fecha a loja com um único botão, pra férias e agenda cheia.",
      "Cada produto entra e sai do catálogo com um toque.",
      "O preço é sempre o do seu cadastro. Ninguém muda o valor pelo navegador.",
      "Produtos sem limite, e dá pra subir todos de uma planilha.",
    ],
    mock: <MockPedidoAnotado />,
  },
];

/** Depois de qual bloco entra o botão: no terceiro, a visitante já viu o bastante pra decidir. */
const BLOCO_DO_BOTAO = 2;

const restoDoPlano: ItemLista[] = [
  {
    icone: ClipboardList,
    titulo: "Pedidos sem limite.",
    texto:
      "O quadro de Pedidos mostra cada pedido num cartão, com a cliente e o dia da entrega, do combinado ao entregue.",
  },
  {
    icone: Package,
    titulo: "Produtos sem limite.",
    texto: "Foto, variação, custo e preço de cada peça num lugar só.",
  },
  {
    icone: Calculator,
    titulo: "Calculadora de preço.",
    texto:
      "O custo, a taxa e o lucro que a marca precisa viram o preço, antes de ele ir pro catálogo.",
  },
];

const praVoceQue = [
  "Vende pelo Instagram e pelo WhatsApp e responde preço o dia inteiro.",
  "Faz sob encomenda, com cor e tamanho pra cliente escolher.",
  "Manda foto por foto porque não tem um lugar com tudo.",
  "Está começando e quer começar organizada.",
];

const semRisco = [
  `Assinou e se arrependeu? Cancelou em até ${DIAS_GARANTIA} dias, a Pólia devolve o valor inteiro, sem pedir o motivo.`,
  "Cancelar é um clique, em Configurações.",
  "Nada do que você montou se perde.",
];

const perguntas = [
  {
    pergunta: "A cliente precisa criar conta ou baixar aplicativo?",
    resposta: "Não. Ela abre o link, escolhe, deixa nome e WhatsApp e confirma.",
  },
  {
    // A loja abre com endereço salvo, "Loja aberta" ligado e um produto com foto
    // marcado pra vitrine (tutorial "Vitrine online"). Ninguém cronometrou ainda.
    pergunta: "Quanto tempo leva pra montar?",
    resposta:
      "A loja abre com o primeiro produto: foto, preço e um botão. O resto você sobe quando puder.",
  },
  {
    pergunta: "O catálogo recebe o pagamento?",
    resposta:
      "Não. O pedido chega com tudo escolhido, e o pagamento e a entrega você combina com a cliente pelo WhatsApp, como já faz hoje.",
  },
  {
    pergunta: "Tem limite de produtos ou de pedidos?",
    resposta: "Não. Produtos e pedidos sem limite.",
  },
  {
    pergunta: "Onde fica o endereço do catálogo?",
    resposta:
      "Em one.usepolia.com.br/loja/ seguido do nome da sua marca, pronto pra bio do Instagram. Domínio próprio é um serviço à parte.",
  },
  {
    pergunta: "Ainda não vendo. Serve pra mim?",
    resposta:
      "Serve. Os produtos ficam prontos antes, e o primeiro pedido já chega anotado no dia em que entrar.",
  },
  {
    pergunta: "Pago e depois crio a conta?",
    resposta:
      "Isso. Depois do pagamento chega um e-mail com o link pra criar a senha e entrar na Pólia One.",
  },
  {
    // Garantia de 7 dias (PAY-57): conta a partir da assinatura; o cancelamento
    // nesse prazo devolve o valor sozinho (stripe-webhook).
    pergunta: "E se eu assinar e me arrepender?",
    resposta: `O plano tem ${DIAS_GARANTIA} dias de garantia, contados da assinatura. Cancelou nesse prazo, a Pólia devolve o valor inteiro, sem pedir o motivo. Vale pro mensal e pro anual, e o cancelamento é em Configurações, num clique.`,
  },
];

/** "R$ 0,70": a mensalidade dividida por 30, arredondada pra cima em dez centavos. */
function precoPorDia(precoMensal: number): string {
  const valor = Math.ceil((precoMensal / 30) * 10) / 10;
  return `R$ ${valor.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/* ───────────────────────────── peças ───────────────────────────── */

/** Cartão pequeno em volta do catálogo do topo (até o lg, empilha embaixo dela). */
function Flutuante({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={`rounded-xl border border-[var(--line)] bg-white px-4 py-3 text-[13px] leading-[1.4] text-[var(--ink)] ${className}`}
    >
      {children}
    </div>
  );
}

function LinhaCheck({ children, claro = false }: { children: ReactNode; claro?: boolean }) {
  return (
    <li
      className={`flex items-start gap-3 text-[16px] leading-[1.55] ${
        claro ? "text-[var(--bg)]" : "text-[var(--ink-soft)]"
      }`}
    >
      <Check
        aria-hidden="true"
        className={`mt-1 h-5 w-5 flex-none ${
          claro ? "text-[var(--secondary)]" : "text-[var(--secondary-text)]"
        }`}
        strokeWidth={2}
      />
      <span>{children}</span>
    </li>
  );
}

/* ───────────────────────────── página ───────────────────────────── */

/** Do `<main>` ao rodapé. O topo de campanha (HeaderCampanha) fica na rota. */
export function PaginaVitrine({ busca }: { busca: BuscaCadastro }) {
  const heroCta = useRef<HTMLAnchorElement>(null);
  const zonaPlano = useRef<HTMLElement>(null);
  const zonaRecursos = useRef<HTMLDivElement>(null);
  const zonaFinal = useRef<HTMLDivElement>(null);
  const zonaRodape = useRef<HTMLDivElement>(null);

  const { vitrine } = tiersPagos();
  const mensal = precoBR(vitrine.precoMensal);
  const anual = precoBR(vitrine.precoAnual);
  const porDia = precoPorDia(vitrine.precoMensal);
  // fbclid não entra no /planos: o validateSearch de lá não conhece o campo.
  const { fbclid: _fbclid, ...origem } = busca;

  return (
    <>
      <main id="conteudo">
        {/* 1 · TOPO: o título é da Sil. A promessa à esquerda e a loja de exemplo à direita. */}
        <Secao className="!pb-[clamp(64px,8vw,96px)] !pt-[clamp(40px,5vw,64px)]">
          <div className="grid grid-cols-1 items-center gap-x-[clamp(32px,5vw,64px)] gap-y-12 lg:grid-cols-[6fr_5fr]">
            <div>
              <Rotulo>Catálogo online · a loja da sua marca</Rotulo>
              {/* h1 e botão fora do Reveal: chegam visíveis no HTML do servidor. */}
              <h1 className="mt-4 font-bold tracking-[-0.02em] text-balance">
                <span className="block text-[clamp(34px,4.2vw,56px)] leading-[1.04]">
                  Seu catálogo online em minutos.
                </span>
                <span className="mt-3 block max-w-[24ch] text-[clamp(22px,2.4vw,32px)] leading-[1.15]">
                  Receba pedidos organizados automaticamente, direto no seu WhatsApp.
                </span>
              </h1>
              <p className={`mt-6 ${CORPO} !text-[18px] max-md:!text-[17px]`}>
                A cliente abre o link, vê o preço, escolhe a cor e monta o pedido sozinha.{" "}
                <b className="font-semibold text-[var(--ink)]">
                  Você só confirma e combina a entrega
                </b>
                , sem responder “quanto custa?” de novo.
              </p>
              <div className="mt-8">
                <BotaoCadastro busca={busca} contexto="hero" botaoRef={heroCta}>
                  {CTA}
                </BotaoCadastro>
                <p className="mt-3 text-[14px] text-[var(--ink-soft)]">
                  {mensal} por mês. Menos de {porDia} por dia, com {DIAS_GARANTIA} dias de garantia.
                </p>
              </div>
              <ul className="mt-6 flex list-none flex-wrap gap-x-6 gap-y-2">
                {provasDoTopo.map((p) => (
                  <li
                    key={p}
                    className="flex items-center gap-2 text-[14px] font-semibold text-[var(--ink)]"
                  >
                    <Check
                      aria-hidden="true"
                      className="h-4 w-4 flex-none text-[var(--secondary-text)]"
                      strokeWidth={2.2}
                    />
                    {p}
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <div className="relative mx-auto max-w-[300px]">
                <MockVitrineCelular />
                <Flutuante className="mt-4 lg:absolute lg:-left-16 lg:top-60 lg:mt-0 lg:w-[190px] xl:-left-24">
                  <span className="text-[var(--muted)]">A cliente perguntaria</span>
                  <br />
                  <b className="font-semibold">“Tem em outra cor?”</b>
                </Flutuante>
                <Flutuante className="mt-3 lg:absolute lg:-right-20 lg:bottom-16 lg:mt-0 lg:w-[200px]">
                  <span className="text-[var(--muted)]">Pedido novo da loja</span>
                  <br />
                  <b className="font-semibold">Marina Costa · R$ 176,40</b>
                </Flutuante>
              </div>
              <p className="mt-4 text-center text-[13px] text-[var(--muted)]">
                Loja e pedido de exemplo.
              </p>
            </div>
          </div>
        </Secao>

        {/* 2 · A DOR: as três perguntas do Direct. */}
        <Secao fundo="surface">
          <h2 className={`max-w-[24ch] ${H2}`}>
            Cada “quanto custa?” sem resposta é uma venda esfriando.
          </h2>
          <ul className="mt-10 flex list-none flex-wrap gap-3">
            {perguntasDoDirect.map((p) => (
              <li
                key={p}
                className="rounded-2xl rounded-bl-sm border border-[var(--line)] bg-white px-5 py-3 text-[17px] font-semibold text-[var(--ink)] max-md:text-[16px]"
              >
                {p}
              </li>
            ))}
          </ul>
          <p className={`mt-8 ${CORPO}`}>
            Você responde uma por uma, manda foto, manda preço, explica o prazo. Tem cliente que
            some depois do valor, e o pedido que fecha fica perdido no meio da conversa.
          </p>
          <p className="mt-6 max-w-[34ch] text-[clamp(20px,2vw,24px)] font-bold leading-[1.3] tracking-[-0.02em] text-balance text-[var(--ink)]">
            Quem quer comprar não gosta de esperar.
          </p>
        </Secao>

        {/* 3 · A VIRADA: faixa tinta, e o antes e depois logo embaixo. */}
        <section className="bg-[var(--ink)] py-[clamp(48px,6vw,64px)]">
          <div className="mx-auto w-full max-w-[1200px] px-[clamp(20px,4vw,48px)]">
            <Eyebrow claro>A notícia boa é que</Eyebrow>
            <h2 className="mt-4 max-w-[22ch] text-[clamp(28px,3.2vw,44px)] font-bold leading-[1.1] tracking-[-0.02em] text-balance text-[var(--bg)]">
              Sua cliente quer comprar agora. Falta só onde clicar.
            </h2>
          </div>
        </section>
        <Secao fundo="surface" className="!pt-[clamp(48px,6vw,64px)]">
          <Reveal>
            <table className="w-full max-w-[860px] border-collapse text-left">
              <caption className="sr-only">
                O que muda entre atender no Direct e vender pelo Catálogo online
              </caption>
              <thead>
                <tr>
                  <th
                    scope="col"
                    className="font-accent w-1/2 pb-3 pr-4 text-[12px] font-bold uppercase tracking-[0.1em] text-[var(--muted)]"
                  >
                    No Direct
                  </th>
                  <th
                    scope="col"
                    className="font-accent w-1/2 pb-3 text-[12px] font-bold uppercase tracking-[0.1em] text-[var(--ink)]"
                  >
                    No Catálogo online
                  </th>
                </tr>
              </thead>
              <tbody>
                {noDirectENaVitrine.map((l) => (
                  <tr key={l.vitrine} className="border-t border-[var(--line)] align-top">
                    <td className="py-4 pr-4 text-[16px] leading-[1.45] text-[var(--muted)] max-md:text-[15px]">
                      <span className="flex items-start gap-2">
                        <Minus
                          aria-hidden="true"
                          className="mt-1 h-4 w-4 flex-none"
                          strokeWidth={1.75}
                        />
                        {l.direct}
                      </span>
                    </td>
                    <td className="py-4 text-[16px] font-semibold leading-[1.45] text-[var(--ink)] max-md:text-[15px]">
                      <span className="flex items-start gap-2">
                        <Check
                          aria-hidden="true"
                          className="mt-1 h-4 w-4 flex-none text-[var(--secondary-text)]"
                          strokeWidth={2.2}
                        />
                        {l.vitrine}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Reveal>
        </Secao>

        {/* 4 · COMO FUNCIONA: do link ao pedido. */}
        <Secao id="como-funciona" className="scroll-mt-[88px]">
          <Rotulo>Como funciona</Rotulo>
          <h2 className={`mt-4 mb-10 ${H2}`}>Do link ao pedido, em três passos.</h2>
          <ComoFuncionaPassos
            passos={[
              {
                n: "1",
                titulo: "Você monta o catálogo",
                texto:
                  "Sobe as fotos, põe o preço, as cores e os tamanhos. O catálogo ganha o logo e a cor da sua marca.",
                nota: "Sem programar nada",
                mock: <MockConfigDaLoja />,
              },
              {
                n: "2",
                titulo: "A cliente escolhe e confirma",
                texto:
                  "Ela abre o link, vê as fotos, escolhe a cor e monta o carrinho. Confirma com nome e WhatsApp, sem criar conta e sem baixar nada.",
                nota: "A resposta pro “me manda o catálogo?”",
                mock: <MockCarrinhoVitrine />,
              },
              {
                n: "3",
                titulo: "O pedido chega pronto",
                texto:
                  "Já anotado na Pólia One com a peça, a cor e o dia da entrega. A cliente te manda o resumo escrito no WhatsApp, e vocês combinam o pagamento e a entrega por lá.",
                nota: "No lugar do print da conversa",
                mock: <MockPedidoWhatsapp />,
              },
            ]}
          />
          <p className="mt-6 text-[13px] text-[var(--muted)]">Loja e pedido de exemplo.</p>
        </Secao>

        {/* 5 · TUDO O QUE TEM: os cinco blocos, com o botão depois do terceiro. */}
        <Secao fundo="surface" id="recursos" className="scroll-mt-[88px]">
          <Rotulo>O que vem no catálogo</Rotulo>
          <h2 className={`mt-4 max-w-[26ch] ${H2}`}>
            Tudo o que uma loja de verdade tem. Sem programador e sem comissão por venda.
          </h2>
          <div className="mt-12 flex flex-col">
            {recursos.map((r, i) => (
              <div key={r.titulo}>
                <Reveal>
                  <div className="grid grid-cols-1 items-start gap-8 border-t border-[var(--line)] py-12 md:grid-cols-2 md:gap-16">
                    <div className={i % 2 === 1 ? "md:order-2" : ""}>
                      <h3 className="text-[clamp(22px,2.2vw,28px)] font-bold leading-[1.2] tracking-[-0.02em] text-balance text-[var(--ink)]">
                        {r.titulo}
                      </h3>
                      <ul className="mt-6 flex list-none flex-col">
                        {r.itens.map((item) => (
                          <li
                            key={item}
                            className="border-t border-[var(--line)] py-3 text-[16px] leading-[1.55] text-[var(--ink-soft)]"
                          >
                            {item}
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div className="md:sticky md:top-[112px]">{r.mock}</div>
                  </div>
                </Reveal>
                {i === BLOCO_DO_BOTAO && (
                  <div
                    ref={zonaRecursos}
                    className="flex flex-col items-start gap-6 border-t border-[var(--ink)] py-10 md:flex-row md:items-center md:justify-between"
                  >
                    <p className="max-w-[26ch] text-[clamp(22px,2.2vw,28px)] font-bold leading-[1.2] tracking-[-0.02em] text-balance text-[var(--ink)]">
                      Tudo isso já vem no seu catálogo, por {mensal} por mês.
                    </p>
                    <BotaoCadastro busca={busca} contexto="recursos" className="flex-none">
                      {CTA}
                    </BotaoCadastro>
                  </div>
                )}
              </div>
            ))}
          </div>
          <p className="text-[13px] text-[var(--muted)]">Loja e pedido de exemplo.</p>
        </Secao>

        {/* 6 · O RESTO DO PLANO: é aqui que a página apresenta o quadro de Pedidos. */}
        <Secao>
          <div className="grid grid-cols-1 items-start gap-[clamp(32px,5vw,64px)] md:grid-cols-[6fr_5fr]">
            <div>
              <h2 className={`max-w-[22ch] ${H2}`}>E o pedido não some depois que chega.</h2>
              <p className={`mt-6 ${CORPO}`}>
                Junto com o catálogo, o plano traz o que segura a venda até a entrega.
              </p>
              <div className="mt-6">
                <ListaEditorial itens={restoDoPlano} />
              </div>
            </div>
            <div>
              <MockQuadroPedidos />
              <p className="mt-4 text-[13px] text-[var(--muted)]">Números de exemplo.</p>
            </div>
          </div>
        </Secao>

        {/* 7 · PRA QUEM É: quatro cenas. A iniciante entra (regra da Sil, 12/11/2026). */}
        <Secao fundo="secondary-light">
          <h2 className={H2}>O Catálogo online foi feito pra você que:</h2>
          <ul className="mt-12 grid list-none grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {praVoceQue.map((c) => (
              <li
                key={c}
                className="rounded-xl border border-[var(--line)] bg-white p-6 text-[17px] leading-[1.5] text-[var(--ink)]"
              >
                {c}
              </li>
            ))}
          </ul>
        </Secao>

        {/* 8 · O PLANO: um cartão só, o de R$ 19,90 (em planos.ts, "Vitrine"). */}
        <Secao fundo="surface" id="plano" secaoRef={zonaPlano} className="scroll-mt-[88px]">
          <Rotulo>O plano</Rotulo>
          <h2 className={`mt-4 mb-8 ${H2}`}>Uma loja completa por {mensal} por mês.</h2>
          <div className="grid grid-cols-1 items-start gap-[clamp(32px,5vw,64px)] md:grid-cols-[6fr_5fr]">
            <article className="flex flex-col rounded-xl border-2 border-[var(--secondary)] bg-white p-8">
              <h3 className="text-[22px] font-bold tracking-[-0.02em] text-[var(--ink)]">
                {NOME_AQUI}
              </h3>
              <p className="mt-4 flex items-baseline gap-2">
                <span className="font-cabinet text-[44px] font-bold leading-none tracking-[-0.02em] text-[var(--ink)]">
                  {mensal}
                </span>
                <span className="text-[15px] text-[var(--ink-soft)]">por mês</span>
              </p>
              <p className="mt-2 text-[14px] text-[var(--ink-soft)]">
                Menos de {porDia} por dia. Sem comissão por pedido.
              </p>
              <p className="mt-5 text-[15px] font-semibold leading-[1.5] text-[var(--ink)]">
                {vitrine.base}
              </p>
              <ul className="mt-3 flex list-none flex-col gap-3">
                {beneficiosNaOrdem(vitrine.beneficios, ["vitrine"]).map((item) => (
                  <li
                    key={item.id}
                    className={`flex items-start gap-2.5 text-[15px] leading-[1.5] ${
                      item.id === "vitrine"
                        ? "font-semibold text-[var(--ink)]"
                        : "text-[var(--ink-soft)]"
                    }`}
                  >
                    <Check
                      aria-hidden="true"
                      className="mt-0.5 h-4 w-4 flex-none"
                      strokeWidth={2}
                    />
                    <span>
                      {comONomeDaqui(item.texto)}
                      <SeloDoBeneficio beneficio={item} />
                    </span>
                  </li>
                ))}
              </ul>
              <div className="mt-8">
                <BotaoCadastro busca={busca} contexto="plano" className="w-full">
                  Quero o meu catálogo
                </BotaoCadastro>
              </div>
              <p className="mt-3 text-center">
                <Link
                  to="/planos"
                  search={{ ...origem, plano: "vitrine", ciclo: "anual" }}
                  hash="pagamento"
                  data-track="plano_cta_clicado"
                  data-track-props={JSON.stringify({
                    plano: "Vitrine",
                    contexto: "plano_anual",
                    landing: busca.origem ?? null,
                  })}
                  className="inline-flex min-h-[44px] items-center text-[15px] font-semibold text-[var(--secondary-text)] underline decoration-1 underline-offset-4 hover:decoration-2"
                >
                  ou {anual} no ano, com 2 meses de presente
                </Link>
              </p>
              <p className="mt-2 text-[14px] leading-[1.5] text-[var(--ink-soft)]">
                {LINHA_GARANTIA}
              </p>
            </article>
            <div>
              <FraseAncora>Uma encomenda a mais no mês e o catálogo já se pagou.</FraseAncora>
              <p className="mt-6 text-[13px] leading-[1.5] text-[var(--muted)]">
                Menos de {porDia} por dia: {mensal} dividido por 30 dias.
              </p>
            </div>
          </div>
        </Secao>

        {/* 9 · SEM RISCO */}
        <section className="bg-[var(--ink)] py-[clamp(64px,8vw,96px)]">
          <div className="mx-auto w-full max-w-[1200px] px-[clamp(20px,4vw,48px)]">
            <h2 className="max-w-[20ch] text-[clamp(28px,3.2vw,44px)] font-bold leading-[1.1] tracking-[-0.02em] text-balance text-[var(--bg)]">
              Experimenta. Se não for pra você, tudo bem.
            </h2>
            <ul className="mt-8 flex max-w-[560px] list-none flex-col gap-3">
              {semRisco.map((l) => (
                <LinhaCheck key={l} claro>
                  {l}
                </LinhaCheck>
              ))}
            </ul>
          </div>
        </section>

        {/* 10 · PERGUNTAS */}
        <Secao id="perguntas" className="scroll-mt-[88px]">
          <h2 className={`mb-8 ${H2}`}>Perguntas frequentes</h2>
          <FaqLanding perguntas={perguntas} />
        </Secao>

        <div ref={zonaFinal}>
          {/* 11 · FECHO */}
          <Secao fundo="secondary">
            <div className="grid grid-cols-1 items-center gap-[clamp(32px,5vw,64px)] md:grid-cols-[7fr_4fr]">
              <div>
                <h2 className="max-w-[24ch] text-[clamp(30px,3.6vw,48px)] font-bold leading-[1.08] tracking-[-0.02em] text-balance text-[var(--ink)]">
                  A próxima cliente vai perguntar o preço. Responde você, de novo, ou responde o seu
                  catálogo?
                </h2>
                <p className="mt-5 max-w-[52ch] text-[18px] leading-[1.6] text-[var(--ink)]">
                  Coloca a sua loja no ar por {mensal} por mês. Se em {DIAS_GARANTIA} dias não for
                  pra você, a Pólia devolve o valor inteiro.
                </p>
                <div className="mt-8">
                  <BotaoCadastro busca={busca} contexto="final" invertido>
                    {CTA}
                  </BotaoCadastro>
                </div>
              </div>
              <FotoLanding
                nome="ctafinal-celular-pedido"
                alt="Celular na mesa com a notificação de um novo pedido de dois cadernos, ao lado de uma etiqueta de preço preenchida."
                proporcao="1/1"
                borda
              />
            </div>
          </Secao>
        </div>
      </main>

      <div ref={zonaRodape}>
        <SiteFooter semMargemTopo />
      </div>

      <BarraCtaMobile
        busca={busca}
        heroCta={heroCta}
        zonasSemBarra={[zonaRecursos, zonaPlano, zonaFinal, zonaRodape]}
        rotuloBotao={CTA}
      />
    </>
  );
}
