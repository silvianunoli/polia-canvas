import { useEffect, useRef, type ReactNode, type RefObject } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, Check } from "lucide-react";
import { BTN_CONTORNO, BTN_PRIMARIO, CONTAINER, Eyebrow } from "@/components/site/Editorial";
import { Reveal } from "@/components/site/Reveal";
import { SiteFooter } from "@/components/site/SiteFooter";
import {
  BarraCtaMobile,
  CORPO,
  FaqLanding,
  FotoLanding,
  FraseAncora,
  Secao,
  type BuscaCadastro,
} from "@/components/landing/BlocosLanding";
import { precoBR } from "@/components/landing/preco";
import type {
  CatalogoDemo,
  ConteudoCatalogo,
  Segmento,
} from "@/components/landing/catalogo/conteudo";
import {
  AvisoDePedido,
  CaixaDeEntrada,
  ConversaSolta,
  MockCadastroProduto,
  MockCalculadora,
  MockCarrinho,
  MockCatalogoCelular,
  MockCatalogoComputador,
  MockIdentidade,
  MockPedidoOrganizado,
  MockPedidosDaSemana,
  MockProdutoSobEncomenda,
} from "@/components/landing/catalogo/MocksCatalogo";
import { track } from "@/lib/analytics";
import { contasDoAnual, OFERTA_CATALOGO } from "@/lib/ofertaCatalogo";

/**
 * Landing do catálogo virtual (/vitrine-online, recriada em 17/12/2026 com o briefing
 * da Sil). Vende praticidade pra quem já vende pelo Instagram e pelo WhatsApp.
 *
 * O que muda por segmento vem de `conteudo` (conteudo.ts). Preço, limites e garantia
 * vêm de src/lib/ofertaCatalogo.ts, nunca digitados aqui.
 *
 * Caminho da visitante: todo "Quero meu catálogo virtual" desce pros preços; só
 * "Assinar mensal" e "Assinar anual" levam ao pagamento, com o ciclo, a origem e as
 * UTMs junto. O catálogo demonstrativo abre em outra aba, pra ela não perder a página.
 *
 * Verdades que o texto respeita (conferidas no código): a loja não cobra nem calcula
 * frete; o pedido fica salvo na Pólia One e a mensagem vai pro WhatsApp quando a
 * cliente toca em enviar.
 */

export const CTA = "Quero meu catálogo virtual";
const ID_PLANOS = "planos";

const TITULO =
  "text-[clamp(30px,3.7vw,50px)] font-bold leading-[1.06] tracking-[-0.025em] text-balance text-[var(--ink)]";
const TITULO_CLARO =
  "text-[clamp(30px,3.7vw,50px)] font-bold leading-[1.06] tracking-[-0.025em] text-balance text-[var(--bg)]";

/* ───────────────────────────── ações ───────────────────────────── */

/** CTA geral: desce pra seção de preços. */
export function BotaoPrecos({
  origem,
  contexto,
  children = CTA,
  className = "",
  compacto = false,
  invertido = false,
  botaoRef,
}: {
  origem?: string;
  contexto: string;
  children?: ReactNode;
  className?: string;
  compacto?: boolean;
  /** Sobre a faixa turquesa o botão vira tinta. */
  invertido?: boolean;
  botaoRef?: RefObject<HTMLAnchorElement | null>;
}) {
  return (
    <a
      ref={botaoRef}
      href={`#${ID_PLANOS}`}
      data-track="catalogo_cta_clicado"
      data-track-props={JSON.stringify({ contexto, landing: origem ?? null })}
      className={`${BTN_PRIMARIO} min-h-[48px] text-center ${
        invertido ? "!bg-[var(--ink)] !text-[var(--bg)]" : ""
      } ${compacto ? "!min-h-[44px] !px-4 !py-2 !text-[14px]" : ""} ${className}`}
    >
      {children}
    </a>
  );
}

/** Link pro catálogo demonstrativo, em outra aba. */
function LinkDemo({
  demo,
  origem,
  contexto,
  cheio = false,
}: {
  demo: CatalogoDemo;
  origem?: string;
  contexto: string;
  cheio?: boolean;
}) {
  return (
    <a
      href={demo.url}
      target="_blank"
      rel="noopener"
      data-track="catalogo_demo_clicado"
      data-track-props={JSON.stringify({ contexto, demo: demo.nome, landing: origem ?? null })}
      className={`${cheio ? BTN_PRIMARIO : BTN_CONTORNO} min-h-[48px] text-center`}
    >
      Conhecer catálogo demonstrativo
      <span className="sr-only"> (abre em outra aba)</span>
    </a>
  );
}

