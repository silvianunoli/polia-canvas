import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from "react";
import { FOTOS_NICHOS } from "@/lib/nichosLanding";
import { Link } from "@tanstack/react-router";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowDown, Check, Clock, Minus, type LucideIcon } from "lucide-react";
import { PoliaWordmark } from "@/components/brand/PoliaLogo";
import { SeloDoBeneficio } from "@/components/planos/SeloDoBeneficio";
import { DIAS_GARANTIA, tiersPagos, vantagemDoAnual, type Beneficio } from "@/lib/planos";
import { precoBR } from "@/components/landing/preco";
import { BTN_CONTORNO, BTN_PRIMARIO, CONTAINER, Eyebrow } from "@/components/site/Editorial";
import { Reveal } from "@/components/site/Reveal";

/**
 * Blocos das landings de campanha (/landing-a e /landing-b, 06/10/2026).
 * Especificação: WIREFRAME-LANDINGS-POLIA-ONE.md, na raiz do workspace.
 *
 * As duas páginas usam os mesmos blocos e só mudam a copy. Tudo nos tokens do
 * .polia-v3; o botão é o canônico de lib/botoes.ts, o mesmo do resto do site.
 */

export type BuscaCadastro = {
  origem?: string;
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  utm_content?: string;
  utm_term?: string;
  /** Id do clique no anúncio do Meta: vai pro servidor no cadastro (API de Conversões). */
  fbclid?: string;
};

/* ───────────────────────────── botões ───────────────────────────── */

/**
 * Botão principal da campanha. Desde o fim do Grátis (PAY-57, 30/11/2026) não
 * existe conta sem plano pra criar: o botão leva pro formulário de pagamento do
 * /planos com o Vitrine (o plano de entrada) já escolhido, com a origem e as UTMs
 * junto até o Stripe. O fbclid fica de fora: o validateSearch do /planos não o conhece.
 */
export function BotaoCadastro({
  busca,
  contexto,
  children = "Quero começar pelo Vitrine",
  className = "",
  compacto = false,
  invertido = false,
  botaoRef,
}: {
  busca: BuscaCadastro;
  contexto: string;
  children?: ReactNode;
  className?: string;
  compacto?: boolean;
  /** Pra faixa turquesa: turquesa sobre turquesa some, então vira tinta. */
  invertido?: boolean;
  botaoRef?: RefObject<HTMLAnchorElement | null>;
}) {
  const base = invertido ? `${BTN_PRIMARIO} !bg-[var(--ink)] !text-[var(--bg)]` : BTN_PRIMARIO;
  const { fbclid: _fbclid, ...origem } = busca;
  return (
    <Link
      ref={botaoRef}
      to="/planos"
      search={{ ...origem, plano: "vitrine" }}
      hash="pagamento"
      data-track="plano_cta_clicado"
      data-track-props={JSON.stringify({
        plano: "Vitrine",
        contexto,
        landing: busca.origem ?? null,
      })}
      className={`${base} ${compacto ? "!min-h-[44px] !px-4 !py-2 !text-[14px]" : ""} ${className}`}
    >
      {children}
    </Link>
  );
}

/**
 * Ação secundária em texto: link sublinhado pra página dos planos. Com `plano`,
 * vai direto pro formulário de pagamento com ele escolhido.
 */
export function LinkCadastro({
  busca,
  contexto,
  plano,
  claro = false,
  children,
}: {
  busca: BuscaCadastro;
  contexto: string;
  plano?: "vitrine" | "premium" | "pro";
  /** Sobre fundo turquesa o texto de link some: vira tinta. */
  claro?: boolean;
  children: ReactNode;
}) {
  const { fbclid: _fbclid, ...origem } = busca;
  return (
    <Link
      to="/planos"
      search={plano ? { ...origem, plano } : origem}
      hash={plano ? "pagamento" : undefined}
      data-track="plano_cta_clicado"
      data-track-props={JSON.stringify({
        plano: plano ?? null,
        contexto,
        landing: busca.origem ?? null,
      })}
      className={`inline-flex min-h-[44px] items-center text-[16px] font-semibold underline decoration-1 underline-offset-4 hover:decoration-2 ${
        claro ? "text-[var(--ink)]" : "text-[var(--secondary-text)]"
      }`}
    >
      {children}
    </Link>
  );
}

