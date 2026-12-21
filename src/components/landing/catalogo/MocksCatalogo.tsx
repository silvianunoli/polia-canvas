import { Check, Clock } from "lucide-react";
import { mensagemDoPedido, reais } from "@/lib/loja";
import type { CatalogoDemo, PedidoDeExemplo } from "@/components/landing/catalogo/conteudo";

/**
 * Telas da landing do catálogo virtual (versão compacta de 18/12/2026).
 *
 * O catálogo aparece em print da loja de exemplo no ar (o briefing pede a tela real).
 * O que é conversa e pedido fica em markup: texto de mensagem em imagem não escala,
 * não é lido por leitor de tela e desatualiza. A mensagem do pedido sai da função
 * real (mensagemDoPedido): é o texto que a cliente manda de verdade.
 */

const WHATSAPP_DE_EXEMPLO = "(11) 98888-0000";

const prazo = (dias: number) => `${dias} dias úteis`;

/* ───────────────────────────── topo ───────────────────────────── */

/**
 * O catálogo demonstrativo no celular, com os dois selos do conceito "aberto 24 horas".
 *
 * O print tem 640x1280 e abre com a faixa "Loja de exemplo..." (140px). O recorte 2:3
 * com 43,75% de deslocamento mostra dos 140px aos 1100px: começa no nome da loja e
 * termina logo depois do botão "Ver os produtos". Assim a primeira tela do celular já
 * mostra a loja e as fotos, e quem diz que é loja de exemplo é a legenda embaixo.
 */
export function CelularDoTopo({
  demo,
  className = "",
}: {
  demo: CatalogoDemo;
  className?: string;
}) {
  return (
    <figure className={className}>
      <div className="relative rounded-[24px] bg-[var(--accent)] px-6 pb-[88px] pt-7 md:px-10 lg:pt-8">
        <div className="mx-auto w-full max-w-[260px] overflow-hidden rounded-[32px] border-[6px] border-[var(--ink)] bg-white lg:max-w-[300px]">
          <img
            src={demo.imagem.src}
            alt={demo.imagem.alt}
            width={640}
            height={1280}
            loading="eager"
            fetchPriority="high"
            decoding="async"
            className="aspect-[2/3] w-full object-cover object-[center_43.75%]"
          />
        </div>
        <p
          aria-hidden="true"
          className="absolute -top-3 left-4 flex items-center gap-2 rounded-full border-[1.5px] border-[var(--ink)] bg-white px-3 py-2 text-[13px] font-semibold leading-none text-[var(--ink)] md:left-6"
        >
          <Clock className="h-4 w-4 text-[var(--secondary-text)]" strokeWidth={2} />
          Aberto 24 horas
        </p>
        <div
          aria-hidden="true"
          className="absolute inset-x-4 bottom-4 mx-auto flex max-w-[330px] items-center gap-3 rounded-2xl border border-[var(--line)] bg-white p-3 pr-4"
        >
          <span className="grid h-10 w-10 flex-none place-items-center rounded-full bg-[var(--secondary)]">
            <Check className="h-5 w-5 text-[var(--secondary-ink)]" strokeWidth={2.2} />
          </span>
          <span className="min-w-0 text-[13px] leading-[1.35] text-[var(--ink-soft)]">
            <b className="flex items-baseline justify-between gap-3 text-[14px] font-semibold text-[var(--ink)]">
              Pedido novo da loja
              <span className="text-[12px] font-normal text-[var(--muted)]">23:47</span>
            </b>
            <span className="block">
              {demo.pedido.produto}, {demo.pedido.variacao.toLowerCase()}
            </span>
          </span>
        </div>
      </div>
      <figcaption className="mt-3 text-[13px] leading-[1.5] text-[var(--muted)]">
        {demo.nome}, loja de exemplo da Pólia One. Pedido ilustrativo.
      </figcaption>
    </figure>
  );
}

/* ───────────────────────────── antes e depois ───────────────────────────── */

/** "Antes": as mesmas perguntas de toda cliente, uma embaixo da outra. */
export function PerguntasDeSempre({ perguntas }: { perguntas: string[] }) {
  return (
    <ul className="flex list-none flex-col items-start gap-2">
      {perguntas.map((p) => (
        <li
          key={p}
          className="rounded-2xl rounded-bl-sm border border-[var(--line)] bg-white px-3.5 py-2 text-[15px] leading-[1.4] text-[var(--ink)]"
        >
          “{p}”
        </li>
      ))}
    </ul>
  );
}

