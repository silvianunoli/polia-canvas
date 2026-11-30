import { createFileRoute, Link } from "@tanstack/react-router";
import { linkCanonico } from "@/lib/seo";
import { jsonLdFaq, tagJsonLd } from "@/lib/jsonld";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  PlayCircle,
  User,
  KanbanSquare,
  Users,
  Wallet,
  CreditCard,
  Mail,
  Clock,
  HelpCircle,
} from "lucide-react";
import { z } from "zod";
import { toastErro } from "@/lib/toast";
import { enviarContato } from "@/lib/contato.functions";
import { track } from "@/lib/analytics";
import { useTurnstile } from "@/hooks/useTurnstile";
import { TurnstileWidget } from "@/components/TurnstileWidget";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";
import { mascararTelefone } from "@/lib/telefone";
import { FieldError } from "@/components/ui/FieldError";
import { Reveal, RevealGroup, RevealItem } from "@/components/site/Reveal";
import { CONTAINER, SECAO, BTN_PRIMARIO, BTN_CONTORNO, Eyebrow } from "@/components/site/Editorial";

export const Route = createFileRoute("/ajuda")({
  head: () => ({
    meta: [
      { title: "Central de ajuda · Pólia" },
      {
        name: "description",
        content:
          "Central de ajuda da Pólia. Respostas curtas e diretas, e um canal pra falar com a Pólia.",
      },
      { property: "og:title", content: "Ajuda · Pólia" },
      { property: "og:description", content: "Travou em alguma coisa? A Pólia explica." },
    ],
    links: [linkCanonico("/ajuda")],
    // Gerado a partir do mesmo array `CATEGORIAS` que renderiza a UI logo
    // abaixo — nunca copiado à mão, pelo mesmo motivo do FAQ da home.
    scripts: [
      tagJsonLd(
        jsonLdFaq(
          CATEGORIAS.flatMap((categoria) =>
            categoria.itens.map(({ pergunta, resposta }) => ({ pergunta, resposta })),
          ),
        ),
      ),
    ],
  }),
  component: AjudaPage,
});