/**
 * Botão das landings Premium (/premium-a e /premium-b, 15/10/2026): vai direto
 * pro formulário de pagamento do /planos com o Premium escolhido, levando a
 * origem e as UTMs até o Stripe, igual o "Quero o Premium" dos planos.
 */
export function BotaoPremium({
  busca,
  contexto,
  children = "Quero o Premium",
  className = "",
  compacto = false,
  invertido = false,
  botaoRef,
}: {
  busca: BuscaCadastro;
  contexto: string;
  children?: ReactNode;
  className?: string;
  compacto?: boolean;
  invertido?: boolean;
  botaoRef?: RefObject<HTMLAnchorElement | null>;
}) {
  const base = invertido ? `${BTN_PRIMARIO} !bg-[var(--ink)] !text-[var(--bg)]` : BTN_PRIMARIO;
  // fbclid não entra no /planos: o validateSearch de lá não conhece o campo.
  const { fbclid: _fbclid, ...origem } = busca;
  return (
    <Link
      ref={botaoRef}
      to="/planos"
      search={{ ...origem, plano: "premium" }}
      hash="pagamento"
      data-track="plano_cta_clicado"
      data-track-props={JSON.stringify({
        plano: "Premium",
        contexto,
        landing: busca.origem ?? null,
      })}
      className={`${base} ${compacto ? "!min-h-[44px] !px-4 !py-2 !text-[14px]" : ""} ${className}`}
    >
      {children}
    </Link>
  );
}

/**
 * Linha curta embaixo do botão de entrada: o preço do Vitrine (de tiersPagos, nunca
 * digitado) e a garantia. Função, não constante: o relógio do Worker não anda na
 * carga do módulo.
 */
export function microEntrada(agora: number = Date.now()): string {
  const { vitrine } = tiersPagos(agora);
  return `A partir de ${precoBR(vitrine.precoMensal)} por mês, com ${DIAS_GARANTIA} dias de garantia.`;
}

/* ───────────────────────────── estrutura ───────────────────────────── */

/** Topo de campanha: logo e um botão. Sem menu, pra não abrir saída. */
export function HeaderCampanha({
  busca,
  premium = false,
  botao,
  baixoNoCelular = false,
}: {
  busca: BuscaCadastro;
  /** Landings Premium: o botão do topo vende o Premium em vez do cadastro. */
  premium?: boolean;
  /** Botão próprio da landing, no lugar do de cadastro (ex.: /vitrine-online desce pros preços). */
  botao?: ReactNode;
  /** 56px no celular em vez de 64px, pra sobrar primeira tela pro produto (/vitrine-online). */
  baixoNoCelular?: boolean;
}) {
  return (
    <header className="z-30 border-b border-[var(--line)] bg-[var(--bg)] md:sticky md:top-0">
      <a href="#conteudo" className="skip-link">
        Pular para o conteúdo
      </a>
      <div
        className={`${CONTAINER} flex items-center justify-between gap-4 ${
          baixoNoCelular ? "h-14 md:h-16" : "h-16"
        }`}
      >
        {/* 44px de altura: o logo sozinho tem 24px, abaixo do piso de toque do projeto. */}
        <Link
          to="/"
          aria-label="Pólia One, página inicial"
          className="inline-flex min-h-[44px] items-center"
        >
          <PoliaWordmark className="h-6 w-auto" />
        </Link>
        {botao ??
          (premium ? (
            <BotaoPremium busca={busca} contexto="header" compacto />
          ) : (
            <BotaoCadastro busca={busca} contexto="header" compacto />
          ))}
      </div>
    </header>
  );
}

/**
 * Barra fixa só no celular. Aparece quando o botão do hero sai da tela e some
 * de novo nos Planos e no CTA final, pra nunca ter dois botões iguais à vista.
 */
