import { useEffect, useRef, type ReactNode, type RefObject } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  Box,
  Check,
  ClipboardList,
  Gem,
  Link2,
  Palette,
  Scissors,
  Shirt,
  ShoppingBag,
  Tag,
  type LucideIcon,
} from "lucide-react";
import { BTN_CONTORNO, BTN_PRIMARIO, Eyebrow } from "@/components/site/Editorial";
import { SiteFooter } from "@/components/site/SiteFooter";
import {
  BarraCtaMobile,
  CORPO,
  FaqLanding,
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
  CelularDoTopo,
  PedidoNoWhatsapp,
  PedidoOrganizado,
  PerguntasDeSempre,
} from "@/components/landing/catalogo/MocksCatalogo";
import { track } from "@/lib/analytics";
import { contasDoAnual, OFERTA_CATALOGO } from "@/lib/ofertaCatalogo";

/**
 * Landing do catálogo virtual (/vitrine-online). Versão compacta de 18/12/2026, com o
 * segundo briefing da Sil: seis seções, vende primeiro (aberto 24 horas, pedido
 * automático) e organiza depois. A de 17/12 tinha treze.
 *
 *   1 Topo · 2 Diagnóstico · 3 A compra tela a tela · 4 Benefícios e segmentos ·
 *   5 Oferta com a garantia dentro · 6 Perguntas e fecho
 *
 * O que muda por segmento vem de `conteudo` (conteudo.ts). Preço, limites e garantia
 * vêm de src/lib/ofertaCatalogo.ts, nunca digitados aqui.
 *
 * Caminho da visitante: todo "Quero meu catálogo virtual" desce pros preços; só
 * "Assinar mensal" e "Assinar anual" levam ao pagamento, com o ciclo, a origem e as
 * UTMs junto. O catálogo demonstrativo abre em outra aba, pra ela não perder a página.
 *
 * Verdades que o texto respeita (conferidas no código): a loja fica no ar o tempo
 * todo e guarda o pedido na Pólia One; a mensagem vai pro WhatsApp quando a cliente
 * toca em enviar; o pagamento da venda é combinado entre a dona e a cliente (o
 * Stripe só cobra a assinatura da Pólia One).
 */

export const CTA = "Quero meu catálogo virtual";
export const REFORCO =
  "Mais oportunidades de venda. Menos trabalho manual. Mais liberdade para você.";
const ID_PLANOS = "planos";

const TITULO =
  "text-[clamp(28px,3.4vw,46px)] font-bold leading-[1.07] tracking-[-0.025em] text-balance text-[var(--ink)]";