const CATEGORIAS = [
  {
    icon: PlayCircle,
    titulo: "Começando na Pólia",
    itens: [
      // O Planejamento saiu da Pólia One em 31/10/2026: o começo são os
      // Primeiros passos do Painel (preço, pedido e pedido entregue).
      {
        pergunta: "Por onde começar",
        resposta:
          "Pelos Primeiros passos, no topo do Painel: calcular o primeiro preço na Calculadora, lançar o primeiro pedido no quadro de Pedidos e marcar um pedido como entregue. O cartão do pedido mostra quanto ele lucrou.",
      },
      {
        pergunta: "O que fazer no primeiro dia",
        resposta:
          "Calcular o preço de um produto ou serviço. Leva uns 3 minutos, e a Pólia One guarda esse preço no catálogo sozinha, com o custo. Com ele guardado, o primeiro pedido já entra no quadro mostrando quanto lucra.",
      },
      {
        pergunta: "Usando a Pólia no celular",
        resposta:
          "A Pólia funciona direto no navegador do celular, sem precisar instalar nada. A tela se ajusta ao tamanho, e o que começa no computador continua de onde parou no celular.",
      },
    ],
  },
  {
    icon: User,
    titulo: "Sua marca",
    itens: [
      {
        pergunta: "Mudar o nome da marca",
        resposta:
          "Em Configurações, na parte Seu negócio. O nome aparece no menu e no orçamento que vai pra cliente.",
      },
      {
        pergunta: "Colocar o logo e a cor da marca",
        resposta:
          "Em Configurações, na parte Logo e cor. Os dois vão no topo do orçamento que a cliente abre pelo link e na Vitrine online.",
      },
      {
        pergunta: "Mudar o que vendo depois",
        resposta:
          "Em Produtos, cada produto pode ser editado quando quiser. Pra refazer o preço com um custo novo, a Calculadora abre o produto com a conta que ficou guardada.",
      },
    ],
  },
  {
    icon: KanbanSquare,
    // O Planner saiu das usuárias em 28/10/2026; o quadro de Pedidos é a rotina.
    titulo: "Pedidos e rotina",
    itens: [
      {
        pergunta: "Anotar um pedido",
        resposta:
          'Em Pedidos, clique em "Novo pedido": escolha a cliente, o produto do catálogo, a quantidade e o dia da entrega, e diga se já pagou.',
      },
      {
        pergunta: "Acompanhar o que sai na semana",
        resposta:
          "Arraste o cartão de A fazer até Entregue, ou use a seta dele. No topo do quadro e no Painel aparecem as entregas de hoje, as de amanhã e as atrasadas.",
      },
      {
        pergunta: "Lançar o pagamento na entrega",
        resposta:
          'Quando um pedido não pago chega em Entregue, o cartão pergunta "O dinheiro já entrou?". Um clique em "Sim, lançar no Financeiro" lança o valor.',
      },
    ],
  },
  {
    icon: Users,
    titulo: "Clientes",
    itens: [
      {
        pergunta: "Adicionar um cliente",
        resposta:
          "Clientes é do plano Premium. No módulo, clique em adicionar cliente e preencha o contato, o produto ou serviço pedido, o valor e o status do pedido.",
      },
      {
        pergunta: "Acompanhar os pedidos",
        resposta:
          "No plano Premium, a lista de Clientes mostra onde cada cliente está. Antes do pedido: Primeiro contato, Orçamento enviado ou Pensando. No pedido: Em espera, Em produção, Atrasado ou Entregue. Depois da entrega: Pós-venda. Dá pra ver de relance quem ainda está decidindo, o que está parado e o que já foi entregue.",
      },
      {
        pergunta: "Exportar a minha lista",
        resposta:
          "No módulo Clientes, do plano Premium, o botão Exportar CSV baixa a lista completa em planilha, pra quem precisa levar esse dado pra outro lugar.",
      },
    ],
  },
  {
    icon: Wallet,
    titulo: "Dinheiro e resultados",
    itens: [
      {
        pergunta: "Registrar uma venda",
        resposta:
          "No plano Vitrine, a venda entra pelo Painel, em registrar entrada: uma linha por venda. No Premium, dá pra lançar direto no Financeiro. E o pedido que chega em Entregue no quadro de Pedidos lança o valor com um clique, sem digitar de novo.",
      },
      {
        pergunta: "Entender o resumo do mês",
        resposta:
          "No plano Vitrine, o Painel mostra o que entrou e o que saiu no mês. No Premium, o Financeiro mostra entradas, saídas e quanto lucrou, com uma régua que compara o mês atual com a Meta do mês.",
      },
      {
        pergunta: "De onde vêm esses valores",
        resposta:
          "Do que foi registrado. Cada entrada e saída do Painel e do Financeiro é lançada à mão ou vem de um pedido ou de uma venda registrada. A Meta do mês vem de Metas. Nada ali é estimativa solta.",
      },
    ],
  },
  {
    icon: CreditCard,
    titulo: "Conta e assinatura",
    itens: [
      {
        pergunta: "Trocar de e-mail ou senha",
        resposta:
          "Em Configurações, na sua conta, tem a opção de trocar e-mail e senha a qualquer momento.",
      },
      {
        pergunta: "Como cancelar",
        resposta:
          "Também em Configurações, num clique. Nos 7 primeiros dias da assinatura, o cancelamento encerra o plano na hora e a Pólia devolve o valor inteiro. Depois disso, o acesso continua até o fim do período já pago, e então a conta fica parada até uma nova assinatura, sem apagar nada do que a marca guardou.",
      },
      {
        pergunta: "Garantia de 7 dias",
        resposta:
          "Todo plano, mensal ou anual, tem 7 dias de garantia contados da assinatura. Cancelou em Configurações nesse prazo, a Pólia devolve o valor inteiro, sem pedir justificativa, pelo mesmo meio de pagamento. O prazo conta da primeira assinatura: a renovação e a troca de plano não abrem um prazo novo. Depois do cancelamento, a conta fica parada até uma nova assinatura, com tudo guardado.",
      },
      {
        pergunta: "Como funciona a cobrança",
        resposta:
          "Os três planos, Vitrine, Premium e Pro, são assinatura, no cartão (ou no Apple Pay, quando o aparelho tem). A cobrança é feita na hora de assinar e se repete todo mês ou todo ano, conforme o ciclo escolhido. No anual, o ano custa 10 mensalidades.",
      },
      {
        pergunta: "Conta sem plano",
        resposta:
          "A Pólia One não tem mais plano gratuito. Conta sem assinatura ativa fica parada: os dados continuam guardados, e abrem só Configurações, Ajuda, Chamados e a tela de assinar. Assinou de novo, tudo volta como estava.",
      },
    ],
  },
];