export function BarraCtaMobile({
  busca,
  heroCta,
  zonasSemBarra,
  premium = false,
  botao,
}: {
  busca: BuscaCadastro;
  heroCta: RefObject<HTMLElement | null>;
  zonasSemBarra: RefObject<HTMLElement | null>[];
  premium?: boolean;
  /** Botão próprio da landing, no lugar do de cadastro. */
  botao?: ReactNode;
}) {
  const [heroVisivel, setHeroVisivel] = useState(true);
  const [zonasVisiveis, setZonasVisiveis] = useState(0);

  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const alvoHero = heroCta.current;
    const obsHero = new IntersectionObserver(([e]) => setHeroVisivel(e.isIntersecting));
    if (alvoHero) obsHero.observe(alvoHero);

    const visiveis = new Set<Element>();
    const obsZonas = new IntersectionObserver((entradas) => {
      for (const e of entradas) {
        if (e.isIntersecting) visiveis.add(e.target);
        else visiveis.delete(e.target);
      }
      setZonasVisiveis(visiveis.size);
    });
    for (const z of zonasSemBarra) if (z.current) obsZonas.observe(z.current);

    return () => {
      obsHero.disconnect();
      obsZonas.disconnect();
    };
    // As refs são estáveis; observar uma vez basta.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const visivel = !heroVisivel && zonasVisiveis === 0;

  return (
    // inert (e não só aria-hidden): escondida, a barra sai da ordem do teclado.
    // O padding de baixo respeita a área do indicador de início do iPhone.
    <div
      inert={!visivel}
      className={`fixed inset-x-0 bottom-0 z-40 border-t border-[var(--line)] bg-[var(--bg)] px-4 pb-[calc(12px+env(safe-area-inset-bottom))] pt-3 transition-transform duration-200 ease-out motion-reduce:transition-none md:hidden ${
        visivel ? "translate-y-0" : "pointer-events-none translate-y-full"
      }`}
    >
      {botao ??
        (premium ? (
          <BotaoPremium busca={busca} contexto="barra_mobile" className="w-full" />
        ) : (
          <BotaoCadastro busca={busca} contexto="barra_mobile" className="w-full" />
        ))}
    </div>
  );
}

/** Seção com fundo de token e padding da escala. */
export function Secao({
  children,
  fundo = "bg",
  respiro = false,
  id,
  secaoRef,
  className = "",
}: {
  children: ReactNode;
  fundo?: "bg" | "surface" | "surface-pink" | "secondary-light" | "secondary";
  respiro?: boolean;
  id?: string;
  secaoRef?: RefObject<HTMLElement | null>;
  className?: string;
}) {
  const cor = {
    bg: "bg-[var(--bg)]",
    surface: "bg-[var(--surface)]",
    "surface-pink": "bg-[var(--surface-pink)]",
    "secondary-light": "bg-[var(--secondary-light)]",
    secondary: "bg-[var(--secondary)]",
  }[fundo];
  const pad = respiro ? "py-[clamp(96px,10vw,128px)]" : "py-[clamp(64px,8vw,96px)]";
  return (
    <section ref={secaoRef} id={id} className={`${cor} ${pad} ${className}`}>
      <div className={CONTAINER}>{children}</div>
    </section>
  );
}

/* ───────────────────────────── texto ───────────────────────────── */

export const H2 =
  "text-[clamp(26px,2.6vw,38px)] font-bold leading-[1.12] tracking-[-0.02em] text-balance text-[var(--ink)]";
export const CORPO =
  "max-w-[62ch] text-[17px] leading-[1.7] text-[var(--ink-soft)] max-md:text-[16px]";

export function Rotulo({ children }: { children: ReactNode }) {
  return <Eyebrow>{children}</Eyebrow>;
}

/** Frase-âncora da seção: Fraunces itálico, o único uso dela na página. */
export function FraseAncora({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <p
      className={`font-fraunces max-w-[40ch] text-[clamp(19px,1.8vw,22px)] italic leading-[1.45] text-[var(--ink)] ${className}`}
    >
      {children}
    </p>
  );
}

/**
 * Linha-ponte no pé da seção (COPY-39, 27/10/2026): abre a próxima, pra nenhuma
 * seção terminar fechada. Sempre igual (seta e frase em negrito), pra a leitora
 * aprender o padrão e seguir descendo.
 */
export function Ponte({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <p
      className={`mt-12 flex max-w-[56ch] items-start gap-3 text-[18px] font-semibold leading-[1.5] text-[var(--ink)] max-md:text-[17px] ${className}`}
    >
      <ArrowDown
        aria-hidden="true"
        className="mt-[3px] h-5 w-5 flex-none text-[var(--secondary-text)]"
        strokeWidth={2}
      />
      <span>{children}</span>
    </p>
  );
}

