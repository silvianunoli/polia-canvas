// Regras puras da fila de notas fiscais (PAY-66, 17/12/2026). Mesmo padrão do
// stripeWebhookRegras.ts: sem import de runtime, testado pelo Vitest do app
// (src/lib/notaFiscalRegras.test.ts). A nota é emitida à mão na Contajá; o
// stripe-webhook põe a fatura na fila e a função notas-a-emitir avisa a Sil.

import { soDigitos, tipoDocumento } from "./documentoFiscal.ts";
import { DIAS_GARANTIA } from "./stripeWebhookRegras.ts";

export interface FaturaParaNota {
  status?: string | null;
  amount_paid: number;
  currency: string;
}

/** Só fatura paga, em real e com valor. Cupom de 100% (R$ 0) não gera nota. */
export function faturaGeraNota(fatura: FaturaParaNota): boolean {
  return fatura.status === "paid" && fatura.amount_paid > 0 && fatura.currency === "brl";
}

export interface CobrancaReembolsada {
  amount: number;
  amount_refunded: number;
  refunded?: boolean | null;
}

/**
 * "total": devolveu tudo, a nota não sai (ou é cancelada). "parcial": NFS-e não
 * tem cancelamento parcial, então a nota fica e a Sil é avisada. "nenhum":
 * evento sem valor devolvido.
 */
export function tipoDeReembolso(c: CobrancaReembolsada): "total" | "parcial" | "nenhum" {
  if (c.refunded === true || (c.amount > 0 && c.amount_refunded >= c.amount)) return "total";
  if (c.amount_refunded > 0) return "parcial";
  return "nenhum";
}

// Estados da linha em notas_fiscais.
export type StatusNota = "pendente" | "emitida" | "cancelada" | "a_cancelar";

/** Situação da linha depois de um reembolso total; null = não muda. */
export function statusAposReembolso(status: StatusNota): StatusNota | null {
  if (status === "pendente") return "cancelada";
  if (status === "emitida") return "a_cancelar";
  return null;
}

// Brasília é UTC-3 o ano todo (sem horário de verão desde 2019).
const FUSO_MS = 3 * 60 * 60 * 1000;

/** Dia (AAAA-MM-DD) em Brasília de um instante em milissegundos. */
export function diaEmBrasilia(ms: number): string {
  return new Date(ms - FUSO_MS).toISOString().slice(0, 10);
}

/**
 * Dia de avisar a Sil pra emitir: o primeiro depois da garantia de 7 dias, mas
 * nunca depois do último dia do mês do pagamento (a nota sai na competência da
 * venda).
 */
export function diaDeEmitir(pagoEmMs: number): string {
  const local = new Date(pagoEmMs - FUSO_MS);
  const ano = local.getUTCFullYear();
  const mes = local.getUTCMonth();
  const depoisDaGarantia = Date.UTC(ano, mes, local.getUTCDate() + DIAS_GARANTIA + 1);
  const fimDoMes = Date.UTC(ano, mes + 1, 0);
  return new Date(Math.min(depoisDaGarantia, fimDoMes)).toISOString().slice(0, 10);
}

export interface LinhaDaFila {
  status: StatusNota;
  pago_em: string | null;
  avisar_em: string | null;
  avisada_em: string | null;
}

/** Dias em que o que ficou do mês anterior é relembrado (o prazo é o dia 5). */
const DIAS_DE_LEMBRETE = [1, 4];

/** A linha entra no e-mail de hoje (AAAA-MM-DD em Brasília)? */
export function precisaAvisar(linha: LinhaDaFila, hoje: string): boolean {
  if (linha.status !== "pendente" && linha.status !== "a_cancelar") return false;
  if (!linha.avisada_em) {
    if (linha.status === "a_cancelar") return true;
    return !linha.avisar_em || linha.avisar_em <= hoje;
  }
  if (linha.status !== "pendente" || !linha.pago_em) return false;
  const mesDoPagamento = diaEmBrasilia(Date.parse(linha.pago_em)).slice(0, 7);
  return (
    DIAS_DE_LEMBRETE.includes(Number(hoje.slice(8, 10))) &&
    mesDoPagamento < hoje.slice(0, 7) &&
    diaEmBrasilia(Date.parse(linha.avisada_em)) < hoje
  );
}

/** Mês (AAAA-MM) anterior ao do dia informado (AAAA-MM-DD). */
export function mesAnterior(hoje: string): string {
  const ano = Number(hoje.slice(0, 4));
  const mes = Number(hoje.slice(5, 7));
  return new Date(Date.UTC(ano, mes - 2, 1)).toISOString().slice(0, 7);
}

export interface FaturaPaga extends FaturaParaNota {
  id: string;
  pagoEmMs: number;
}

/**
 * Conferência do dia 1: faturas pagas no mês que deveriam ter nota e não estão
 * na fila (webhook que não chegou).
 */
export function faturasSemNota(
  faturas: FaturaPaga[],
  naFila: Set<string>,
  mes: string,
): FaturaPaga[] {
  return faturas.filter(
    (f) => faturaGeraNota(f) && !naFila.has(f.id) && diaEmBrasilia(f.pagoEmMs).startsWith(mes),
  );
}

export interface EnderecoStripe {
  line1?: string | null;
  line2?: string | null;
  city?: string | null;
  state?: string | null;
  postal_code?: string | null;
  country?: string | null;
}

export interface TaxIdStripe {
  type: string;
  value: string;
}

/** CPF/CNPJ da cliente no Stripe: Tax ID primeiro, metadata.cpf_cnpj de reserva. */
export function documentoDaCliente(
  taxIds: TaxIdStripe[] | null | undefined,
  metadata: Record<string, string> | null | undefined,
): string | null {
  for (const t of taxIds ?? []) {
    if ((t.type === "br_cpf" || t.type === "br_cnpj") && tipoDocumento(t.value)) {
      return soDigitos(t.value);
    }
  }
  const doMeta = metadata?.cpf_cnpj;
  if (doMeta && tipoDocumento(doMeta)) return soDigitos(doMeta);
  return null;
}

/** Chave do campo "CPF ou CNPJ" do Checkout público (só letras e números, regra do Stripe). */
export const CHAVE_CAMPO_DOCUMENTO = "cpfcnpj";

export interface CampoCheckout {
  key: string;
  numeric?: { value?: string | null } | null;
  text?: { value?: string | null } | null;
}

/** CPF/CNPJ digitado no campo do Checkout; null se não veio ou não fecha o dígito. */
export function documentoDoCampo(campos: CampoCheckout[] | null | undefined): string | null {
  const campo = (campos ?? []).find((c) => c.key === CHAVE_CAMPO_DOCUMENTO);
  const valor = campo?.numeric?.value ?? campo?.text?.value ?? null;
  return valor && tipoDocumento(valor) ? soDigitos(valor) : null;
}

/**
 * Separa "Rua X, 123" em rua e número. O Stripe guarda a linha inteira em
 * line1; a Contajá pede os dois separados. Sem número reconhecível vai "S/N".
 */
export function separarNumero(line1: string): { rua: string; numero: string } {
  const m = line1.trim().match(/^(.*?)[,\s]+(?:n[ºo°.]?\s*)?(\d+[A-Za-z]?)\s*$/i);
  if (m && m[1].trim()) return { rua: m[1].trim().replace(/,$/, ""), numero: m[2] };
  return { rua: line1.trim(), numero: "S/N" };
}