/** "Assinar mensal" / "Assinar anual": vai pro pagamento com o ciclo escolhido. */
function BotaoAssinar({
  ciclo,
  busca,
  cheio,
}: {
  ciclo: "mensal" | "anual";
  busca: BuscaCadastro;
  cheio: boolean;
}) {
  // fbclid não entra no /planos: o validateSearch de lá não conhece o campo.
  const { fbclid: _fbclid, ...origem } = busca;
  return (
    <Link
      to="/planos"
      search={{ ...origem, plano: "vitrine", ciclo }}
      hash="pagamento"
      data-track="plano_cta_clicado"
      data-track-props={JSON.stringify({
        plano: "Vitrine",
        ciclo,
        contexto: "precos",
        landing: busca.origem ?? null,
      })}
      className={`${
        cheio ? `${BTN_PRIMARIO} !bg-[var(--ink)] !text-[var(--bg)]` : BTN_CONTORNO
      } min-h-[52px] w-full`}
    >
      Assinar {ciclo}
    </Link>
  );
}

/* ───────────────────────────── peças ───────────────────────────── */

/** As três linhas de preço e garantia, iguais no topo e no fecho. */
function LinhaDaOferta({ comissao = false }: { comissao?: boolean }) {
  const { equivalenteMensal } = contasDoAnual();
  const { precoAnual, diasGarantia } = OFERTA_CATALOGO;
  return (
    <div className="mt-6 text-[15px] leading-[1.6] text-[var(--ink-soft)]">
      <p className="text-[17px] font-semibold text-[var(--ink)]">
        A partir de {precoBR(equivalenteMensal)}/mês no plano anual.
      </p>
      <p>{precoBR(precoAnual)} cobrados anualmente.</p>
      <p>
        {comissao && "Sem comissão por venda • "}
        {diasGarantia} dias de garantia.
      </p>
    </div>
  );
}

type Beneficio = { titulo: string; texto: string; tela: ReactNode; fundo: string };

function beneficios(c: ConteudoCatalogo): Beneficio[] {
  const tela = "mx-auto w-full max-w-[420px]";
  return [
    {
      titulo: "Um catálogo com a identidade da sua marca",
      texto:
        "Personalize as cores do seu catálogo e apresente seus produtos em uma vitrine profissional que transmite o cuidado que você coloca em cada detalhe.",
      tela: <MockIdentidade loja={c.loja} className={tela} />,
      fundo: "bg-[var(--surface-pink)]",
    },
    {
      titulo: "Todos os seus produtos em um único lugar",
      texto: `Cadastre até ${OFERTA_CATALOGO.maxProdutos} produtos, adicione até quatro fotos em cada um e organize tudo por categorias. Chega de procurar fotos na galeria para enviar às clientes.`,
      tela: <MockCadastroProduto loja={c.loja} className={tela} />,
      fundo: "bg-[var(--secondary-light)]",
    },
    {
      titulo: "Pedidos organizados, direto no seu WhatsApp",
      texto:
        "Suas clientes escolhem os produtos, montam o carrinho e enviam o pedido com as informações necessárias para você continuar o atendimento.",
      tela: <MockCarrinho loja={c.loja} className={tela} />,
      fundo: "bg-[var(--accent)]",
    },
    {
      titulo: "Liberdade para vender produtos personalizados",
      texto:
        "Trabalha com encomendas? Informe opções de personalização, prazos de produção e condições comerciais de acordo com a realidade do seu negócio.",
      tela: <MockProdutoSobEncomenda loja={c.loja} className={`${tela} !max-w-[360px]`} />,
      fundo: "bg-[var(--secondary)]",
    },
    {
      titulo: "Mais controle sobre seus pedidos",
      texto:
        "Acompanhe seus pedidos em um único lugar e tenha mais clareza sobre o que precisa produzir, preparar e entregar.",
      tela: <MockPedidosDaSemana loja={c.loja} className={tela} />,
      fundo: "bg-[var(--secondary-light)]",
    },
    {
      titulo: "Mais segurança na hora de definir seus preços",
      texto:
        "Utilize a calculadora de precificação para auxiliar na definição dos preços dos seus produtos e conhecer melhor seus custos.",
      tela: <MockCalculadora loja={c.loja} className={tela} />,
      fundo: "bg-[var(--surface-pink)]",
    },
  ];
}

const TONS_SEM_FOTO = [
  "bg-[var(--secondary)]",
  "bg-[var(--accent)]",
  "bg-[var(--secondary-light)]",
  "bg-[var(--surface-pink)]",
];

/**
 * Cartão de segmento. Com foto, a foto ocupa o cartão e o nome vem na base; sem foto,
 * o nome é a imagem. Só vira link quando a landing do segmento existir (`href`).
 */