/** "Depois": um pedido só, com tudo o que as perguntas pediam. */
export function PedidoOrganizado({
  pedido,
  className = "",
}: {
  pedido: PedidoDeExemplo;
  className?: string;
}) {
  const { produto, cliente, cor, prazoDias } = pedido;
  const linhas = [
    ["Quantidade", "1"],
    ["Cor", cor],
    ["Prazo", prazo(prazoDias)],
  ];
  return (
    <div
      role="img"
      aria-label={`Pedido ilustrativo organizado de ${cliente}: 1 ${produto.nome}, cor ${cor}, prazo de ${prazo(prazoDias)}, total de ${reais(produto.preco)}.`}
      className={`rounded-2xl border border-[var(--line)] bg-white p-4 ${className}`}
    >
      <div aria-hidden="true">
        <div className="flex items-center gap-3">
          <img
            src={produto.foto}
            alt=""
            width={360}
            height={360}
            loading="lazy"
            decoding="async"
            className="h-14 w-14 flex-none rounded-lg bg-[var(--surface-pink)] object-cover"
          />
          <div className="min-w-0">
            <p className="text-[12px] text-[var(--muted)]">Pedido de {cliente}</p>
            <p className="text-[16px] font-semibold leading-tight text-[var(--ink)]">
              {produto.nome}
            </p>
          </div>
        </div>
        <div className="mt-3">
          {linhas.map(([nome, valor]) => (
            <p
              key={nome}
              className="flex justify-between border-t border-dashed border-[var(--line)] py-2 text-[14px] text-[var(--ink-soft)]"
            >
              {nome}
              <b className="font-semibold text-[var(--ink)]">{valor}</b>
            </p>
          ))}
          <p className="flex items-baseline justify-between border-t border-[var(--ink)] pt-2.5 text-[14px] font-semibold text-[var(--ink)]">
            Total
            <span className="font-cabinet text-[22px] font-bold leading-none">
              {reais(produto.preco)}
            </span>
          </p>
        </div>
      </div>
    </div>
  );
}

/* ───────────────────────────── a compra, tela a tela ───────────────────────────── */

/** Texto da mensagem com os trechos entre asteriscos em negrito, como o WhatsApp mostra. */
function MensagemDoWhatsapp({ texto }: { texto: string }) {
  return texto.split("\n").map((linha, i) => {
    const negrito = linha.length > 2 && linha.startsWith("*") && linha.endsWith("*");
    return (
      <span key={i} className="block min-h-[0.6em]">
        {negrito ? <b className="font-semibold">{linha.slice(1, -1)}</b> : linha}
      </span>
    );
  });
}

/** O quinto passo: o pedido das telas anteriores, como chega no WhatsApp da loja. */
export function PedidoNoWhatsapp({ demo }: { demo: CatalogoDemo }) {
  const { cliente, produto, variacao, preco, sinalPercentual } = demo.pedido;
  const mensagem = mensagemDoPedido(
    { nome: demo.nome, sinalPercentual },
    [{ nome: produto, variacao, quantidade: 1, preco }],
    { nome: cliente, whatsapp: WHATSAPP_DE_EXEMPLO },
  );
  return (
    <div
      role="img"
      aria-label={`Mensagem ilustrativa no WhatsApp da loja ${demo.nome}: pedido de ${cliente} com 1 ${produto}, ${variacao}, total de ${reais(preco)}.`}
      className="flex aspect-[3/5] w-full flex-col overflow-hidden rounded-[20px] border-[4px] border-[var(--ink)] bg-[var(--secondary-light)]"
    >
      <div aria-hidden="true" className="flex min-h-0 flex-1 flex-col">
        <p className="flex items-center gap-2 bg-white px-3 py-2.5 text-[12px] font-semibold text-[var(--ink)]">
          <span className="grid h-6 w-6 flex-none place-items-center rounded-full bg-[var(--accent)] text-[11px] text-[var(--accent-ink)]">
            {cliente.charAt(0)}
          </span>
          {cliente}
        </p>
        <div className="flex min-h-0 flex-1 items-end p-2.5">
          <p className="w-full rounded-xl rounded-bl-sm bg-white px-3 py-2.5 text-[11.5px] leading-[1.45] text-[var(--ink)]">
            {/* Espaço que não quebra: "R$" nunca fica sozinho no fim da linha. */}
            <MensagemDoWhatsapp texto={mensagem.replaceAll("R$ ", "R$ ")} />
          </p>
        </div>
      </div>
    </div>
  );
}