const DESTAQUE =
  "text-[clamp(20px,2vw,26px)] font-bold leading-[1.25] tracking-[-0.02em] text-balance text-[var(--ink)]";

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
  children,
  cheio = false,
  className = "",
}: {
  demo: CatalogoDemo;
  origem?: string;
  contexto: string;
  children: ReactNode;
  cheio?: boolean;
  className?: string;
}) {
  return (
    <a
      href={demo.url}
      target="_blank"
      rel="noopener"
      data-track="catalogo_demo_clicado"
      data-track-props={JSON.stringify({ contexto, demo: demo.nome, landing: origem ?? null })}
      className={`${cheio ? BTN_PRIMARIO : BTN_CONTORNO} min-h-[48px] text-center ${className}`}
    >
      {children}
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

/**
 * O título do topo em duas partes: a segunda frase ("Mesmo enquanto você dorme.")
 * ganha a marca-texto turquesa. O texto do h1 continua sendo o título inteiro.
 */
function TituloDoTopo({ titulo }: { titulo: string }) {
  const corte = titulo.indexOf(". ");
  if (corte < 0) return <>{titulo}</>;
  return (
    <>
      {titulo.slice(0, corte + 1)}{" "}
      <span className="box-decoration-clone rounded-md bg-[var(--secondary-light)] px-1.5">
        {titulo.slice(corte + 2)}
      </span>
    </>
  );
}

type Beneficio = { icone: LucideIcon; titulo: string; texto: string };

const beneficios: Beneficio[] = [
  {
    icone: Link2,
    titulo: "Potencialize suas oportunidades de venda",
    texto:
      "Mantenha seus produtos disponíveis 24 horas por dia, com um único link para compartilhar no Instagram, WhatsApp e redes sociais.",
  },
  {
    icone: Palette,
    titulo: "Profissionalize sua marca",
    texto: "Tenha um catálogo personalizado com suas cores, fotografias e identidade visual.",
  },
  {
    icone: ShoppingBag,
    titulo: "Automatize seus pedidos",
    texto:
      "Permita que suas clientes escolham produtos, personalizações e quantidades, montem o carrinho e enviem pedidos organizados.",
  },
  {
    icone: ClipboardList,
    titulo: "Tenha mais controle sobre seu negócio",
    texto:
      "Organize seus pedidos, acompanhe suas encomendas e utilize a calculadora de precificação para auxiliar na definição dos preços.",
  },
];

/** Enquanto a foto do segmento não chega, o quadro leva um ícone de contorno. */
const ICONE_SEM_FOTO: Record<string, LucideIcon> = {
  "Impressão 3D": Box,
  Sublimação: Shirt,
  "Acessórios e semijoias": Gem,
  "Costura criativa": Scissors,
};

const TONS_SEM_FOTO = [
  "bg-[var(--secondary-light)]",
  "bg-[var(--surface-pink)]",
  "bg-[var(--secondary)]",
  "bg-[var(--accent)]",
];

/**
 * Quadro de segmento: a foto (ou o ícone, sem foto) e o nome embaixo. Só vira link
 * quando a landing do segmento existir (`href`).
 */
function QuadroSegmento({ segmento, tom }: { segmento: Segmento; tom: string }) {
  const { nome, exemplos, foto, href } = segmento;
  const Icone = ICONE_SEM_FOTO[nome] ?? Tag;
  const miolo = (
    <>
      {foto ? (
        <img
          src={foto.src}
          alt={foto.alt}
          width={720}
          height={900}
          loading="lazy"
          decoding="async"
          className="aspect-square w-full rounded-xl object-cover object-bottom"
        />
      ) : (
        <span className={`grid aspect-square w-full place-items-center rounded-xl ${tom}`}>
          <Icone aria-hidden="true" className="h-8 w-8 text-[var(--ink)]" strokeWidth={1.5} />
        </span>
      )}
      <h4 className="mt-2 text-[14px] font-semibold leading-[1.25] text-[var(--ink)]">{nome}</h4>
      <p className="sr-only">{exemplos}</p>
    </>
  );
  return href ? (
    <a
      href={href}
      data-track="catalogo_segmento_clicado"
      data-track-props={JSON.stringify({ segmento: nome })}
      className="block rounded-xl no-underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink)]"
    >
      {miolo}
    </a>
  ) : (
    miolo
  );
}

const incluso = [
  "Catálogo virtual personalizado",
  "Disponibilidade 24 horas por dia",
  "Link exclusivo para divulgação",
  `Até ${OFERTA_CATALOGO.maxProdutos} produtos cadastrados`,
  "Até quatro fotografias por produto",
  "Organização por categorias",
  "Carrinho de compras",
  "Pedidos organizados pelo WhatsApp",
  "Produtos personalizados",
  "Produtos à pronta entrega",
  "Produtos sob encomenda",
  "Gestão de pedidos",
  "Calculadora de precificação",
  "Sem comissão sobre suas vendas",
];

/** Faixa que rola de lado no celular e vira grade no computador. */
const FAIXA =
  "-mx-[clamp(20px,4vw,48px)] flex list-none snap-x snap-mandatory gap-3 overflow-x-auto scroll-px-[clamp(20px,4vw,48px)] px-[clamp(20px,4vw,48px)] pb-2 [scrollbar-width:thin] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--ink)] lg:mx-0 lg:grid lg:snap-none lg:overflow-visible lg:px-0 lg:pb-0";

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
  const zonaPlanos = useRef<HTMLElement>(null);
  const zonaFinal = useRef<HTMLDivElement>(null);
  const zonaRodape = useRef<HTMLDivElement>(null);
  const origem = busca.origem;

  useVistaUmaVez(zonaPlanos, () => {
    void track("catalogo_precos_vistos", { landing: origem ?? null });
  });

  const { precoMensal, precoAnual, diasGarantia } = OFERTA_CATALOGO;
  const { economia, economiaPct, equivalenteMensal } = contasDoAnual();
  const tetoDoMensal = Math.ceil(precoMensal);

  return (
    <>
      <main id="conteudo">
        {/* 1 · TOPO: desejo, venda e automação. h1 e botão chegam prontos do servidor. */}
        {/*
            A ordem do código é a do celular (briefing de 19/12/2026): texto, botão, preço,
            catálogo e só então o botão do demonstrativo, pra o catálogo já aparecer na
            primeira tela. No desktop a grade põe os dois botões lado a lado e o catálogo
            na coluna da direita; as linhas 1fr de cima e de baixo centram o texto nele.
        */}
        <Secao className="!pb-[clamp(32px,5vw,72px)] !pt-5 md:!pt-[clamp(24px,3vw,40px)]">
          <div className="grid grid-cols-1 lg:grid-cols-[auto_minmax(0,1fr)_minmax(0,43%)] lg:grid-rows-[1fr_auto_auto_auto_1fr] lg:gap-x-3">
            <div className="lg:col-span-2 lg:col-start-1 lg:row-start-2">
              <Eyebrow>{c.hero.apoio}</Eyebrow>
              <h1 className="mt-3 text-[clamp(31px,4.3vw,58px)] font-bold leading-[1.05] tracking-[-0.03em] text-balance lg:mt-4">
                <TituloDoTopo titulo={c.hero.titulo} />
              </h1>
              <p className="mt-3 max-w-[46ch] text-[clamp(17px,1.6vw,20px)] leading-[1.5] text-[var(--ink)] lg:mt-5">
                {c.hero.subtitulo}
              </p>
            </div>
            <BotaoPrecos
              origem={origem}
              contexto="hero"
              botaoRef={heroCta}
              className="mt-5 sm:justify-self-start lg:col-start-1 lg:row-start-3 lg:mt-7"
            />
            <p className="mt-3 text-[15px] leading-[1.5] text-[var(--ink-soft)] lg:col-span-2 lg:col-start-1 lg:row-start-4 lg:mt-4">
              <b className="font-semibold text-[var(--ink)]">{precoBR(precoMensal)}/mês</b> ·{" "}
              <span className="whitespace-nowrap">{diasGarantia} dias de garantia</span>
            </p>
            <CelularDoTopo
              demo={c.demo}
              className="mt-6 max-lg:w-full max-lg:max-w-[440px] lg:col-start-3 lg:row-span-5 lg:row-start-1 lg:ml-[clamp(24px,4vw,52px)] lg:mt-0 lg:self-center"
            />
            <LinkDemo
              demo={c.demo}
              origem={origem}
              contexto="hero"
              className="mt-4 sm:justify-self-start lg:col-start-2 lg:row-start-3 lg:mt-7"
            >
              Conhecer catálogo demonstrativo
            </LinkDemo>
          </div>
        </Secao>

        {/* 2 · DIAGNÓSTICO: o custo do atendimento manual, em antes e depois. */}
        <Secao fundo="surface">
          <h2 className={`max-w-[22ch] ${TITULO}`}>
            Quantas oportunidades de venda podem estar esperando uma resposta sua?
          </h2>
          <div className="mt-8 grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4">
            <div className="flex flex-col rounded-[24px] border border-[var(--line)] bg-[var(--bg)] p-5 md:p-8">
              <h3 className="font-accent text-[12px] font-bold uppercase tracking-[0.14em] text-[var(--ink-soft)]">
                Antes
              </h3>
              <div className="mt-4 flex-1">
                <PerguntasDeSempre perguntas={c.perguntasRepetidas} />
              </div>
              <p className="mt-5 text-[15px] leading-[1.5] text-[var(--ink-soft)]">
                Atendimento manual, perguntas repetidas e fotos enviadas uma a uma.
              </p>
            </div>
            <div className="flex flex-col rounded-[24px] bg-[var(--secondary-light)] p-5 md:p-8">
              <h3 className="font-accent text-[12px] font-bold uppercase tracking-[0.14em] text-[var(--ink)]">
                Depois
              </h3>
              <PedidoOrganizado pedido={c.pedido} className="mt-4 flex-1" />
              <p className="mt-5 text-[15px] leading-[1.5] text-[var(--ink)]">
                A cliente acessa o catálogo, escolhe os produtos e envia um pedido organizado.
              </p>
            </div>
          </div>
          <p className="mt-3 text-[13px] text-[var(--muted)]">Loja e pedido ilustrativos.</p>
          <div className="mt-8 grid grid-cols-1 gap-x-[clamp(32px,6vw,96px)] gap-y-6 lg:grid-cols-2">
            <div className="flex flex-col gap-3">
              <p className={CORPO}>Você responde, explica, envia fotos e organiza pedidos.</p>
              <p className={CORPO}>A próxima cliente chega. E tudo começa novamente.</p>
              <p className={CORPO}>
                Enquanto isso, você também precisa produzir, divulgar, embalar e cuidar de todas as
                outras atividades do seu negócio.
              </p>
            </div>
            <div>
              <FraseAncora className="!max-w-[26ch] !text-[clamp(24px,2.6vw,34px)]">
                O problema não é vender pelo WhatsApp. É precisar fazer tudo por ele.
              </FraseAncora>
              <p className={`mt-5 ${CORPO}`}>
                Com a Pólia One, suas clientes podem encontrar essas informações antes mesmo de
                iniciar uma conversa com você.
              </p>
            </div>
          </div>
        </Secao>

        {/* 3 · TRANSFORMAÇÃO: a compra tela a tela, na loja de exemplo de verdade. */}
        <Secao id="demonstracao" className="scroll-mt-[88px]">
          <div className="grid grid-cols-1 gap-x-[clamp(32px,6vw,96px)] gap-y-5 lg:grid-cols-[6fr_5fr]">
            <h2 className={TITULO}>
              Enquanto você cuida do seu negócio, seu catálogo continua trabalhando.
            </h2>
            <div className="flex flex-col gap-3">
              <p className={CORPO}>
                Suas clientes não precisam esperar você ficar online para conhecer seus produtos,
                conferir os preços, escolher suas opções e montar um pedido.
              </p>
              <p className={CORPO}>
                Imagine abrir seu WhatsApp e encontrar um pedido organizado, em vez de uma sequência
                de perguntas.
              </p>
            </div>
          </div>

          <ol
            tabIndex={0}
            aria-label="A compra no catálogo, em cinco telas"
            className={`mt-8 lg:grid-cols-5 lg:gap-4 ${FAIXA}`}
          >
            {c.demo.telas.map((t, i) => (
              <li
                key={t.titulo}
                className="w-[58vw] max-w-[220px] flex-none snap-start lg:w-auto lg:max-w-none"
              >
                <PassoDaCompra numero={i + 1} titulo={t.titulo} />
                <img
                  src={t.src}
                  alt={t.alt}
                  width={480}
                  height={800}
                  loading="lazy"
                  decoding="async"
                  className="aspect-[3/5] w-full rounded-[20px] border-[4px] border-[var(--ink)] bg-white object-cover object-top"
                />
              </li>
            ))}
            <li className="w-[58vw] max-w-[220px] flex-none snap-start lg:w-auto lg:max-w-none">
              <PassoDaCompra numero={c.demo.telas.length + 1} titulo={c.demo.pedido.titulo} />
              <PedidoNoWhatsapp demo={c.demo} />
            </li>
          </ol>
          <p className="mt-3 text-[13px] leading-[1.5] text-[var(--muted)]">
            <span className="lg:hidden">Arraste para o lado e veja as cinco telas. </span>
            Telas da {c.demo.nome}, a loja de exemplo da Pólia One. {c.demo.aviso}
          </p>

          <div className="mt-8 flex flex-col items-start gap-6 border-t border-[var(--ink)] pt-6 md:flex-row md:items-center md:justify-between">
            <div>
              <p className={DESTAQUE}>
                Automatize seus pedidos, não o relacionamento com suas clientes.
              </p>
              <p className={`mt-2 ${CORPO}`}>
                Continue atendendo como você já atende, com uma experiência de compra muito mais
                prática e profissional.
              </p>
            </div>
            <LinkDemo
              demo={c.demo}
              origem={origem}
              contexto="transformacao"
              cheio
              className="max-sm:w-full md:flex-none md:whitespace-nowrap"
            >
              Explorar catálogo demonstrativo
            </LinkDemo>
          </div>
        </Secao>

        {/* 4 · BENEFÍCIOS: crescer, profissionalizar e controlar; e pra quem é. */}
        <Secao fundo="surface" id="beneficios" className="scroll-mt-[88px]">
          <div className="grid grid-cols-1 gap-x-[clamp(32px,6vw,96px)] gap-y-5 lg:grid-cols-[6fr_5fr]">
            <h2 className={TITULO}>
              Seu negócio pode ser pequeno. A experiência de compra das suas clientes não precisa
              ser.
            </h2>
            <p className={CORPO}>
              Você coloca cuidado em cada produto que vende. Apresente esse trabalho em uma vitrine
              à altura dele e ofereça uma experiência de compra que valorize sua marca.
            </p>
          </div>
          <ul className="mt-8 grid list-none grid-cols-1 gap-x-6 sm:grid-cols-2 lg:grid-cols-4">
            {beneficios.map(({ icone: Icone, titulo, texto }) => (
              <li
                key={titulo}
                className="grid grid-cols-[40px_1fr] content-start gap-x-3 border-t border-[var(--ink)] py-5 lg:grid-cols-1"
              >
                <span className="grid h-10 w-10 place-items-center rounded-lg bg-[var(--secondary-light)]">
                  <Icone
                    aria-hidden="true"
                    className="h-5 w-5 text-[var(--ink)]"
                    strokeWidth={1.7}
                  />
                </span>
                <div className="lg:mt-4">
                  <h3 className="text-[19px] font-bold leading-[1.2] tracking-[-0.02em] text-[var(--ink)]">
                    {titulo}
                  </h3>
                  <p className="mt-2 text-[15px] leading-[1.6] text-[var(--ink-soft)]">{texto}</p>
                </div>
              </li>
            ))}
          </ul>

          <div
            id="segmentos"
            className="mt-6 scroll-mt-[88px] border-t border-[var(--ink)] pt-8 lg:grid lg:grid-cols-[4fr_8fr] lg:gap-x-[clamp(32px,5vw,64px)]"
          >
            <div>
              <h3 className="max-w-[16ch] text-[clamp(22px,2.4vw,30px)] font-bold leading-[1.12] tracking-[-0.02em] text-balance text-[var(--ink)]">
                Feita para quem transforma talento em negócio.
              </h3>
              <p className="mt-3 text-[16px] leading-[1.6] text-[var(--ink-soft)]">
                Para quem cria, personaliza, produz ou revende.
              </p>
              <p className="text-[16px] leading-[1.6] text-[var(--ink-soft)]">
                Para quem trabalha com produtos à pronta entrega ou sob encomenda.
              </p>
            </div>
            <ul
              tabIndex={0}
              aria-label="Segmentos atendidos"
              className={`mt-6 lg:mt-0 lg:grid-cols-5 lg:gap-x-3 lg:gap-y-5 ${FAIXA}`}
            >
              {c.segmentos.map((s, i) => (
                <li
                  key={s.nome}
                  className="w-[34vw] max-w-[150px] flex-none snap-start lg:w-auto lg:max-w-none"
                >
                  <QuadroSegmento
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
          </div>
        </Secao>

        {/* 5 · OFERTA: uma assinatura, duas formas de pagar, e a garantia junto. */}
        <Secao id={ID_PLANOS} secaoRef={zonaPlanos} className="scroll-mt-16 max-md:scroll-mt-0">
          <h2 className={`max-w-[24ch] ${TITULO}`}>
            Tudo o que você precisa para profissionalizar suas vendas por menos de R$ {tetoDoMensal}{" "}
            por mês.
          </h2>
          <p className={`mt-4 ${CORPO}`}>
            Uma vitrine profissional disponível 24 horas por dia, automação de pedidos e ferramentas
            para simplificar sua rotina.
          </p>
          <div className="mt-8 grid grid-cols-1 items-stretch gap-3 lg:grid-cols-[7fr_5fr] lg:gap-4">
            <article className="flex flex-col rounded-[24px] border-2 border-[var(--ink)] bg-[var(--secondary-light)] p-6 md:p-8">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-[20px] font-bold tracking-[-0.02em] text-[var(--ink)]">
                  Plano anual
                </h3>
                <span className="rounded-full bg-[var(--ink)] px-3.5 py-2 text-[14px] font-semibold leading-none text-[var(--bg)]">
                  Aproximadamente {economiaPct}% de economia
                </span>
              </div>
              <p className="mt-5 flex flex-wrap items-baseline gap-x-2">
                <span className="font-cabinet text-[clamp(48px,6vw,76px)] font-bold leading-none tracking-[-0.04em] text-[var(--ink)]">
                  {precoBR(precoAnual)}
                </span>
                <span className="text-[18px] text-[var(--ink)]">/ano</span>
              </p>
              <p className="mt-3 text-[17px] font-semibold text-[var(--ink)]">
                Economize {precoBR(economia)} por ano.
              </p>
              <p className="mb-6 mt-1 text-[15px] leading-[1.5] text-[var(--ink-soft)]">
                Equivalente a {precoBR(equivalenteMensal)} por mês. Cobrança anual à vista.
              </p>
              <div className="mt-auto">
                <BotaoAssinar ciclo="anual" busca={busca} cheio />
              </div>
            </article>
            <article className="flex flex-col rounded-[24px] border border-[var(--line)] bg-white p-6 md:p-8">
              <h3 className="text-[20px] font-bold tracking-[-0.02em] text-[var(--ink)]">
                Plano mensal
              </h3>
              <p className="mt-5 flex flex-wrap items-baseline gap-x-2">
                <span className="font-cabinet text-[clamp(44px,4.8vw,60px)] font-bold leading-none tracking-[-0.04em] text-[var(--ink)]">
                  {precoBR(precoMensal)}
                </span>
                <span className="text-[18px] text-[var(--ink)]">/mês</span>
              </p>
              <p className="mb-6 mt-3 text-[17px] font-semibold text-[var(--ink)]">
                Flexibilidade para começar.
              </p>
              <div className="mt-auto">
                <BotaoAssinar ciclo="mensal" busca={busca} cheio={false} />
              </div>
            </article>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-x-[clamp(32px,5vw,64px)] gap-y-8 lg:grid-cols-[7fr_5fr]">
            <div>
              <h3 className="text-[19px] font-bold tracking-[-0.02em] text-[var(--ink)]">
                Tudo incluso na sua assinatura:
              </h3>
              <ul className="mt-3 grid list-none grid-cols-2 gap-x-4 border-b border-[var(--cat-admin)] md:gap-x-8">
                {incluso.map((i) => (
                  <li
                    key={i}
                    className="flex items-start gap-2 border-t border-[var(--cat-admin)] py-2.5 text-[14px] leading-[1.35] text-[var(--ink)] md:text-[15px]"
                  >
                    <Check
                      aria-hidden="true"
                      className="mt-px h-4 w-4 flex-none text-[var(--secondary-text)]"
                      strokeWidth={2.2}
                    />
                    {i}
                  </li>
                ))}
              </ul>
            </div>

            {/* A garantia: o selo é o único amarelo da página. */}
            <div className="flex flex-col justify-center rounded-[24px] bg-[var(--ink)] p-6 text-[var(--bg)] md:p-8">
              <div className="flex items-center gap-4">
                <span
                  aria-hidden="true"
                  className="grid h-16 w-16 flex-none place-items-center rounded-full bg-[var(--highlight)] font-cabinet text-[36px] font-bold leading-none tracking-[-0.04em] text-[var(--highlight-ink)]"
                >
                  {diasGarantia}
                </span>
                <h3 className="text-[clamp(20px,2vw,24px)] font-bold leading-[1.15] tracking-[-0.02em] text-[var(--bg)]">
                  {diasGarantia} dias para conhecer na prática.
                </h3>
              </div>
              <p className="mt-4 text-[15px] leading-[1.6]">
                Crie seu catálogo, cadastre seus produtos e explore as funcionalidades.
              </p>
              <p className="mt-2 text-[15px] leading-[1.6]">
                Se a Pólia One não for a solução que você procura, solicite o reembolso integral
                dentro dos primeiros sete dias da contratação.
              </p>
              <p className="mt-4 border-t border-[var(--ink-soft)] pt-4 text-[14px] font-semibold">
                Pagamento seguro via Stripe.
              </p>
            </div>
          </div>
        </Secao>

        {/* 6 · OBJEÇÕES E FECHAMENTO */}
        <Secao fundo="surface" id="perguntas" className="scroll-mt-[88px]">
          <div className="grid grid-cols-1 gap-x-[clamp(32px,6vw,96px)] gap-y-6 lg:grid-cols-[4fr_7fr]">
            <h2 className={TITULO}>Perguntas frequentes</h2>
            <FaqLanding perguntas={c.perguntas} recolhido />
          </div>
        </Secao>

        <div ref={zonaFinal}>
          <Secao fundo="secondary">
            <h2 className="max-w-[20ch] text-[clamp(30px,4.4vw,58px)] font-bold leading-[1.04] tracking-[-0.03em] text-balance text-[var(--ink)]">
              Seu talento merece uma vitrine que nunca fecha.
            </h2>
            <p className="mt-5 max-w-[52ch] text-[18px] leading-[1.6] text-[var(--ink)]">
              Continue criando, produzindo e vendendo como você já faz. Deixe a Pólia One facilitar
              o caminho entre seus produtos e suas próximas clientes.
            </p>
            <p className="mt-4 max-w-[40ch] text-[18px] font-semibold leading-[1.4] text-[var(--ink)]">
              {REFORCO}
            </p>
            <div className="mt-6 flex max-sm:flex-col">
              <BotaoPrecos origem={origem} contexto="final" invertido>
                {CTA}
                <ArrowRight aria-hidden="true" className="h-4 w-4" strokeWidth={2} />
              </BotaoPrecos>
            </div>
            <p className="mt-4 text-[15px] leading-[1.6] text-[var(--ink)]">
              A partir de {precoBR(precoMensal)} no plano mensal. Sem comissão por venda.{" "}
              {diasGarantia} dias de garantia.
            </p>
            <p className="mt-8 border-t border-[var(--ink)] pt-5 text-[17px] leading-[1.5] text-[var(--ink)]">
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
        zonasSemBarra={[zonaPlanos, zonaFinal, zonaRodape]}
        botao={<BotaoPrecos origem={origem} contexto="barra_mobile" className="w-full" />}
      />
    </>
  );
}

/** Número e nome do passo, em cima de cada tela da compra. */
function PassoDaCompra({ numero, titulo }: { numero: number; titulo: string }) {
  return (
    <p className="mb-2.5 flex min-h-[44px] items-center gap-2.5 text-[15px] font-semibold leading-[1.2] text-[var(--ink)]">
      <span
        aria-hidden="true"
        className="grid h-7 w-7 flex-none place-items-center rounded-full bg-[var(--ink)] font-cabinet text-[14px] font-bold leading-none text-[var(--bg)]"
      >
        {numero}
      </span>
      {titulo}
    </p>
  );
}
