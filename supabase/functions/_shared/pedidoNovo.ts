import { emailPolia, escapeHtml } from "./email-polia.ts";
import type { Aviso } from "./fcm.ts";

// Aviso na hora do pedido da Vitrine online (ONE-272, 02/12/2026, escolha da
// Sil: "Só e-mail e push"). Puro: leitura do pedido e texto, sem rede nem banco,
// pra ficar testável (src/lib/pedidoNovo.test.ts).
//
// Voz: aviso de produto, a Pólia One é o sujeito, sem exclamação e sem piada.
// Nome da cliente, produto e cupom vêm de formulário público (a loja), então
// entram escapados no HTML. O nome fica de fora do push e do assunto, porque os
// dois aparecem na tela bloqueada do celular (mesma regra do ONE-174).

export type ItemDoPedido = { nome: string; variacao: string | null; quantidade: number };
export type PedidoNovo = {
  cliente: string | null;
  /** WhatsApp da cliente, só dígitos com o 55 na frente. */
  whatsapp: string | null;
  subtotal: number;
  desconto: number;
  total: number;
  cupom: string | null;
  /** Entrega marcada pela loja, AAAA-MM-DD. */
  entregaEm: string | null;
  itens: ItemDoPedido[];
};

const SITE = "https://one.usepolia.com.br";
const ROTA = "/pedidos";
// --secondary-text de src/styles.css: é a cor de link do site, e passa AA no branco.
const COR_LINK = "#24696B";

const formatoReal = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

function texto(v: unknown): string | null {
  return typeof v === "string" && v.trim() ? v.trim() : null;
}

/** numeric do Postgres chega como número ou como texto, conforme o caminho. */
function numero(v: unknown): number | null {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v) : NaN;
  return Number.isFinite(n) ? n : null;
}

/** Linha do banco (jsonb de alvo_pedido_novo) -> PedidoNovo. Fora do formato, null. */
export function lerPedidoNovo(bruto: unknown): PedidoNovo | null {
  const p = bruto as Record<string, unknown> | null;
  if (!p || typeof p !== "object") return null;
  const total = numero(p.total);
  if (total === null || total < 0 || !Array.isArray(p.itens)) return null;
  const itens: ItemDoPedido[] = [];
  for (const item of p.itens) {
    const i = item as Record<string, unknown> | null;
    const nome = texto(i?.nome);
    const quantidade = numero(i?.quantidade);
    if (!nome || quantidade === null || quantidade <= 0) continue;
    itens.push({ nome, variacao: texto(i?.variacao), quantidade });
  }
  if (itens.length === 0) return null;
  const entrega = texto(p.entrega_em);
  return {
    cliente: texto(p.cliente),
    whatsapp: texto(p.whatsapp),
    subtotal: numero(p.subtotal) ?? total,
    desconto: Math.max(0, numero(p.desconto) ?? 0),
    total,
    cupom: texto(p.cupom),
    entregaEm: entrega && /^\d{4}-\d{2}-\d{2}/.test(entrega) ? entrega.slice(0, 10) : null,
    itens,
  };
}

/** "2x Bolo de pote Belga", igual ao cartão do quadro. */
export function linhaDoItem(i: ItemDoPedido): string {
  return `${i.quantidade}x ${i.nome}${i.variacao ? ` ${i.variacao}` : ""}`;
}

function quantidadeDeItens(p: PedidoNovo): number {
  return p.itens.reduce((soma, i) => soma + i.quantidade, 0);
}

function contagem(quantidade: number): string {
  return quantidade === 1 ? "1 item" : `${quantidade} itens`;
}

function encurtar(t: string, max: number): string {
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
}

function ddmm(iso: string): string {
  const [, m, d] = iso.split("-");
  return `${d}/${m}`;
}

/**
 * Conversa com a cliente no WhatsApp. Só número brasileiro no formato que a
 * loja grava (55 + DDD + número): fora disso não vira link.
 */
export function linkDaCliente(whatsapp: string | null): string | null {
  const digitos = (whatsapp ?? "").replace(/\D/g, "");
  return /^55\d{10,11}$/.test(digitos) ? `https://wa.me/${digitos}` : null;
}

/** "Total: R$ 45,00", ou subtotal, cupom e total quando o pedido teve desconto. */
export function linhaDoTotal(p: PedidoNovo): string {
  if (p.desconto <= 0) return `Total: ${formatoReal.format(p.total)}`;
  const cupom = p.cupom ? `Cupom ${p.cupom}` : "Cupom";
  return [
    `Subtotal: ${formatoReal.format(p.subtotal)}`,
    `${cupom}: menos ${formatoReal.format(p.desconto)}`,
    `Total: ${formatoReal.format(p.total)}`,
  ].join(" · ");
}

export function avisoPedidoNovo(p: PedidoNovo): Aviso {
  return {
    titulo: "Pedido novo na Vitrine online",
    corpo: `${formatoReal.format(p.total)}, ${contagem(quantidadeDeItens(p))}. O pedido já está em Pedidos.`,
    rota: ROTA,
  };
}

export function montarEmailPedidoNovo(p: PedidoNovo): {
  assunto: string;
  texto: string;
  html: string;
} {
  const cliente = p.cliente ? encurtar(p.cliente, 60) : null;
  const headline = cliente ? `Pedido novo de ${cliente}` : "Pedido novo na Vitrine online";
  const abertura =
    'A cliente confirmou na Vitrine online e o pedido já está em Pedidos, em "A fazer".';
  const itens = p.itens.map(linhaDoItem);
  const total = linhaDoTotal(p);
  const entrega = p.entregaEm ? `Entrega marcada pra ${ddmm(p.entregaEm)}.` : null;
  const link = linkDaCliente(p.whatsapp);
  const chamada = cliente ? `Falar com ${cliente} no WhatsApp` : "Falar com a cliente no WhatsApp";
  const rodape = "Pra não receber este aviso, é só desligar em Configurações, na Pólia One.";
  const ctaLabel = "Quero abrir os pedidos";
  const url = `${SITE}${ROTA}`;

  return {
    assunto: `Pedido novo na Vitrine online: ${formatoReal.format(p.total)}`,
    texto: [
      headline,
      "",
      abertura,
      "",
      ...itens,
      total,
      ...(entrega ? [entrega] : []),
      ...(link ? ["", `${chamada}: ${link}`] : []),
      "",
      `${ctaLabel}: ${url}`,
      "",
      rodape,
    ].join("\n"),
    html: emailPolia({
      preheader: `${formatoReal.format(p.total)}, ${contagem(quantidadeDeItens(p))}. O pedido já está em Pedidos.`,
      headline: escapeHtml(headline),
      // A casca põe os parágrafos antes de qualquer caixa, então o pedido vai
      // como parágrafo pra ficar na ordem de leitura: o que é, o pedido, a ação.
      paragrafos: [
        escapeHtml(abertura),
        [...itens.map(escapeHtml), `<strong>${escapeHtml(total)}</strong>`].join("<br>"),
        ...(entrega ? [entrega] : []),
        ...(link
          ? [
              `<a href="${link}" style="color:${COR_LINK};font-weight:600;text-decoration:underline;">${escapeHtml(chamada)}</a>`,
            ]
          : []),
        rodape,
      ],
      ctaLabel,
      ctaUrl: url,
    }),
  };
}
