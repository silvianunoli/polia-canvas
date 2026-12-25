// Taxa que o TikTok informa para um pedido (VND-50). Puro e sem import.
//
// Duas fontes, as duas do escopo Finance Information:
// - Get Unsettled Transactions (202507): a previsão, antes do repasse;
// - Get Transactions by Order (202501): o extrato, depois do repasse.
//
// A doc não fixa o sinal das taxas (o exemplo traz custo negativo, a fórmula
// subtrai). Por isso o sinal sai da própria conta: receita menos o que cai na
// conta tem que bater com taxa mais frete. Se não bater, a Pólia não usa o número.

export interface TransacaoPrevistaTiktok {
  type?: string;
  order_id?: string;
  est_revenue_amount?: string;
  est_settlement_amount?: string;
  est_fee_tax_amount?: string;
  est_shipping_cost_amount?: string;
}

export interface ExtratoPedidoTiktok {
  order_id?: string;
  revenue_amount?: string;
  settlement_amount?: string;
  shipping_cost_amount?: string;
  sku_transactions?: Array<{ fee_tax_amount?: string }>;
}

export interface TaxaInformada {
  receita: number;
  taxa: number;
  /** Frete que ficou por conta da vendedora. */
  custoEnvio: number;
}

/** Em centavos; null quando o TikTok não mandou o valor (nunca vira zero). */
function cents(v: string | undefined | null): number | null {
  if (v == null || String(v).trim() === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? Math.round(n * 100) : null;
}

function conciliar(
  receita: number | null,
  liquido: number | null,
  taxa: number | null,
  frete: number | null,
): TaxaInformada | null {
  if (receita === null || liquido === null || taxa === null || frete === null) return null;
  const descontado = receita - liquido;
  const soma = taxa + frete;
  // Tolerância de 1 centavo por arredondamento do TikTok.
  const custoNegativo = Math.abs(descontado + soma) <= 1;
  const custoPositivo = Math.abs(descontado - soma) <= 1;
  if (!custoNegativo && !custoPositivo) return null;
  // As duas batem quando taxa e frete se anulam: vale a convenção do exemplo da doc.
  const sinal = custoNegativo ? -1 : 1;
  let taxaCents = sinal * taxa;
  let freteCents = sinal * frete;
  // Subsídio de frete a favor dela abate a taxa: frete negativo não existe na venda.
  if (freteCents < 0) {
    taxaCents += freteCents;
    freteCents = 0;
  }
  if (taxaCents < 0) return null;
  return {
    receita: receita / 100,
    taxa: (taxaCents + 0) / 100,
    custoEnvio: (freteCents + 0) / 100,
  };
}

const somar = (valores: (number | null)[]): number | null =>
  valores.length === 0 || valores.some((v) => v === null)
    ? null
    : valores.reduce<number>((s, v) => s + (v ?? 0), 0);

/** Previsão por pedido. Ajuste e reserva (type diferente de ORDER) ficam de fora. */
export function taxasPrevistas(
  transacoes: readonly TransacaoPrevistaTiktok[],
): Map<string, TaxaInformada> {
  const porPedido = new Map<string, TransacaoPrevistaTiktok[]>();
  for (const t of transacoes) {
    if (t.type !== "ORDER" || !t.order_id) continue;
    porPedido.set(t.order_id, [...(porPedido.get(t.order_id) ?? []), t]);
  }
  const saida = new Map<string, TaxaInformada>();
  for (const [id, lista] of porPedido) {
    const r = conciliar(
      somar(lista.map((t) => cents(t.est_revenue_amount))),
      somar(lista.map((t) => cents(t.est_settlement_amount))),
      somar(lista.map((t) => cents(t.est_fee_tax_amount))),
      // Antes da entrega o frete pode vir vazio: sem custo conhecido, conta zero, e a
      // conciliação recusa se a conta não fechar.
      somar(lista.map((t) => cents(t.est_shipping_cost_amount) ?? 0)),
    );
    if (r) saida.set(id, r);
  }
  return saida;
}

/** Valor final do pedido; null quando ainda não há extrato. */
export function taxaDoExtrato(e: ExtratoPedidoTiktok | null | undefined): TaxaInformada | null {
  if (!e?.sku_transactions?.length) return null;
  return conciliar(
    cents(e.revenue_amount),
    cents(e.settlement_amount),
    somar(e.sku_transactions.map((s) => cents(s.fee_tax_amount))),
    cents(e.shipping_cost_amount) ?? 0,
  );
}