/** Fala real da pesquisa, em Anzylna, como nota escrita à mão. */
export function NotaPesquisa({
  texto,
  fundo = "surface",
  className = "",
}: {
  texto: string;
  fundo?: "surface" | "branco";
  className?: string;
}) {
  return (
    <figure
      className={`rounded-xl border border-[var(--line)] p-6 ${
        fundo === "branco" ? "bg-white" : "bg-[var(--surface)]"
      } ${className}`}
    >
      <blockquote
        className="font-anzylna leading-[1.35] text-[var(--ink)]"
        style={{ "--anzylna-size": "25px" } as CSSProperties}
      >
        {texto}
      </blockquote>
      <figcaption className="mt-3 text-[13px] text-[var(--muted)]">
        Resposta anônima da pesquisa da Pólia
      </figcaption>
    </figure>
  );
}

/** Número de pesquisa como imagem tipográfica. */
export function NumeroProva({
  numero,
  texto,
  tamanho = "grande",
}: {
  numero: string;
  texto: string;
  tamanho?: "grande" | "medio";
}) {
  return (
    <div>
      <p
        className={`font-cabinet font-bold leading-none tracking-[-0.03em] text-[var(--ink)] ${
          tamanho === "grande" ? "text-[clamp(56px,7vw,88px)]" : "text-[clamp(44px,4.6vw,56px)]"
        }`}
      >
        {numero}
      </p>
      <p className="mt-3 max-w-[26ch] text-[16px] leading-[1.5] text-[var(--ink-soft)]">{texto}</p>
    </div>
  );
}

export function FontePesquisa({ children }: { children: ReactNode }) {
  return <p className="mt-6 text-[13px] leading-[1.5] text-[var(--muted)]">{children}</p>;
}

/* ───────────────────────────── foto ───────────────────────────── */

/**
 * Fotos que já existem em /marketing/landing/ (<nome>-640.webp, -1080.webp e
 * .jpg). Foto fora desta lista nem é pedida ao servidor: vira bloco liso na
 * proporção certa, sem 404 no tráfego pago. Ao subir uma foto nova, incluir o
 * nome aqui (lista em PROMPTS-FOTOS-LANDINGS.md, na raiz do workspace).
 */
const FOTOS_DISPONIVEIS = new Set<string>([
  "hero-orcamento-celular",
  "problema-caderno-contas",
  "mecanismo-maos-aquarela",
  "praquem-bancada-pedidos",
  "ctafinal-celular-pedido",
  "a-cena-encomenda-lembrancinhas",
  "quemfez-sil-retrato",
  "quemfez-sil-ceu-azul",
  // Topo da /landing-b por nicho (ver src/lib/nichosLanding.ts).
  ...FOTOS_NICHOS,
]);

export function FotoLanding({
  nome,
  alt,
  proporcao,
  prioridade = false,
  largura = 1080,
  className = "",
  borda = false,
}: {
  nome: string;
  alt: string;
  proporcao: "4/5" | "3/2" | "1/1" | "21/9";
  prioridade?: boolean;
  largura?: 1080 | 2100;
  className?: string;
  borda?: boolean;
}) {
  const [falhou, setFalhou] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);
  const base = `/marketing/landing/${nome}`;
  const aspecto = {
    "4/5": "aspect-[4/5]",
    "3/2": "aspect-[3/2]",
    "1/1": "aspect-square",
    "21/9": "aspect-[16/9] md:aspect-[21/9]",
  }[proporcao];
  // Fundo pêssego sempre na moldura: é o que aparece enquanto a foto carrega.
  const moldura = `${aspecto} w-full overflow-hidden rounded-xl bg-[var(--surface-pink)] ${
    borda ? "border border-[var(--ink)]" : ""
  } ${className}`;

  // Com SSR, um 404 pode acontecer antes da hidratação, quando o onError do
  // React ainda não existe. Na montagem, confere se a imagem já falhou.
  useEffect(() => {
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth === 0) setFalhou(true);
  }, []);

  if (falhou || !FOTOS_DISPONIVEIS.has(nome)) {
    // O alt descreve uma foto que ainda não existe: o bloco fica fora do leitor de tela.
    return (
      <div aria-hidden="true" className={`${moldura} grid place-items-center`}>
        {import.meta.env.DEV && (
          <span className="px-4 text-center text-[12px] text-[var(--ink-soft)]">{nome}.jpg</span>
        )}
      </div>
    );
  }

  const srcSet =
    largura === 2100
      ? `${base}-640.webp 640w, ${base}-1080.webp 1080w, ${base}-2100.webp 2100w`
      : `${base}-640.webp 640w, ${base}-1080.webp 1080w`;

  return (
    <div className={moldura}>
      <picture>
        <source type="image/webp" srcSet={srcSet} sizes="(min-width: 768px) 50vw, 100vw" />
        <img
          ref={imgRef}
          src={`${base}.jpg`}
          alt={alt}
          className="h-full w-full object-cover"
          loading={prioridade ? "eager" : "lazy"}
          decoding="async"
          {...(prioridade ? { fetchPriority: "high" as const } : {})}
          onError={() => setFalhou(true)}
        />
      </picture>
    </div>
  );
}