const ASSUNTOS = [
  "Dúvida sobre a Pólia",
  "Acesso e conta",
  "Preço e pagamento",
  "Tenho equipe e quero gerir por aqui",
  "Imprensa ou parceria",
  "Outra coisa",
];

const schema = z.object({
  nome: z.string().trim().min(2, "Falta o seu nome.").max(120),
  assunto: z.string().min(1, "Escolhe um assunto."),
  mensagem: z.string().trim().min(10, "Conta um pouco mais.").max(2000),
});

function validarEmail(v: string): string | undefined {
  const trimmed = v.trim();
  if (!trimmed) return "Falta o seu e-mail.";
  if (trimmed.length > 255) return "E-mail inválido. Confere o @.";
  return z.string().email().safeParse(trimmed).success
    ? undefined
    : "E-mail inválido. Confere o @.";
}

type Campo = "nome" | "email" | "assunto" | "mensagem";

function normalizar(s: string): string {
  return s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
}

/** Campo do formulário de contato: borda neutra vira borda de perigo no erro. */
function campoClasse(temErro: boolean): string {
  return `w-full rounded-xl border bg-white px-4 py-3 text-[15px] text-[var(--ink)] outline-none transition-colors ${
    temErro
      ? "border-[var(--danger)] focus:border-[var(--danger)]"
      : "border-[var(--line)] focus:border-[var(--secondary)]"
  }`;
}

const ROTULO = "mb-2 block text-[13px] font-semibold text-[var(--ink)]";