function CartaoSegmento({ segmento, tom }: { segmento: Segmento; tom: string }) {
  const { nome, exemplos, foto, href } = segmento;
  const miolo = foto ? (
    <>
      <img
        src={foto.src}
        alt={foto.alt}
        width={720}
        height={900}
        loading="lazy"
        decoding="async"
        className="min-h-0 w-full flex-1 object-cover object-bottom"
      />
      <div className="p-4 md:p-5">
        <h3 className="text-[clamp(17px,1.6vw,21px)] font-bold leading-[1.15] tracking-[-0.02em] text-[var(--ink)]">
          {nome}
        </h3>
        <p className="mt-1 text-[14px] leading-[1.4] text-[var(--ink-soft)] max-md:text-[13px]">
          {exemplos}
        </p>
      </div>
    </>
  ) : (
    <div className="flex flex-1 flex-col justify-between gap-6 p-4 md:p-5">
      <h3 className="text-[clamp(24px,3.2vw,44px)] font-bold leading-[0.98] tracking-[-0.03em] text-[var(--ink)] [overflow-wrap:anywhere]">
        {nome}
      </h3>
      <p className="max-w-[18ch] text-[clamp(14px,1.5vw,20px)] leading-[1.35] text-[var(--ink)]">
        {exemplos}
      </p>
    </div>
  );
  const caixa = `flex h-full flex-col overflow-hidden rounded-xl ${foto ? "bg-white" : tom}`;
  return href ? (
    <a
      href={href}
      data-track="catalogo_segmento_clicado"
      data-track-props={JSON.stringify({ segmento: nome })}
      className={`${caixa} no-underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink)]`}
    >
      {miolo}
    </a>
  ) : (
    <div className={caixa}>{miolo}</div>
  );
}

const passos = [
  {
    titulo: "Crie seu catálogo",
    texto:
      "Personalize sua vitrine com as cores da sua marca e cadastre seus produtos, fotos, preços e informações.",
  },
  {
    titulo: "Compartilhe seu link",
    texto:
      "Coloque o link na bio do Instagram, envie pelo WhatsApp ou compartilhe nas suas redes sociais.",
  },
  {
    titulo: "Receba seus pedidos",
    texto:
      "Suas clientes escolhem o que desejam e enviam o pedido organizado diretamente para você.",
  },
];

const incluso = [
  "Catálogo virtual personalizado",
  "Link exclusivo para compartilhar",
  `Até ${OFERTA_CATALOGO.maxProdutos} produtos cadastrados`,
  "Até quatro fotos por produto",
  "Organização por categorias",
  "Carrinho de compras",
  "Pedidos direto no WhatsApp",
  "Personalização de produtos e encomendas",
  "Gestão de pedidos",
  "Calculadora de precificação",
  "Sem comissão sobre suas vendas",
  `${OFERTA_CATALOGO.diasGarantia} dias de garantia`,
];

/** Registra uma vez só que a visitante chegou na seção. */
function useVistaUmaVez(alvo: RefObject<HTMLElement | null>, aoVer: () => void) {
  const acao = useRef(aoVer);
  acao.current = aoVer;
  useEffect(() => {
    const el = alvo.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const obs = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        obs.disconnect();
        acao.current();
      },
      { threshold: 0.15 },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [alvo]);
}

/* ───────────────────────────── página ───────────────────────────── */

