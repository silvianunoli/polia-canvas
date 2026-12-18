import { describe, expect, it } from "vitest";
import {
  cnpjValido,
  cpfValido,
  formatarDocumento,
  tipoDocumento,
} from "../../supabase/functions/_shared/documentoFiscal";
import {
  CHAVE_CAMPO_DOCUMENTO,
  diaDeEmitir,
  documentoDaCliente,
  documentoDoCampo,
  faturaGeraNota,
  faturasSemNota,
  mesAnterior,
  precisaAvisar,
  separarNumero,
  statusAposReembolso,
  tipoDeReembolso,
  type LinhaDaFila,
} from "../../supabase/functions/_shared/notaFiscalRegras";
import { dadosDaNota, montarEmailNotas } from "../../supabase/functions/_shared/emailNotas";

// PAY-66 (17/12/2026): fila de notas emitidas à mão na Contajá.

describe("documento fiscal", () => {
  it("aceita CPF e CNPJ com dígito verificador certo, com ou sem máscara", () => {
    expect(cpfValido("529.982.247-25")).toBe(true);
    expect(cpfValido("52998224725")).toBe(true);
    expect(cnpjValido("11.222.333/0001-81")).toBe(true);
    expect(tipoDocumento("52998224725")).toBe("cpf");
    expect(tipoDocumento("11222333000181")).toBe("cnpj");
  });

  it("recusa dígito errado, sequência repetida e tamanho errado", () => {
    expect(cpfValido("529.982.247-26")).toBe(false);
    expect(cpfValido("111.111.111-11")).toBe(false);
    expect(cnpjValido("11.222.333/0001-82")).toBe(false);
    expect(tipoDocumento("1234")).toBeNull();
    expect(tipoDocumento("")).toBeNull();
  });

  it("formata enquanto digita", () => {
    expect(formatarDocumento("529982")).toBe("529.982");
    expect(formatarDocumento("52998224725")).toBe("529.982.247-25");
    expect(formatarDocumento("11222333000181")).toBe("11.222.333/0001-81");
    expect(formatarDocumento("112223330001819999")).toBe("11.222.333/0001-81");
  });
});

describe("faturaGeraNota", () => {
  it("emite só fatura paga em real com valor", () => {
    expect(faturaGeraNota({ status: "paid", amount_paid: 2990, currency: "brl" })).toBe(true);
    expect(faturaGeraNota({ status: "paid", amount_paid: 0, currency: "brl" })).toBe(false);
    expect(faturaGeraNota({ status: "open", amount_paid: 2990, currency: "brl" })).toBe(false);
    expect(faturaGeraNota({ status: "paid", amount_paid: 2990, currency: "usd" })).toBe(false);
  });
});

describe("tipoDeReembolso", () => {
  it("reembolso inteiro cancela a nota", () => {
    expect(tipoDeReembolso({ amount: 2990, amount_refunded: 2990, refunded: true })).toBe("total");
    expect(tipoDeReembolso({ amount: 2990, amount_refunded: 2990 })).toBe("total");
  });
  it("reembolso de parte do valor não cancela (NFS-e não cancela pela metade)", () => {
    expect(tipoDeReembolso({ amount: 2990, amount_refunded: 1000, refunded: false })).toBe(
      "parcial",
    );
  });
  it("sem valor devolvido não faz nada", () => {
    expect(tipoDeReembolso({ amount: 2990, amount_refunded: 0, refunded: false })).toBe("nenhum");
  });
});

describe("statusAposReembolso", () => {
  it("antes de emitir sai da fila; depois de emitir pede o cancelamento", () => {
    expect(statusAposReembolso("pendente")).toBe("cancelada");
    expect(statusAposReembolso("emitida")).toBe("a_cancelar");
    expect(statusAposReembolso("cancelada")).toBeNull();
    expect(statusAposReembolso("a_cancelar")).toBeNull();
  });
});