/**
 * Quem fez: a Sil, em primeira pessoa, como prova enquanto não tem depoimento.
 * O mesmo bloco na home e na /vitrine-online, pra o texto dela não divergir.
 * Sem link pro /sobre (pedido da Sil, 03/11/2026): a cliente não sai da página.
 */
export function QuemFez() {
  return (
    <Secao fundo="surface-pink">
      <div className="grid grid-cols-1 items-center gap-[clamp(32px,5vw,64px)] md:grid-cols-[5fr_6fr]">
        <figure>
          <FotoLanding
            nome="quemfez-sil-ceu-azul"
            alt="Sil, fundadora da Pólia, de óculos escuros e conjunto claro, sentada num muro de concreto sob o céu azul, com uma esfera branca flutuando acima dela."
            proporcao="4/5"
          />
          {/* --ink-soft: o --muted reprova AA sobre o --surface-pink (DESIGN.md, §11). */}
          <figcaption className="mt-3 text-[13px] text-[var(--ink-soft)]">
            Sil, fundadora da Pólia
          </figcaption>
        </figure>
        <div>
          <Rotulo>Quem fez</Rotulo>
          <h2 className={`mt-4 ${H2}`}>Meu negócio vendia bem. Eu só não sabia quanto lucrava.</h2>
          <p className={`mt-6 ${CORPO}`}>
            Sou a Sil. Foram{" "}
            <b className="font-semibold text-[var(--ink)]">14 anos de e-commerce</b>, 8 deles no meu
            próprio negócio, e projetos com marcas como C&amp;A, Allied, ArcelorMittal e Bradesco.
            Depois vieram as consultorias com empreendedoras que viviam a mesma conta que eu vivia.
          </p>
          <p className={`mt-4 ${CORPO}`}>
            A Pólia One é o sistema que eu queria ter tido quando a minha marca cresceu. Eu construo
            a Pólia usando a Pólia.
          </p>
        </div>
      </div>
    </Secao>
  );
}

/* ───────────────────────────── listas ───────────────────────────── */

export type ItemLista = {
  icone: LucideIcon;
  titulo: string;
  texto: string;
  planos?: Array<"Vitrine" | "Premium" | "Pro">;
};

const TOM_PLANO: Record<string, string> = {
  Vitrine: "bg-[var(--bg)] border border-[var(--line)]",
  Premium: "bg-[var(--secondary-light)]",
  Pro: "bg-[var(--accent)]",
};

export function EtiquetaPlano({ nome }: { nome: string }) {
  return (
    <span
      className={`font-accent inline-block rounded-full px-2.5 py-1 text-[11px] font-bold uppercase leading-none tracking-[0.06em] text-[var(--ink)] ${
        TOM_PLANO[nome] ?? ""
      }`}
    >
      {nome}
    </span>
  );
}

function IconeQuadrado({ icone: Icone }: { icone: LucideIcon }) {
  return (
    <span className="grid h-10 w-10 flex-none place-items-center rounded-md bg-[var(--surface-pink)]">
      <Icone aria-hidden="true" className="h-6 w-6 text-[var(--ink)]" strokeWidth={1.5} />
    </span>
  );
}

/** Lista editorial com ícone, linha de 1px entre itens. Nunca 3 cards iguais. */
export function ListaEditorial({ itens, colunas = 1 }: { itens: ItemLista[]; colunas?: 1 | 2 }) {
  return (
    <ul
      className={`grid list-none grid-cols-1 gap-x-[clamp(32px,4vw,64px)] ${
        colunas === 2 ? "md:grid-cols-2" : ""
      }`}
    >
      {itens.map((item, i) => (
        <li key={item.titulo} className="border-t border-[var(--line)] py-6">
          <Reveal delay={i * 0.08}>
            <div className="flex items-start gap-4">
              <IconeQuadrado icone={item.icone} />
              <div className="min-w-0">
                <p className="text-[17px] leading-[1.6] text-[var(--ink-soft)]">
                  <b className="font-semibold text-[var(--ink)]">{item.titulo}</b> {item.texto}
                </p>
                {item.planos && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {item.planos.map((p) => (
                      <EtiquetaPlano key={p} nome={p} />
                    ))}
                  </div>
                )}
              </div>
            </div>
          </Reveal>
        </li>
      ))}
    </ul>
  );
}