/** Do `<main>` ao rodapé. O topo de campanha (HeaderCampanha) fica na rota. */
export function PaginaCatalogo({
  conteudo: c,
  busca,
}: {
  conteudo: ConteudoCatalogo;
  busca: BuscaCadastro;
}) {
  const heroCta = useRef<HTMLAnchorElement>(null);
  const zonaPassos = useRef<HTMLDivElement>(null);
  const zonaPlanos = useRef<HTMLElement>(null);
  const zonaFinal = useRef<HTMLDivElement>(null);
  const zonaRodape = useRef<HTMLDivElement>(null);
  const origem = busca.origem;

  useVistaUmaVez(zonaPlanos, () => {
    void track("catalogo_precos_vistos", { landing: origem ?? null });
  });

  const { precoMensal, precoAnual, diasGarantia } = OFERTA_CATALOGO;
  const { economia, economiaPct, equivalenteMensal } = contasDoAnual();

  return (
    <>
      <main id="conteudo">
        {/* 1 · TOPO. h1 e botão fora do Reveal: chegam visíveis no HTML do servidor. */}
        <Secao className="!pb-[clamp(48px,6vw,96px)] !pt-[clamp(32px,4vw,48px)]">
          <div className="grid grid-cols-1 items-center gap-x-[clamp(32px,5vw,64px)] gap-y-12 lg:grid-cols-[7fr_5fr]">
            <div>
              <Eyebrow>{c.hero.apoio}</Eyebrow>
              <h1 className="mt-5 text-[clamp(34px,4.7vw,64px)] font-bold leading-[1.02] tracking-[-0.03em] text-balance">
                {c.hero.titulo}
              </h1>
              <p className={`mt-6 ${CORPO} !text-[19px] !leading-[1.6] max-md:!text-[17px]`}>
                {c.hero.texto}
              </p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
                <BotaoPrecos origem={origem} contexto="hero" botaoRef={heroCta} />
                <LinkDemo demo={c.demo} origem={origem} contexto="hero" />
              </div>
              <LinhaDaOferta comissao />
            </div>

            <div className="relative overflow-hidden rounded-[24px] bg-[var(--accent)] px-6 pb-8 pt-8 max-lg:mx-auto max-lg:w-full max-lg:max-w-[520px]">
              <MockCatalogoCelular loja={c.loja} className="mx-auto max-w-[310px]" />
              <AvisoDePedido loja={c.loja} className="relative mx-auto -mt-4 max-w-[320px]" />
            </div>
          </div>
        </Secao>

        {/* 2 · A ROTINA: as cinco perguntas, uma por conversa. */}
        <Secao fundo="surface">
          <div className="grid grid-cols-1 items-start gap-x-[clamp(32px,6vw,96px)] gap-y-6 lg:grid-cols-[5fr_6fr]">
            <div className="lg:sticky lg:top-[112px]">
              <h2 className={TITULO}>
                Você faz tudo pelo seu negócio. Mas precisa mesmo fazer tudo manualmente?
              </h2>
            </div>
            <div>
              <p className={CORPO}>
                Você produz, fotografa, divulga, responde mensagens, organiza pedidos, embala
                produtos e ainda precisa encontrar tempo para fazer seu negócio crescer.
              </p>
              <p className={`mt-4 ${CORPO}`}>
                E, no meio de tudo isso, chegam as mesmas perguntas:
              </p>
              <CaixaDeEntrada perguntas={c.perguntasRepetidas} className="mt-8" />
              <p className={`mt-8 ${CORPO}`}>
                Você responde uma por uma, envia fotos, explica as opções e organiza os pedidos. E
                amanhã começa tudo de novo.
              </p>
              <p className="mt-8 max-w-[30ch] text-[clamp(20px,2vw,26px)] font-bold leading-[1.25] tracking-[-0.02em] text-[var(--ink)]">
                Seu tempo é precioso demais para ser gasto repetindo as mesmas informações todos os
                dias.
              </p>
              <p className={`mt-4 ${CORPO}`}>Existe uma maneira mais simples de vender.</p>
            </div>
          </div>
        </Secao>

        {/* 3 · A SOLUÇÃO: o catálogo por inteiro. */}
        <Secao respiro>
          <div className="grid grid-cols-1 gap-x-[clamp(32px,6vw,96px)] gap-y-6 lg:grid-cols-[6fr_5fr]">
            <h2 className={TITULO}>
              Conheça a Pólia One. Tudo o que você precisa para simplificar suas vendas.
            </h2>
            <div>
              <p className="max-w-[40ch] text-[clamp(19px,1.8vw,23px)] font-semibold leading-[1.4] tracking-[-0.01em] text-[var(--ink)]">
                Um catálogo virtual que vai muito além de uma vitrine de produtos.
              </p>
              <p className={`mt-4 ${CORPO}`}>
                Com a Pólia One, você apresenta seus produtos de forma profissional, facilita a
                escolha das suas clientes e recebe pedidos organizados diretamente no WhatsApp. Tudo
                em um único lugar, sem precisar criar um site complicado ou entender de tecnologia.
              </p>
            </div>
          </div>
          <Reveal className="mt-[clamp(32px,5vw,64px)]">
            <div className="rounded-[24px] bg-[var(--secondary)] px-4 pt-4 md:px-12 md:pt-12">
              <MockCatalogoComputador
                loja={c.loja}
                className="mx-auto max-w-[920px] !rounded-b-none border-b-0"
              />
            </div>
          </Reveal>
          <FraseAncora className="mt-8 !max-w-none">
            Você cuida do seu negócio. A Pólia One facilita suas vendas.
          </FraseAncora>
        </Secao>

        {/* 4 · ANTES E DEPOIS. No celular, uma coisa embaixo da outra. */}
        <Secao fundo="surface">
          <h2 className={`max-w-[18ch] ${TITULO}`}>
            A mesma venda. Uma experiência completamente diferente.
          </h2>
          <div className="mt-10 grid grid-cols-1 gap-4 lg:grid-cols-2 lg:gap-6">
            <div className="flex flex-col rounded-[24px] border border-[var(--line)] bg-[var(--bg)] p-6 md:p-10">
              <h3 className="text-[22px] font-bold tracking-[-0.02em] text-[var(--ink)]">
                Sem a Pólia One
              </h3>
              <div className="mt-6 flex-1">
                <ConversaSolta mensagens={c.conversaSemPolia} />
              </div>
              <p className="mt-8 text-[16px] leading-[1.5] text-[var(--ink-soft)]">
                Várias mensagens antes de organizar um único pedido.
              </p>
            </div>
            <div className="flex flex-col rounded-[24px] bg-[var(--secondary-light)] p-6 md:p-10">
              <h3 className="text-[22px] font-bold tracking-[-0.02em] text-[var(--ink)]">
                Com a Pólia One
              </h3>
              <MockPedidoOrganizado loja={c.loja} className="mt-6 flex-1" />
              <p className="mt-8 text-[16px] leading-[1.5] text-[var(--ink)]">
                Um pedido só, com tudo o que você precisa para continuar o atendimento.
              </p>
            </div>
          </div>
          <p className="mt-10 max-w-[30ch] text-[clamp(20px,2vw,26px)] font-bold leading-[1.25] tracking-[-0.02em] text-[var(--ink)]">
            Menos perguntas repetidas. Menos trabalho manual. Mais praticidade para vender.
          </p>
          <p className="mt-4 text-[13px] text-[var(--muted)]">Loja e pedido ilustrativos.</p>
        </Secao>

        {/* 5 · O QUE ELA GANHA: tela e texto alternados. */}
        <Secao id="beneficios" className="scroll-mt-[88px]">
          <h2 className={`max-w-[20ch] ${TITULO}`}>
            Seu negócio mais organizado, profissional e preparado para vender.
          </h2>
          <p className={`mt-6 ${CORPO}`}>
            Tudo o que você precisa para transformar a maneira como apresenta seus produtos e recebe
            seus pedidos.
          </p>
          <div className="mt-[clamp(32px,5vw,64px)] flex flex-col gap-[clamp(48px,6vw,96px)]">
            {beneficios(c).map((b, i) => (
              <div
                key={b.titulo}
                className="grid grid-cols-1 items-center gap-x-[clamp(32px,6vw,96px)] gap-y-6 lg:grid-cols-2"
              >
                <div className={i % 2 ? "lg:order-2" : ""}>
                  <h3 className="max-w-[18ch] text-[clamp(24px,2.6vw,36px)] font-bold leading-[1.1] tracking-[-0.025em] text-balance text-[var(--ink)]">
                    {b.titulo}
                  </h3>
                  <p className={`mt-4 ${CORPO} !max-w-[46ch]`}>{b.texto}</p>
                </div>
                <Reveal>
                  <div
                    className={`grid place-items-center rounded-[24px] px-4 py-8 md:px-10 md:py-12 ${b.fundo}`}
                  >
                    {b.tela}
                  </div>
                </Reveal>
              </div>
            ))}
          </div>
          <p className="mt-8 text-[13px] text-[var(--muted)]">Loja e números ilustrativos.</p>
        </Secao>

        {/* 6 · PRA QUEM É */}
        <Secao fundo="surface" id="segmentos" className="scroll-mt-[88px]">
          <div className="grid grid-cols-1 gap-x-[clamp(32px,6vw,96px)] gap-y-6 lg:grid-cols-2">
            <h2 className={TITULO}>Feita para quem transforma talento em negócio.</h2>
            <div className="flex flex-col gap-3">
              <p className={CORPO}>
                Para quem cria, personaliza, produz ou revende. Para quem começou vendendo para
                amigas e familiares e deseja profissionalizar seu negócio.
              </p>
              <p className={CORPO}>
                Para quem divulga pelo Instagram, atende pelo WhatsApp e comemora cada novo pedido.
                Para quem trabalha com produtos à pronta entrega ou produz sob encomenda.
              </p>
            </div>
          </div>
          <ul className="mt-10 grid list-none grid-cols-2 gap-3 md:grid-cols-3 md:gap-4">
            {c.segmentos.map((s, i) => (
              <li
                key={s.nome}
                className="aspect-[4/5] md:aspect-square last:max-md:odd:col-span-2 last:max-md:odd:aspect-[4/3]"
              >
                <CartaoSegmento
                  segmento={s}
                  tom={
                    TONS_SEM_FOTO[
                      c.segmentos.slice(0, i).filter((x) => !x.foto).length % TONS_SEM_FOTO.length
                    ]
                  }
                />
              </li>
            ))}
          </ul>
          <p className="mt-8 max-w-[44ch] text-[clamp(18px,1.7vw,22px)] font-semibold leading-[1.4] tracking-[-0.01em] text-[var(--ink)]">
            E para tantos outros pequenos negócios que desejam vender de forma mais simples e
            profissional.
          </p>
          <p className={`mt-4 ${CORPO}`}>
            Seja qual for o seu segmento, você merece uma maneira mais simples de apresentar seus
            produtos, receber pedidos e organizar suas vendas. A Pólia One foi criada pensando em
            negócios como o seu.
          </p>
        </Secao>

        {/* 7 · TRÊS PASSOS */}
        <Secao id="como-funciona" className="scroll-mt-[88px]">
          <h2 className={`max-w-[18ch] ${TITULO}`}>Seu catálogo virtual em 3 passos simples.</h2>
          <ol className="mt-10 list-none border-b border-[var(--ink)]">
            {passos.map((p, i) => (
              <li
                key={p.titulo}
                className="grid grid-cols-[64px_1fr] items-baseline gap-x-4 gap-y-2 border-t border-[var(--ink)] py-6 md:grid-cols-[140px_5fr_6fr] md:gap-x-8 md:py-8"
              >
                <span
                  aria-hidden="true"
                  className="font-cabinet text-[clamp(40px,5vw,72px)] font-bold leading-none tracking-[-0.04em] text-[var(--ink)]"
                >
                  0{i + 1}
                </span>
                <h3 className="text-[clamp(22px,2.4vw,32px)] font-bold leading-[1.1] tracking-[-0.02em] text-[var(--ink)]">
                  {p.titulo}
                </h3>
                <p className="text-[17px] leading-[1.6] text-[var(--ink-soft)] max-md:col-start-2 max-md:text-[16px]">
                  {p.texto}
                </p>
              </li>
            ))}
          </ol>
          <div
            ref={zonaPassos}
            className="mt-8 flex flex-col items-start gap-6 md:flex-row md:items-center md:justify-between"
          >
            <p className="text-[18px] font-semibold leading-[1.4] text-[var(--ink)]">
              Sem complicação. Sem precisar entender de tecnologia.
            </p>
            <BotaoPrecos origem={origem} contexto="passos" className="max-sm:w-full">
              Quero criar meu catálogo
            </BotaoPrecos>
          </div>
        </Secao>

        {/* 8 · CATÁLOGO DEMONSTRATIVO: só um que exista e esteja aberto. */}
        <Secao fundo="secondary-light" id="demonstracao" className="scroll-mt-[88px]">
          <div className="grid grid-cols-1 items-center gap-x-[clamp(32px,6vw,96px)] gap-y-10 lg:grid-cols-[6fr_5fr]">
            <div>
              <h2 className={TITULO}>Imagine seus produtos em uma vitrine assim.</h2>
              <p className={`mt-6 ${CORPO}`}>
                Uma vitrine bonita, organizada e disponível para suas clientes conhecerem seus
                produtos a qualquer momento.
              </p>
              <p className={`mt-4 ${CORPO}`}>
                Agora, imagine essa vitrine com suas fotos, suas cores, sua identidade e tudo aquilo
                que torna sua marca especial.
              </p>
              <p className={`mt-4 ${CORPO}`}>
                <b className="font-semibold text-[var(--ink)]">
                  Não precisa ficar só na imaginação.
                </b>{" "}
                Explore nosso catálogo demonstrativo e descubra como será a experiência das suas
                clientes.
              </p>
              <div className="mt-8 flex max-sm:flex-col">
                <LinkDemo demo={c.demo} origem={origem} contexto="demonstracao" cheio />
              </div>
            </div>
            <figure className="mx-auto w-full max-w-[340px]">
              <img
                src={c.demo.imagem.src}
                alt={c.demo.imagem.alt}
                width={640}
                height={1280}
                loading="lazy"
                decoding="async"
                className="h-auto w-full rounded-[32px] border-[6px] border-[var(--ink)] bg-white"
              />
              <figcaption className="mt-4 text-[14px] leading-[1.5] text-[var(--ink-soft)]">
                <b className="font-semibold text-[var(--ink)]">{c.demo.nome}.</b> {c.demo.descricao}{" "}
                {c.demo.aviso}
              </figcaption>
            </figure>
          </div>
        </Secao>

        {/* 9 · QUEM ESTÁ POR TRÁS */}
        <Secao fundo="surface-pink" respiro>
          <div className="grid grid-cols-1 items-start gap-x-[clamp(32px,6vw,96px)] gap-y-10 lg:grid-cols-[5fr_6fr]">
            <div className="lg:sticky lg:top-[112px]">
              <FotoLanding
                nome="a-cena-encomenda-lembrancinhas"
                alt="Mãos de uma empreendedora dando o laço na última sacolinha de uma encomenda, com as outras prontas na mesa."
                proporcao="4/5"
              />
            </div>
            <div>
              <h2 className={TITULO}>Existe uma mulher por trás de cada pequeno negócio.</h2>
              <div className="mt-8 flex flex-col gap-4 text-[clamp(18px,1.7vw,21px)] leading-[1.6] text-[var(--ink)]">
                <p>Uma mulher que dedica tempo, carinho e criatividade a cada produto.</p>
                <p>
                  Que comemora quando chega um novo pedido. Que se preocupa com cada detalhe da
                  embalagem. Que busca aprender, melhorar e fazer seu negócio crescer.
                </p>
                <p className="font-semibold">Mas que também merece uma rotina mais leve.</p>
              </div>
              <div className="mt-8 flex flex-col gap-4 border-t border-[var(--ink)] pt-8">
                <p className={CORPO}>
                  Você não precisa ter uma grande empresa para apresentar seus produtos de forma
                  profissional. Não precisa contratar uma equipe para começar a organizar suas
                  vendas. E não precisa fazer tudo manualmente para oferecer um atendimento
                  especial.
                </p>
                <p className={CORPO}>
                  Seu negócio merece ferramentas que acompanhem o seu esforço. E você merece mais
                  tempo para fazer aquilo que ama.
                </p>
              </div>
              <FraseAncora className="mt-8 !text-[clamp(22px,2.4vw,30px)]">
                É por isso que existe a Pólia One.
              </FraseAncora>
            </div>
          </div>
        </Secao>

        {/* 10 · PREÇOS: uma oferta, duas formas de pagar. */}
        <Secao id={ID_PLANOS} secaoRef={zonaPlanos} className="scroll-mt-16 max-md:scroll-mt-0">
          <h2 className={`max-w-[22ch] ${TITULO}`}>
            Transforme sua rotina de vendas por um preço que cabe no seu negócio.
          </h2>
          <p className={`mt-6 ${CORPO}`}>
            Todas as funcionalidades inclusas. Escolha apenas como prefere pagar.
          </p>
          <div className="mt-10 grid grid-cols-1 items-stretch gap-4 lg:grid-cols-[7fr_5fr] lg:gap-6">
            <article className="flex flex-col rounded-[24px] border-2 border-[var(--ink)] bg-[var(--secondary-light)] p-6 md:p-10">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-[22px] font-bold tracking-[-0.02em] text-[var(--ink)]">
                  Plano anual
                </h3>
                <span className="rounded-full bg-[var(--ink)] px-3.5 py-2 text-[14px] font-semibold leading-none text-[var(--bg)]">
                  {economiaPct}% de economia
                </span>
              </div>
              <p className="mt-6 flex flex-wrap items-baseline gap-x-2">
                <span className="font-cabinet text-[clamp(52px,6.4vw,84px)] font-bold leading-none tracking-[-0.04em] text-[var(--ink)]">
                  {precoBR(precoAnual)}
                </span>
                <span className="text-[18px] text-[var(--ink)]">/ano</span>
              </p>
              <p className="mt-4 text-[18px] font-semibold text-[var(--ink)]">
                Economize {precoBR(economia)} por ano.
              </p>
              <p className="mb-8 mt-1 text-[15px] leading-[1.5] text-[var(--ink-soft)]">
                Equivalente a {precoBR(equivalenteMensal)} por mês, com cobrança anual à vista.
              </p>
              <div className="mt-auto">
                <BotaoAssinar ciclo="anual" busca={busca} cheio />
              </div>
            </article>
            <article className="flex flex-col rounded-[24px] border border-[var(--line)] bg-white p-6 md:p-10">
              <h3 className="text-[22px] font-bold tracking-[-0.02em] text-[var(--ink)]">
                Plano mensal
              </h3>
              <p className="mt-6 flex flex-wrap items-baseline gap-x-2">
                <span className="font-cabinet text-[clamp(44px,4.8vw,60px)] font-bold leading-none tracking-[-0.04em] text-[var(--ink)]">
                  {precoBR(precoMensal)}
                </span>
                <span className="text-[18px] text-[var(--ink)]">/mês</span>
              </p>
              <p className="mb-8 mt-4 text-[18px] font-semibold text-[var(--ink)]">
                Flexibilidade para começar.
              </p>
              <div className="mt-auto">
                <BotaoAssinar ciclo="mensal" busca={busca} cheio={false} />
              </div>
            </article>
          </div>
          <h3 className="mt-12 text-[20px] font-bold tracking-[-0.02em] text-[var(--ink)]">
            Incluso nas duas formas de pagamento
          </h3>
          <ul className="mt-4 grid list-none grid-cols-1 gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
            {incluso.map((i) => (
              <li
                key={i}
                className="flex items-center gap-3 border-t border-[var(--cat-admin)] py-3.5 text-[16px] text-[var(--ink)]"
              >
                <Check
                  aria-hidden="true"
                  className="h-5 w-5 flex-none text-[var(--secondary-text)]"
                  strokeWidth={2}
                />
                {i}
              </li>
            ))}
          </ul>
          <p className="mt-6 text-[15px] text-[var(--ink-soft)]">Pagamento seguro via Stripe.</p>
        </Secao>

        {/* 11 · GARANTIA: o selo é o único amarelo da página. */}
        <section className="bg-[var(--ink)] py-[clamp(64px,8vw,96px)]">
          <div
            className={`${CONTAINER} grid grid-cols-1 items-center gap-x-[clamp(32px,6vw,96px)] gap-y-10 md:grid-cols-[auto_1fr]`}
          >
            <div
              role="img"
              aria-label={`Garantia de ${diasGarantia} dias`}
              className="grid h-[200px] w-[200px] flex-none place-items-center rounded-full bg-[var(--highlight)] text-center text-[var(--highlight-ink)] lg:h-[248px] lg:w-[248px]"
            >
              <div aria-hidden="true">
                <p className="font-cabinet text-[96px] font-bold leading-[0.8] tracking-[-0.05em] lg:text-[124px]">
                  {diasGarantia}
                </p>
                <p className="mt-4 text-[16px] font-semibold leading-none">dias de garantia</p>
              </div>
            </div>
            <div className="text-[var(--bg)]">
              <h2 className={`max-w-[20ch] ${TITULO_CLARO}`}>
                Experimente a Pólia One com tranquilidade.
              </h2>
              <p className="mt-6 max-w-[62ch] text-[17px] leading-[1.7]">
                Queremos que você tenha segurança na sua decisão. Após realizar sua assinatura, você
                terá sete dias para conhecer a plataforma, criar seu catálogo e explorar suas
                funcionalidades.
              </p>
              <p className="mt-4 max-w-[62ch] text-[17px] leading-[1.7]">
                Se perceber que a Pólia One não é a solução que procura, solicite o cancelamento e o
                reembolso integral dentro desse prazo. Simples e sem complicação.
              </p>
            </div>
          </div>
        </section>

        {/* 12 · PERGUNTAS */}
        <Secao id="perguntas" className="scroll-mt-[88px]">
          <div className="grid grid-cols-1 gap-x-[clamp(32px,6vw,96px)] gap-y-8 lg:grid-cols-[4fr_7fr]">
            <h2 className={TITULO}>Perguntas frequentes</h2>
            <FaqLanding perguntas={c.perguntas} />
          </div>
        </Secao>

        {/* 13 · FECHO */}
        <div ref={zonaFinal}>
          <Secao fundo="secondary" respiro>
            <h2 className="max-w-[22ch] text-[clamp(32px,4.8vw,64px)] font-bold leading-[1.03] tracking-[-0.03em] text-balance text-[var(--ink)]">
              Você já faz tanto pelo seu negócio. Está na hora de ter uma ferramenta que faça um
              pouco por você.
            </h2>
            <p className="mt-6 max-w-[58ch] text-[18px] leading-[1.6] text-[var(--ink)]">
              Apresente seus produtos com profissionalismo, organize seus pedidos e simplifique sua
              rotina de vendas. O próximo passo do seu negócio pode ser mais simples do que você
              imagina.
            </p>
            <div className="mt-8 flex max-sm:flex-col">
              <BotaoPrecos origem={origem} contexto="final" invertido>
                {CTA}
                <ArrowRight aria-hidden="true" className="h-4 w-4" strokeWidth={2} />
              </BotaoPrecos>
            </div>
            <LinhaDaOferta />
            <p className="mt-12 border-t border-[var(--ink)] pt-6 text-[17px] leading-[1.5] text-[var(--ink)]">
              <b className="font-semibold">Pólia One.</b> Empreender já exige muito de você. Vender
              pode ser mais simples.
            </p>
          </Secao>
        </div>
      </main>

      <div ref={zonaRodape}>
        <SiteFooter semMargemTopo />
      </div>

      <BarraCtaMobile
        busca={busca}
        heroCta={heroCta}
        zonasSemBarra={[zonaPassos, zonaPlanos, zonaFinal, zonaRodape]}
        botao={<BotaoPrecos origem={origem} contexto="barra_mobile" className="w-full" />}
      />
    </>
  );
}