describe("diaDeEmitir", () => {
  const ms = (iso: string) => Date.parse(iso);
  it("espera os 7 dias de garantia", () => {
    expect(diaDeEmitir(ms("2026-12-05T12:00:00-03:00"))).toBe("2026-12-13");
  });
  it("nunca passa do último dia do mês do pagamento", () => {
    expect(diaDeEmitir(ms("2026-12-28T12:00:00-03:00"))).toBe("2026-12-31");
    expect(diaDeEmitir(ms("2027-02-25T12:00:00-03:00"))).toBe("2027-02-28");
  });
  it("conta o dia de Brasília, não o do servidor", () => {
    expect(diaDeEmitir(ms("2027-01-01T01:00:00Z"))).toBe("2026-12-31");
  });
});

describe("precisaAvisar", () => {
  const linha: LinhaDaFila = {
    status: "pendente",
    pago_em: "2026-12-28T15:00:00Z",
    avisar_em: "2026-12-31",
    avisada_em: null,
  };
  it("só a partir do dia marcado", () => {
    expect(precisaAvisar(linha, "2026-12-30")).toBe(false);
    expect(precisaAvisar(linha, "2026-12-31")).toBe(true);
  });
  it("linha antiga sem dia marcado já vale", () => {
    expect(precisaAvisar({ ...linha, avisar_em: null }, "2026-12-30")).toBe(true);
  });
  it("relembra nos dias 1 e 4 o que ficou do mês anterior", () => {
    const avisada = { ...linha, avisada_em: "2026-12-31T12:00:00Z" };
    expect(precisaAvisar(avisada, "2027-01-01")).toBe(true);
    expect(precisaAvisar(avisada, "2027-01-02")).toBe(false);
    expect(precisaAvisar(avisada, "2027-01-04")).toBe(true);
    expect(precisaAvisar(avisada, "2026-12-31")).toBe(false);
  });
  it("cancelamento avisa uma vez", () => {
    const cancelar = { ...linha, status: "a_cancelar" as const };
    expect(precisaAvisar(cancelar, "2026-12-29")).toBe(true);
    expect(precisaAvisar({ ...cancelar, avisada_em: "2026-12-29T12:00:00Z" }, "2027-01-01")).toBe(
      false,
    );
  });
  it("emitida e cancelada não entram", () => {
    expect(precisaAvisar({ ...linha, status: "emitida" }, "2027-01-01")).toBe(false);
    expect(precisaAvisar({ ...linha, status: "cancelada" }, "2027-01-01")).toBe(false);
  });
});

describe("documentoDaCliente", () => {
  it("lê o Tax ID do Stripe", () => {
    expect(documentoDaCliente([{ type: "br_cpf", value: "529.982.247-25" }], {})).toBe(
      "52998224725",
    );
  });
  it("cai pro metadata quando não tem Tax ID", () => {
    expect(documentoDaCliente([], { cpf_cnpj: "11.222.333/0001-81" })).toBe("11222333000181");
  });
  it("ignora documento inválido e tipo de outro país", () => {
    expect(documentoDaCliente([{ type: "eu_vat", value: "DE123" }], {})).toBeNull();
    expect(documentoDaCliente([{ type: "br_cpf", value: "11111111111" }], null)).toBeNull();
  });
});

describe("separarNumero", () => {
  it("tira o número do fim da linha", () => {
    expect(separarNumero("Rua das Flores, 123")).toEqual({ rua: "Rua das Flores", numero: "123" });
    expect(separarNumero("Av. Paulista 1000")).toEqual({ rua: "Av. Paulista", numero: "1000" });
    expect(separarNumero("Rua A, nº 45B")).toEqual({ rua: "Rua A", numero: "45B" });
  });
  it("sem número vira S/N", () => {
    expect(separarNumero("Estrada do Sítio")).toEqual({ rua: "Estrada do Sítio", numero: "S/N" });
  });
});