/** Pra quem é / talvez não seja: check e traço, sem cards. */
export function ParaQuem({ sim, nao }: { sim: string[]; nao: string[] }) {
  return (
    <div className="grid grid-cols-1 gap-[clamp(48px,5vw,64px)] md:grid-cols-[7fr_5fr]">
      <ul className="flex list-none flex-col gap-4">
        {sim.map((s) => (
          <li
            key={s}
            className="flex items-start gap-3 text-[17px] leading-[1.55] text-[var(--ink)]"
          >
            <Check aria-hidden="true" className="mt-1 h-5 w-5 flex-none" strokeWidth={1.75} />
            {s}
          </li>
        ))}
      </ul>
      <div>
        <h3 className="text-[20px] font-bold tracking-[-0.02em] text-[var(--ink)]">
          Talvez não seja pra você se:
        </h3>
        <ul className="mt-4 flex list-none flex-col gap-3">
          {nao.map((n) => (
            <li
              key={n}
              className="flex items-start gap-3 text-[16px] leading-[1.55] text-[var(--ink-soft)]"
            >
              <Minus aria-hidden="true" className="mt-1 h-5 w-5 flex-none" strokeWidth={1.75} />
              {n}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/* ───────────────────────────── como funciona ───────────────────────────── */

export type Passo = {
  /** Número grande do passo; vazio quando os itens não são sequência (oferta Premium). */
  n?: string;
  titulo: string;
  texto: ReactNode;
  /** Linha curta abaixo do texto, em etiqueta ("No lugar da planilha perdida"). */
  nota?: string;
  mock: ReactNode;
};

/**
 * Passos à esquerda; no desktop, o mock do passo em foco fica parado à direita
 * e troca com fade quando outro passo chega ao meio da tela. No celular, cada
 * passo vem seguido do seu mock, sem nada grudado.
 */
export function ComoFuncionaPassos({
  passos,
  fundoAtivo = "surface",
}: {
  passos: Passo[];
  /**
   * Cor do passo em foco no desktop. "branco" pra seção de fundo --surface, onde
   * o destaque padrão some por ser da mesma cor (a /premium).
   */
  fundoAtivo?: "surface" | "branco";
}) {
  const [ativo, setAtivo] = useState(0);
  const refs = useRef<(HTMLLIElement | null)[]>([]);

  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const obs = new IntersectionObserver(
      (entradas) => {
        for (const e of entradas) {
          if (e.isIntersecting) setAtivo(Number((e.target as HTMLElement).dataset.indice));
        }
      },
      { rootMargin: "-45% 0px -45% 0px" },
    );
    for (const el of refs.current) if (el) obs.observe(el);
    return () => obs.disconnect();
  }, []);

  return (
    <div className="grid grid-cols-1 gap-[clamp(32px,5vw,64px)] md:grid-cols-[5fr_6fr]">
      <ol className="flex list-none flex-col">
        {passos.map((p, i) => (
          <li
            key={p.titulo}
            ref={(el) => {
              refs.current[i] = el;
            }}
            data-indice={i}
            className="border-t border-[var(--line)] py-8 md:min-h-[38vh]"
          >
            <div
              className={`transition-colors duration-200 md:rounded-xl md:p-6 ${
                ativo === i
                  ? fundoAtivo === "branco"
                    ? "md:bg-white"
                    : "md:bg-[var(--surface)]"
                  : ""
              }`}
            >
              {p.n && (
                <p className="mb-3 font-cabinet text-[40px] font-bold leading-none tracking-[-0.02em] text-[var(--ink)]">
                  {p.n}
                </p>
              )}
              <h3 className=" text-[20px] font-bold tracking-[-0.02em] text-[var(--ink)]">
                {p.titulo}
              </h3>
              <p
                className={`mt-2 max-w-[44ch] text-[17px] leading-[1.65] text-[var(--ink-soft)] transition-colors duration-200 ${
                  ativo === i ? "md:text-[var(--ink)]" : ""
                }`}
              >
                {p.texto}
              </p>
              {p.nota && (
                <p className="mt-3 inline-block rounded-full bg-[var(--surface-pink)] px-3 py-1 text-[13px] text-[var(--ink-soft)]">
                  {p.nota}
                </p>
              )}
            </div>
            <div className="mt-6 md:hidden">{p.mock}</div>
          </li>
        ))}
      </ol>
      <div className="hidden md:block">
        <div className="sticky top-[112px]">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={ativo}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1, transition: { duration: 0.2 } }}
              exit={{ opacity: 0, transition: { duration: 0.15 } }}
            >
              {passos[ativo]?.mock}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}

/* ───────────────────────────── planos ───────────────────────────── */

export type PlanoLanding = {
  nome: "Vitrine" | "Premium" | "Pro";
  praQuem: string;
  mensal: string;
  anual?: string;
  /** Linha de abertura ("Tudo do Vitrine, mais:"), sem ícone. */
  base?: string;
  /** Vem de src/lib/planos.ts, a mesma lista de /planos e /assinar. */
  itens: Beneficio[];
  /** id do item que a página inteira prometeu, em destaque no card. */
  itemForte?: string;
  etiqueta?: string;
};

/** Nome visível do plano → valor do ?plano= do /planos. */
const TIER_DO_NOME: Record<PlanoLanding["nome"], "vitrine" | "controle" | "projete"> = {
  Vitrine: "vitrine",
  Premium: "controle",
  Pro: "projete",
};

const PLANO_NA_URL: Record<PlanoLanding["nome"], "vitrine" | "premium" | "pro"> = {
  Vitrine: "vitrine",
  Premium: "premium",
  Pro: "pro",
};

/** Linha da garantia (PAY-57): vale pra todo plano, mensal ou anual. */
export const LINHA_GARANTIA = `${DIAS_GARANTIA} dias de garantia: cancelou nesse prazo, a Pólia devolve o valor inteiro.`;

export function PlanosLanding({
  planos,
  busca,
  micro = LINHA_GARANTIA,
  foco = "vitrine",
}: {
  planos: PlanoLanding[];
  busca: BuscaCadastro;
  /** Linha curta embaixo dos cards. */
  micro?: string;
  /**
   * Qual card ganha o botão cheio. "vitrine" nas landings de entrada, "premium"
   * nas landings Premium, pra página não vender tudo com o mesmo peso.
   */
  foco?: "vitrine" | "premium";
}) {
  const [anual, setAnual] = useState(false);
  // fbclid não entra no /planos: o validateSearch de lá não conhece o campo.
  const { fbclid: _fbclid, ...origem } = busca;
  return (
    <div>
      <div
        role="group"
        aria-label="Ciclo de cobrança"
        className="mb-6 inline-flex rounded-xl border border-[var(--line)] bg-white p-1"
      >
        {[
          { v: false, t: "Mensal" },
          { v: true, t: "Anual" },
        ].map((o) => (
          <button
            key={o.t}
            type="button"
            aria-pressed={anual === o.v}
            onClick={() => setAnual(o.v)}
            className={`min-h-[44px] rounded-md px-4 text-[14px] font-semibold transition-colors duration-150 ${
              anual === o.v
                ? "bg-[var(--ink)] text-[var(--bg)]"
                : "text-[var(--ink-soft)] hover:bg-[var(--bg)]"
            }`}
          >
            {o.t}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
        {planos.map((p) => {
          const preco = anual && p.anual ? p.anual : p.mensal;
          const ciclo = anual && p.anual ? "por ano" : "por mês";
          const cheio = foco === "premium" ? p.nome === "Premium" : p.nome === "Vitrine";
          return (
            <article
              key={p.nome}
              className={`flex flex-col rounded-xl bg-white p-8 ${
                p.nome === "Premium"
                  ? "border-2 border-[var(--secondary)]"
                  : "border border-[var(--line)]"
              }`}
            >
              {p.etiqueta && (
                <span className="font-accent mb-4 self-start rounded-full bg-[var(--secondary-light)] px-2.5 py-1 text-[11px] font-bold uppercase leading-none tracking-[0.06em] text-[var(--ink)]">
                  {p.etiqueta}
                </span>
              )}
              <h3 className="text-[22px] font-bold tracking-[-0.02em] text-[var(--ink)]">
                {p.nome}
              </h3>
              <p aria-live="polite" className="mt-4 flex items-baseline gap-2">
                <span className="font-cabinet text-[40px] font-bold leading-none tracking-[-0.02em] text-[var(--ink)]">
                  {preco}
                </span>
                <span className="text-[15px] text-[var(--ink-soft)]">{ciclo}</span>
              </p>
              {anual && p.anual && (
                <p className="mt-1 text-[13px] text-[var(--muted)]">
                  {vantagemDoAnual(tiersPagos()[TIER_DO_NOME[p.nome]])}
                </p>
              )}
              <p className="mt-4 text-[16px] font-semibold leading-[1.45] text-[var(--ink)]">
                {p.praQuem}
              </p>
              {p.base && (
                <p className="mt-5 text-[15px] font-semibold leading-[1.5] text-[var(--ink)]">
                  {p.base}
                </p>
              )}
              <ul className={`${p.base ? "mt-3" : "mt-5"} flex flex-1 list-none flex-col gap-3`}>
                {p.itens.map((item) => {
                  const Icone = item.emBreve ? Clock : Check;
                  return (
                    <li
                      key={item.id}
                      className={`flex items-start gap-2.5 text-[15px] leading-[1.5] ${
                        item.emBreve
                          ? "text-[var(--muted)]"
                          : p.itemForte === item.id
                            ? "font-semibold text-[var(--ink)]"
                            : "text-[var(--ink-soft)]"
                      }`}
                    >
                      <Icone
                        aria-hidden="true"
                        className="mt-0.5 h-4 w-4 flex-none"
                        strokeWidth={2}
                      />
                      <span>
                        {item.texto}
                        <SeloDoBeneficio beneficio={item} />
                      </span>
                    </li>
                  );
                })}
              </ul>
              <div className="mt-8">
                <Link
                  to="/planos"
                  // A origem e as UTMs seguem até o Stripe: sem isso não dá pra
                  // saber qual landing vendeu.
                  search={{
                    ...origem,
                    plano: PLANO_NA_URL[p.nome],
                    ...(anual ? { ciclo: "anual" as const } : {}),
                  }}
                  // Direto pro formulário de pagamento (section#pagamento em
                  // src/routes/planos.tsx): o plano já vem escolhido pela URL,
                  // cair no topo obrigava a escolher de novo.
                  hash="pagamento"
                  data-track="plano_cta_clicado"
                  data-track-props={JSON.stringify({
                    plano: p.nome,
                    landing: busca.origem ?? null,
                  })}
                  className={`${cheio ? BTN_PRIMARIO : BTN_CONTORNO} w-full`}
                >
                  {`Quero o ${p.nome}`}
                </Link>
              </div>
            </article>
          );
        })}
      </div>
      {micro && <p className="mt-6 text-[14px] text-[var(--ink-soft)]">{micro}</p>}
    </div>
  );
}

/* ───────────────────────────── FAQ ───────────────────────────── */

/** `details` nativo: abre sem JS e já é acessível pelo teclado. */
export function FaqLanding({
  perguntas,
  recolhido = false,
}: {
  perguntas: { pergunta: string; resposta: string }[];
  /** Todas fechadas. Sem isso, a primeira já vem aberta. */
  recolhido?: boolean;
}) {
  return (
    <div className="max-w-[760px] border-t border-[var(--line)]">
      {perguntas.map((p, i) => (
        <details
          key={p.pergunta}
          className="group border-b border-[var(--line)]"
          open={!recolhido && i === 0}
        >
          <summary className="flex min-h-[48px] cursor-pointer list-none items-center justify-between gap-4 py-5 text-[18px] font-semibold tracking-[-0.01em] text-[var(--ink)] [&::-webkit-details-marker]:hidden">
            {p.pergunta}
            <span
              aria-hidden="true"
              className="grid h-7 w-7 flex-none place-items-center rounded-full border border-[var(--line)] text-[16px] text-[var(--ink-soft)] transition-transform duration-200 group-open:rotate-45 group-open:border-[var(--secondary)] group-open:bg-[var(--secondary)] group-open:text-[var(--secondary-ink)]"
            >
              +
            </span>
          </summary>
          <p className="max-w-[62ch] pb-6 text-[17px] leading-[1.7] text-[var(--ink-soft)]">
            {p.resposta}
          </p>
        </details>
      ))}
    </div>
  );
}