function AjudaPage() {
  const [busca, setBusca] = useState("");
  const buscaNormalizada = normalizar(busca.trim());
  const categoriasFiltradas =
    buscaNormalizada.length < 2
      ? CATEGORIAS
      : CATEGORIAS.map((cat) => ({
          ...cat,
          itens: cat.itens.filter(
            (item) =>
              normalizar(item.pergunta).includes(buscaNormalizada) ||
              normalizar(item.resposta).includes(buscaNormalizada),
          ),
        })).filter((cat) => cat.itens.length > 0);
  const totalResultados = categoriasFiltradas.reduce((acc, cat) => acc + cat.itens.length, 0);
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [telefone, setTelefone] = useState("");
  const [assunto, setAssunto] = useState("");
  const [mensagem, setMensagem] = useState("");
  const [errors, setErrors] = useState<Partial<Record<Campo, string>>>({});
  const [loading, setLoading] = useState(false);
  const [enviado, setEnviado] = useState(false);
  // Honeypot: campo invisível fora do fluxo de teclado. Humano nunca preenche; bot que
  // preenche tudo, sim. Se vier preenchido, finge sucesso e não insere nada.
  const [hp, setHp] = useState("");
  const reduceMotion = useReducedMotion();
  const turnstile = useTurnstile();
  const refs = {
    nome: useRef<HTMLInputElement>(null),
    email: useRef<HTMLInputElement>(null),
    assunto: useRef<HTMLSelectElement>(null),
    mensagem: useRef<HTMLTextAreaElement>(null),
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const assuntoParam = params.get("assunto");
    if (assuntoParam === "equipe") {
      setAssunto("Tenho equipe e quero gerir por aqui");
    } else if (assuntoParam?.startsWith("assinar-")) {
      setAssunto("Preço e pagamento");
    }
  }, []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    // Bot preencheu o honeypot: mostra "enviado" e descarta em silêncio, sem gravar.
    if (hp) {
      setEnviado(true);
      return;
    }
    const parsed = schema.safeParse({ nome, assunto, mensagem });
    const emailErro = validarEmail(email);
    if (!parsed.success || emailErro) {
      const fieldErrors: Partial<Record<Campo, string>> = {};
      const ordemCampos: Campo[] = ["nome", "email", "assunto", "mensagem"];
      if (!parsed.success) {
        for (const issue of parsed.error.issues) {
          fieldErrors[issue.path[0] as Campo] = issue.message;
        }
      }
      if (emailErro) fieldErrors.email = emailErro;
      setErrors(fieldErrors);
      const primeiroCampo = ordemCampos.find((c) => fieldErrors[c]);
      track("formulario_invalido", { pagina: "ajuda", campo: primeiroCampo });
      if (primeiroCampo) refs[primeiroCampo].current?.focus();
      return;
    }
    setErrors({});
    setLoading(true);
    try {
      // O Turnstile é validado no servidor (dentro de enviarContato). O token é
      // uso único, então aqui só checamos que existe — quem valida é o servidor.
      if (!turnstile.token) {
        toastErro("Confirma que não é um robô antes de enviar.");
        setLoading(false);
        return;
      }
      const resultado = await enviarContato({
        data: {
          nome: parsed.data.nome,
          email: email.trim(),
          telefone,
          assunto: parsed.data.assunto,
          mensagem: parsed.data.mensagem,
          turnstileToken: turnstile.token,
          hp,
        },
      });
      if (resultado.ok) {
        track("contato_enviado", { assunto: parsed.data.assunto });
        setEnviado(true);
      } else {
        track("contato_falhou", { motivo: "resultado_nao_ok" });
        turnstile.reset();
        toastErro("Não deu pra enviar agora. Tenta direto em oi@usepolia.com.br");
      }
    } catch {
      track("contato_falhou", { motivo: "excecao_client" });
      turnstile.reset();
      toastErro("Não deu pra enviar agora. Tenta direto em oi@usepolia.com.br");
    }
    setLoading(false);
  }

  return (
    <div className="polia-v3 min-h-screen bg-[var(--bg)] text-[var(--ink)]">
      <SiteHeader />

      <main id="conteudo">
        {/* HERO + BUSCA */}
        <section className="pb-[clamp(48px,6vw,72px)] pt-[clamp(48px,7vw,96px)]">
          <div className={CONTAINER}>
            <Reveal>
              <Eyebrow>Ajuda</Eyebrow>
              <h1 className="mt-4 max-w-[20ch] text-[clamp(2.4rem,5.4vw,4rem)] font-bold leading-[1.06] tracking-[-0.02em] text-balance">
                Travou em alguma coisa? A Pólia explica.
              </h1>
            </Reveal>
            <Reveal delay={0.1}>
              <p className="mt-6 max-w-[56ch] text-[clamp(1.06rem,1.35vw,1.2rem)] leading-[1.6] text-[var(--ink-soft)]">
                Respostas curtas e diretas pra entender a Pólia e seguir com o negócio, sem tutorial
                de dez minutos pra descobrir onde clicar. Não encontrou o que precisava? Fala com a
                Pólia.
              </p>
              <form
                role="search"
                onSubmit={(e) => {
                  e.preventDefault();
                  document
                    .getElementById("resultados-ajuda")
                    ?.scrollIntoView({ behavior: "smooth" });
                }}
                className="mt-8 flex max-w-[620px] flex-col gap-3 sm:flex-row"
              >
                <label htmlFor="q" className="sr-only">
                  Buscar na ajuda
                </label>
                <input
                  id="q"
                  type="search"
                  value={busca}
                  onChange={(e) => setBusca(e.target.value)}
                  placeholder="Busque por preço, venda, pedido, conta..."
                  className="w-full flex-1 rounded-xl border border-[var(--line)] bg-white px-4 py-3 text-[15px] text-[var(--ink)] outline-none transition-colors focus:border-[var(--secondary)]"
                />
                <button type="submit" className={`${BTN_PRIMARIO} whitespace-nowrap`}>
                  Buscar
                </button>
              </form>
              {buscaNormalizada.length >= 2 && (
                <p aria-live="polite" className="mt-3 text-[13px] text-[var(--muted)]">
                  {totalResultados === 0
                    ? "Nenhum resultado encontrado."
                    : `${totalResultados} ${totalResultados === 1 ? "resultado" : "resultados"}`}
                </p>
              )}
            </Reveal>
          </div>
        </section>

        {/* CATEGORIAS */}
        <section id="resultados-ajuda" className={`scroll-mt-[88px] bg-[var(--surface)] ${SECAO}`}>
          <div className={CONTAINER}>
            <Reveal>
              <Eyebrow>Por assunto</Eyebrow>
              <h2 className="mt-4 max-w-[20ch] text-[clamp(1.9rem,3.6vw,2.9rem)] font-bold leading-[1.12] tracking-[-0.02em] text-balance">
                Respostas separadas por assunto.
              </h2>
            </Reveal>

            {categoriasFiltradas.length === 0 ? (
              <p className="mt-[clamp(32px,4vw,40px)] text-[16px] leading-[1.65] text-[var(--ink-soft)]">
                Nada encontrado pra “{busca.trim()}”. Escreve no formulário aqui embaixo que a Pólia
                responde.
              </p>
            ) : (
              <RevealGroup className="mt-[clamp(40px,5vw,48px)] grid grid-cols-1 gap-4 md:grid-cols-[repeat(auto-fit,minmax(260px,1fr))]">
                {categoriasFiltradas.map((cat) => {
                  const Icon = cat.icon;
                  return (
                    <RevealItem
                      key={cat.titulo}
                      className="rounded-2xl border border-[var(--line)] bg-white p-8"
                    >
                      <Icon size={22} className="text-[var(--secondary-text)]" aria-hidden="true" />
                      <h3 className="mt-4 text-[18px] font-bold tracking-[-0.01em]">
                        {cat.titulo}
                      </h3>
                      <ul className="mt-4 grid list-none gap-0 p-0">
                        {cat.itens.map((item, i) => (
                          <li
                            key={item.pergunta}
                            className={i > 0 ? "border-t border-[var(--line)]" : ""}
                          >
                            <details className="group">
                              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 py-3 text-[15px] leading-[1.5] text-[var(--ink)] no-underline transition-colors hover:text-[var(--secondary-text)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink)] [&::-webkit-details-marker]:hidden">
                                {item.pergunta}
                                <span
                                  aria-hidden="true"
                                  className="flex-none text-[var(--muted)] group-open:rotate-90"
                                >
                                  →
                                </span>
                              </summary>
                              <p className="max-w-[62ch] pb-4 text-[14px] leading-[1.7] text-[var(--ink-soft)]">
                                {item.resposta}
                              </p>
                            </details>
                          </li>
                        ))}
                      </ul>
                    </RevealItem>
                  );
                })}
              </RevealGroup>
            )}
          </div>
        </section>

        {/* CONTEXTO */}
        <section className={SECAO}>
          <div className={CONTAINER}>
            <Reveal>
              <Eyebrow>Precisa de contexto?</Eyebrow>
              <h2 className="mt-4 max-w-[22ch] text-[clamp(1.7rem,3.2vw,2.5rem)] font-bold leading-[1.15] tracking-[-0.02em] text-balance">
                A Pólia não quer complicar o que já é complicado.
              </h2>
              <p className="mt-6 max-w-[60ch] text-[16px] leading-[1.65] text-[var(--ink-soft)]">
                Se uma resposta precisa de dez passos e três termos que você nunca ouviu falar,
                alguma coisa está errada. A Pólia explica cada coisa do jeito mais direto possível,
                porque entender o negócio também faz parte de cuidar dele.
              </p>
            </Reveal>
          </div>
        </section>

        {/* NÃO ACHOU */}
        <section className={SECAO}>
          <div className={CONTAINER}>
            <Reveal>
              <div className="rounded-2xl bg-[var(--secondary)] p-8 md:p-12">
                <h2 className="max-w-[20ch] text-[clamp(1.6rem,3vw,2.4rem)] font-bold leading-[1.15] tracking-[-0.02em] text-[var(--secondary-ink)] text-balance">
                  Não encontrou? Fala com a Pólia.
                </h2>
                <p className="mt-4 max-w-[54ch] text-[16px] leading-[1.65] text-[var(--secondary-ink)]">
                  Escreve no formulário aqui embaixo. A Pólia lê e responde cada mensagem.
                </p>
                <div className="mt-8">
                  <a href="#contato" className={BTN_CONTORNO}>
                    Ir pro formulário
                  </a>
                </div>
              </div>
            </Reveal>
          </div>
        </section>

        {/* CONTATO */}
        <section id="contato" className="scroll-mt-[88px] pb-[clamp(72px,9vw,128px)]">
          <div className={CONTAINER}>
            <div className="grid grid-cols-1 items-start gap-[clamp(32px,5vw,64px)] md:grid-cols-2">
              {/* coluna esquerda */}
              <Reveal>
                <Eyebrow>Contato</Eyebrow>
                <h2 className="mt-4 max-w-[22ch] text-[clamp(1.9rem,3.6vw,2.9rem)] font-bold leading-[1.12] tracking-[-0.02em] text-balance">
                  Não encontrou o que precisava? Escreve pra Pólia.
                </h2>

                <hr className="my-8 border-t border-[var(--line)]" />

                <div className="grid gap-6">
                  <div className="flex items-start gap-3">
                    <Mail
                      size={20}
                      className="mt-0.5 flex-none text-[var(--secondary-text)]"
                      aria-hidden="true"
                    />
                    <div>
                      <p className="font-accent text-[12px] font-bold uppercase tracking-[0.14em] text-[var(--ink-soft)]">
                        E-mail direto
                      </p>
                      <p className="mt-2">
                        <a
                          href="mailto:oi@usepolia.com.br"
                          className="text-[var(--ink)] underline decoration-[var(--secondary)] decoration-2 underline-offset-[3px]"
                        >
                          oi@usepolia.com.br
                        </a>
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <Clock
                      size={20}
                      className="mt-0.5 flex-none text-[var(--secondary-text)]"
                      aria-hidden="true"
                    />
                    <div>
                      <p className="font-accent text-[12px] font-bold uppercase tracking-[0.14em] text-[var(--ink-soft)]">
                        Tempo de resposta
                      </p>
                      <p className="mt-2 text-[var(--ink-soft)]">
                        A Pólia responde em até 24 horas úteis.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <HelpCircle
                      size={20}
                      className="mt-0.5 flex-none text-[var(--secondary-text)]"
                      aria-hidden="true"
                    />
                    <div>
                      <p className="font-accent text-[12px] font-bold uppercase tracking-[0.14em] text-[var(--ink-soft)]">
                        Dúvida rápida?
                      </p>
                      <p className="mt-2 text-[var(--ink-soft)]">
                        Comece pela busca, sua resposta pode estar ali, sem precisar aguardar.
                      </p>
                    </div>
                  </div>
                </div>
              </Reveal>

              {/* coluna direita */}
              <Reveal delay={0.1}>
                <div className="rounded-2xl border border-[var(--line)] bg-white p-8">
                  <AnimatePresence mode="wait">
                    {!enviado ? (
                      <motion.form
                        key="form"
                        onSubmit={handleSubmit}
                        exit={reduceMotion ? { opacity: 0 } : { opacity: 0, filter: "blur(2px)" }}
                        transition={{ duration: reduceMotion ? 0 : 0.2, ease: [0.23, 1, 0.32, 1] }}
                        className="grid gap-5"
                        noValidate
                      >
                        {/* Honeypot anti-spam: escondido de humanos e de leitores de tela. */}
                        <input
                          type="text"
                          name="xq_campo_7"
                          tabIndex={-1}
                          autoComplete="off"
                          aria-hidden="true"
                          value={hp}
                          onChange={(e) => setHp(e.target.value)}
                          className="absolute left-[-9999px] h-0 w-0 opacity-0"
                        />
                        <div>
                          <label className={ROTULO}>Seu nome</label>
                          <input
                            ref={refs.nome}
                            type="text"
                            value={nome}
                            onChange={(e) => {
                              setNome(e.target.value);
                              if (errors.nome) setErrors((er) => ({ ...er, nome: undefined }));
                            }}
                            maxLength={120}
                            placeholder="Como prefere ser chamada"
                            aria-invalid={!!errors.nome || undefined}
                            aria-describedby={errors.nome ? "nome-error" : undefined}
                            className={campoClasse(!!errors.nome)}
                          />
                          <FieldError id="nome-error">{errors.nome}</FieldError>
                        </div>
                        <div>
                          <label className={ROTULO}>Seu e-mail</label>
                          <input
                            ref={refs.email}
                            type="email"
                            value={email}
                            onChange={(e) => {
                              setEmail(e.target.value);
                              if (errors.email) setErrors((er) => ({ ...er, email: undefined }));
                            }}
                            maxLength={255}
                            placeholder="voce@email.com"
                            aria-invalid={!!errors.email || undefined}
                            aria-describedby={errors.email ? "email-error" : undefined}
                            className={campoClasse(!!errors.email)}
                          />
                          <FieldError id="email-error">{errors.email}</FieldError>
                        </div>
                        {/* Opcional: número quebrado volta nulo no servidor em vez
                          de barrar quem só quer mandar uma dúvida. */}
                        <div>
                          <label className={ROTULO}>
                            Seu WhatsApp{" "}
                            <span className="font-normal text-[var(--muted)]">(opcional)</span>
                          </label>
                          <input
                            type="tel"
                            inputMode="tel"
                            autoComplete="tel-national"
                            value={telefone}
                            onChange={(e) => setTelefone(mascararTelefone(e.target.value))}
                            maxLength={20}
                            placeholder="(11) 99999-9999"
                            className={campoClasse(false)}
                          />
                        </div>
                        <div>
                          <label className={ROTULO}>Assunto</label>
                          <select
                            ref={refs.assunto}
                            value={assunto}
                            onChange={(e) => {
                              setAssunto(e.target.value);
                              if (errors.assunto)
                                setErrors((er) => ({ ...er, assunto: undefined }));
                            }}
                            aria-invalid={!!errors.assunto || undefined}
                            aria-describedby={errors.assunto ? "assunto-error" : undefined}
                            className={`appearance-none ${campoClasse(!!errors.assunto)}`}
                          >
                            <option value="" disabled>
                              Escolher assunto
                            </option>
                            {ASSUNTOS.map((a) => (
                              <option key={a} value={a}>
                                {a}
                              </option>
                            ))}
                          </select>
                          <FieldError id="assunto-error">{errors.assunto}</FieldError>
                        </div>
                        <div>
                          <label className={ROTULO}>Mensagem</label>
                          <textarea
                            ref={refs.mensagem}
                            value={mensagem}
                            onChange={(e) => {
                              setMensagem(e.target.value);
                              if (errors.mensagem)
                                setErrors((er) => ({ ...er, mensagem: undefined }));
                            }}
                            rows={5}
                            maxLength={2000}
                            placeholder="Conta pra mim. Uma coisa de cada vez."
                            aria-invalid={!!errors.mensagem || undefined}
                            aria-describedby={errors.mensagem ? "mensagem-error" : undefined}
                            className={`resize-none ${campoClasse(!!errors.mensagem)}`}
                          />
                          <FieldError id="mensagem-error">{errors.mensagem}</FieldError>
                        </div>
                        <TurnstileWidget containerRef={turnstile.containerRef} />
                        <button
                          type="submit"
                          disabled={loading}
                          className={`${BTN_PRIMARIO} mt-1 w-full disabled:pointer-events-none disabled:opacity-50`}
                        >
                          {loading ? "Enviando…" : "Enviar"}
                        </button>
                      </motion.form>
                    ) : (
                      <motion.div
                        key="confirmacao"
                        initial={{ opacity: 0, filter: reduceMotion ? "none" : "blur(2px)" }}
                        animate={{ opacity: 1, filter: "none" }}
                        transition={{ duration: reduceMotion ? 0 : 0.25, ease: [0.23, 1, 0.32, 1] }}
                        role="status"
                        aria-live="polite"
                        className="rounded-2xl bg-[var(--surface-pink)] p-8"
                      >
                        <h2 className="max-w-[20ch] text-[22px] font-bold leading-[1.2] tracking-[-0.02em] text-[var(--ink)] text-balance">
                          A Pólia recebeu sua mensagem.
                        </h2>
                        <p className="mt-3 leading-[1.65] text-[var(--ink-soft)]">
                          Você vai receber o retorno em até 24 horas úteis, direto no seu e-mail.
                        </p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </Reveal>
            </div>
          </div>
        </section>

        {/* AINDA SEM CONTA: quem chega aqui em geral ainda não assinou, está
            medindo risco antes de entrar. Fica depois do formulário de contato,
            pra não interromper quem já decidiu escrever pro suporte. */}
        <section className="pb-[clamp(48px,6vw,72px)]">
          <div className={CONTAINER}>
            <Reveal>
              <div className="rounded-2xl border border-[var(--line)] bg-white p-8 md:p-12">
                <Eyebrow>Ainda não tem conta?</Eyebrow>
                <h2 className="mt-4 max-w-[22ch] text-[clamp(1.4rem,2.4vw,1.9rem)] font-bold leading-[1.2] tracking-[-0.02em] text-balance">
                  Comece reconhecendo o que a marca vale.
                </h2>
                <p className="mt-4 max-w-[60ch] text-[17px] leading-[1.65] text-[var(--ink-soft)]">
                  A Pólia começa ajudando você a reconhecer o que a marca realmente vale, e a cobrar
                  de acordo. O plano Vitrine já abre a calculadora de preço, o quadro de Pedidos e a
                  Vitrine online, com 7 dias de garantia.
                </p>
                <div className="mt-8">
                  <Link
                    to="/planos"
                    data-track="plano_cta_clicado"
                    data-track-props='{"contexto":"ajuda_sem_conta"}'
                    className={BTN_PRIMARIO}
                  >
                    Ver os planos
                    <span aria-hidden="true">→</span>
                  </Link>
                </div>
              </div>
            </Reveal>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