describe("documentoDoCampo (campo do Checkout público)", () => {
  it("lê o CPF digitado no campo próprio", () => {
    expect(
      documentoDoCampo([{ key: CHAVE_CAMPO_DOCUMENTO, numeric: { value: "52998224725" } }]),
    ).toBe("52998224725");
  });
  it("número que não fecha o dígito vira nota sem documento, não nota errada", () => {
    expect(
      documentoDoCampo([{ key: CHAVE_CAMPO_DOCUMENTO, numeric: { value: "52998224726" } }]),
    ).toBeNull();
  });
  it("sessão sem o campo (compra antiga) não quebra", () => {
    expect(documentoDoCampo([])).toBeNull();
    expect(documentoDoCampo(undefined)).toBeNull();
    expect(documentoDoCampo([{ key: "outro", text: { value: "52998224725" } }])).toBeNull();
  });
});

describe("conferência do dia 1", () => {
  const fatura = {
    id: "in_1",
    status: "paid",
    amount_paid: 3990,
    currency: "brl",
    pagoEmMs: Date.parse("2026-12-31T22:00:00-03:00"),
  };
  it("acha o mês anterior, inclusive na virada do ano", () => {
    expect(mesAnterior("2027-01-01")).toBe("2026-12");
    expect(mesAnterior("2026-12-01")).toBe("2026-11");
  });
  it("aponta só o que foi pago no mês e não está na fila", () => {
    expect(faturasSemNota([fatura], new Set(), "2026-12")).toHaveLength(1);
    expect(faturasSemNota([fatura], new Set(["in_1"]), "2026-12")).toHaveLength(0);
    expect(faturasSemNota([fatura], new Set(), "2027-01")).toHaveLength(0);
    expect(faturasSemNota([{ ...fatura, amount_paid: 0 }], new Set(), "2026-12")).toHaveLength(0);
  });
  it("entra no e-mail", () => {
    const e = montarEmailNotas(
      [],
      [],
      [{ valorCentavos: 3990, pagoEm: "2026-12-31", linkStripe: "https://x.test/in_1" }],
    );
    expect(e.assunto).toBe("1 pagamento fora da fila");
    expect(e.texto).toContain("31/12/2026, R$ 39,90");
  });
});

describe("e-mail da nota pra emitir", () => {
  const nota = {
    nome: "Ana <Souza>",
    documento: "52998224725",
    email: "ana@exemplo.com",
    endereco: {
      line1: "Rua das Flores, 123",
      line2: "Apto 4, Bela Vista",
      city: "São Paulo",
      state: "SP",
      postal_code: "01310-100",
    },
    valorCentavos: 3990,
    pagoEm: "2026-12-05",
    linkStripe: "https://dashboard.stripe.com/customers/cus_1",
  };

  it("traz os dados na ordem da Contajá", () => {
    const linhas = Object.fromEntries(dadosDaNota(nota));
    expect(linhas["CPF"]).toBe("529.982.247-25");
    expect(linhas["Logradouro"]).toBe("Rua das Flores");
    expect(linhas["Número"]).toBe("123");
    expect(linhas["Valor"]).toBe("R$ 39,90");
    expect(linhas["Descrição"]).toContain("12/2026");
  });

  it("sem documento, diz que falta", () => {
    const linhas = Object.fromEntries(dadosDaNota({ ...nota, documento: null }));
    expect(linhas["CPF"]).toContain("sem documento");
  });

  it("assunto conta o que há e o HTML escapa o nome", () => {
    const e = montarEmailNotas([nota], [{ ...nota, numeroNota: "7" }]);
    expect(e.assunto).toBe("1 nota pra emitir e 1 nota pra cancelar");
    expect(e.html).toContain("Ana &lt;Souza&gt;");
    expect(e.html).not.toContain("Ana <Souza>");
    expect(e.texto).toContain("NFS-e nº 7");
  });
});
