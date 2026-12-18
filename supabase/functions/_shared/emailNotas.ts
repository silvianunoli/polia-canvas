// E-mail interno "nota pra emitir" (PAY-66): vai pra Sil, com os dados na ordem
// das telas da Contajá (cliente, serviço, valor, configuração). Puro, testado em
// src/lib/notaFiscalRegras.test.ts.

import { formatarDocumento, tipoDocumento } from "./documentoFiscal.ts";
import { emailPolia, escapeHtml } from "./email-polia.ts";
import { separarNumero, type EnderecoStripe } from "./notaFiscalRegras.ts";

export interface NotaDoEmail {
  nome: string | null;
  documento: string | null;
  email: string | null;
  endereco: EnderecoStripe | null;
  valorCentavos: number;
  /** AAAA-MM-DD em Brasília; null nas linhas antigas. */
  pagoEm: string | null;
  linkStripe: string | null;
  numeroNota?: string | null;
}

export interface PagamentoSemNota {
  valorCentavos: number;
  pagoEm: string;
  linkStripe: string;
}

export const URL_NOTAS_NO_OFFICE = "https://office.usepolia.com.br/notas-fiscais";
export const URL_CONTAJA = "https://app.contaja.com.br/notas-fiscais";

function reais(centavos: number): string {
  return `R$ ${(centavos / 100).toFixed(2).replace(".", ",")}`;
}

function dataBR(dia: string | null): string {
  return dia ? dia.split("-").reverse().join("/") : "data não registrada";
}

/** Pares rótulo/valor de uma nota, na ordem em que a Contajá pede. */
export function dadosDaNota(n: NotaDoEmail): [string, string][] {
  const tipo = n.documento ? tipoDocumento(n.documento) : null;
  const linhas: [string, string][] = [
    ["Tipo do cliente", tipo === "cnpj" ? "Pessoa Jurídica" : "Pessoa Física"],
    ["Nome", n.nome ?? "sem nome no Stripe"],
    [
      tipo === "cnpj" ? "CNPJ" : "CPF",
      n.documento ? formatarDocumento(n.documento) : "sem documento no Stripe, pedir à cliente",
    ],
    ["E-mail", n.email ?? "sem e-mail no Stripe"],
  ];
  const e = n.endereco;
  if (e?.line1) {
    const { rua, numero } = separarNumero(e.line1);
    linhas.push(["CEP", e.postal_code ?? "-"]);
    linhas.push(["Cidade/UF", `${e.city ?? "-"}/${e.state ?? "-"}`]);
    linhas.push(["Logradouro", rua]);
    linhas.push(["Número", numero]);
    if (e.line2) linhas.push(["Complemento e bairro", e.line2]);
  }
  const mes = n.pagoEm ? `${n.pagoEm.slice(5, 7)}/${n.pagoEm.slice(0, 4)}` : "";
  linhas.push([
    "Descrição",
    `Assinatura da Pólia One (acesso ao sistema)${mes ? `, referente a ${mes}` : ""}`,
  ]);
  linhas.push(["Valor", reais(n.valorCentavos)]);
  linhas.push(["Pago em", dataBR(n.pagoEm)]);
  linhas.push(["Enviar pro e-mail do cliente", "Sim"]);
  return linhas;
}

function contagem(total: number, verbo: string): string {
  return total === 1 ? `1 nota pra ${verbo}` : `${total} notas pra ${verbo}`;
}

function linhaSemNota(p: PagamentoSemNota): string {
  return `${dataBR(p.pagoEm)}, ${reais(p.valorCentavos)}`;
}

export function montarEmailNotas(
  emitir: NotaDoEmail[],
  cancelar: NotaDoEmail[],
  semNota: PagamentoSemNota[] = [],
): { assunto: string; texto: string; html: string } {
  const assunto = [
    ...(emitir.length > 0 ? [contagem(emitir.length, "emitir")] : []),
    ...(cancelar.length > 0 ? [contagem(cancelar.length, "cancelar")] : []),
    ...(semNota.length === 1 ? ["1 pagamento fora da fila"] : []),
    ...(semNota.length > 1 ? [`${semNota.length} pagamentos fora da fila`] : []),
  ].join(" e ");
  const tituloSemNota = "Pagos no mês passado e fora da fila, conferir no Stripe";

  const blocos = [
    ...emitir.map((n, i) => ({ titulo: `Emitir ${i + 1} de ${emitir.length}`, nota: n })),
    ...cancelar.map((n, i) => ({
      titulo: `Cancelar ${i + 1} de ${cancelar.length} (reembolsada${
        n.numeroNota ? `, NFS-e nº ${n.numeroNota}` : ""
      })`,
      nota: n,
    })),
  ];

  const texto = [
    ...blocos.map((b) =>
      [
        b.titulo,
        ...dadosDaNota(b.nota).map(([r, v]) => `${r}: ${v}`),
        ...(b.nota.linkStripe ? [`Stripe: ${b.nota.linkStripe}`] : []),
      ].join("\n"),
    ),
    ...(semNota.length > 0
      ? [[tituloSemNota, ...semNota.map((p) => `${linhaSemNota(p)}: ${p.linkStripe}`)].join("\n")]
      : []),
    `Contajá: ${URL_CONTAJA}`,
    `Depois, marcar no office: ${URL_NOTAS_NO_OFFICE}`,
  ].join("\n\n");

  const paragrafos = blocos.map((b) => {
    const linhas = dadosDaNota(b.nota)
      .map(([r, v]) => `${escapeHtml(r)}: ${escapeHtml(v)}`)
      .join("<br>");
    const link = b.nota.linkStripe
      ? `<br><a href="${escapeHtml(b.nota.linkStripe)}">Abrir no Stripe</a>`
      : "";
    return `<strong>${escapeHtml(b.titulo)}</strong><br>${linhas}${link}`;
  });
  if (semNota.length > 0) {
    const itens = semNota
      .map((p) => `<a href="${escapeHtml(p.linkStripe)}">${escapeHtml(linhaSemNota(p))}</a>`)
      .join("<br>");
    paragrafos.push(`<strong>${tituloSemNota}</strong><br>${itens}`);
  }
  paragrafos.push(`Depois, marcar no <a href="${URL_NOTAS_NO_OFFICE}">office</a>.`);

  return {
    assunto,
    texto,
    html: emailPolia({
      preheader: assunto,
      headline: assunto,
      paragrafos,
      ctaLabel: "Abrir a Contajá",
      ctaUrl: URL_CONTAJA,
    }),
  };
}
