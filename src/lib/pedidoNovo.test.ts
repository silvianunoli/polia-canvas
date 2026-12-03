import { describe, expect, it } from "vitest";
import {
  avisoPedidoNovo,
  lerPedidoNovo,
  linhaDoItem,
  linhaDoTotal,
  linkDaCliente,
  montarEmailPedidoNovo,
  type PedidoNovo,
} from "../../supabase/functions/_shared/pedidoNovo.ts";

const RITA: PedidoNovo = {
  cliente: "Rita Alves",
  whatsapp: "5511988880000",
  subtotal: 45,
  desconto: 0,
  total: 45,
  cupom: null,
  entregaEm: "2026-12-10",
  itens: [
    { nome: "Bolo de pote", variacao: "Belga", quantidade: 2 },
    { nome: "Brigadeiro", variacao: null, quantidade: 1 },
  ],
};

const COM_CUPOM: PedidoNovo = { ...RITA, subtotal: 50, desconto: 5, total: 45, cupom: "PRIMEIRA" };

describe("lerPedidoNovo", () => {
  it("lê a linha do banco, com numeric vindo como número ou como texto", () => {
    const pedido = lerPedidoNovo({
      cliente: " Rita Alves ",
      whatsapp: "5511988880000",
      subtotal: "50.00",
      desconto: 5,
      total: "45.00",
      cupom: "PRIMEIRA",
      entrega_em: "2026-12-10",
      itens: [{ nome: "Bolo de pote", variacao: "Belga", quantidade: 2 }],
    });
    expect(pedido).toEqual({
      cliente: "Rita Alves",
      whatsapp: "5511988880000",
      subtotal: 50,
      desconto: 5,
      total: 45,
      cupom: "PRIMEIRA",
      entregaEm: "2026-12-10",
      itens: [{ nome: "Bolo de pote", variacao: "Belga", quantidade: 2 }],
    });
  });

  it("sem cliente, cupom ou entrega, os campos ficam nulos", () => {
    const pedido = lerPedidoNovo({
      cliente: "  ",
      whatsapp: null,
      total: 10,
      itens: [{ nome: "Bolo", variacao: null, quantidade: 1 }],
    });
    expect(pedido?.cliente).toBeNull();
    expect(pedido?.cupom).toBeNull();
    expect(pedido?.entregaEm).toBeNull();
    expect(pedido?.subtotal).toBe(10);
    expect(pedido?.desconto).toBe(0);
  });

  it("linha fora do formato não vira aviso", () => {
    expect(lerPedidoNovo(null)).toBeNull();
    expect(lerPedidoNovo("pedido")).toBeNull();
    expect(lerPedidoNovo({ total: 10, itens: [] })).toBeNull();
    expect(lerPedidoNovo({ total: "x", itens: [{ nome: "Bolo", quantidade: 1 }] })).toBeNull();
    expect(lerPedidoNovo({ total: 10, itens: [{ nome: "", quantidade: 1 }] })).toBeNull();
    expect(lerPedidoNovo({ total: 10, itens: [{ nome: "Bolo", quantidade: 0 }] })).toBeNull();
  });
});

describe("linhaDoItem e linhaDoTotal", () => {
  it("o item sai como no cartão do quadro", () => {
    expect(linhaDoItem(RITA.itens[0])).toBe("2x Bolo de pote Belga");
    expect(linhaDoItem(RITA.itens[1])).toBe("1x Brigadeiro");
  });

  it("sem desconto mostra só o total", () => {
    expect(linhaDoTotal(RITA)).toMatch(/^Total: R\$\s45,00$/);
  });

  it("com cupom mostra subtotal, cupom e total", () => {
    expect(linhaDoTotal(COM_CUPOM)).toMatch(
      /^Subtotal: R\$\s50,00 · Cupom PRIMEIRA: menos R\$\s5,00 · Total: R\$\s45,00$/,
    );
    expect(linhaDoTotal({ ...COM_CUPOM, cupom: null })).toContain(" · Cupom: menos ");
  });
});

describe("linkDaCliente", () => {
  it("monta o link com o número que a loja gravou", () => {
    expect(linkDaCliente("5511988880000")).toBe("https://wa.me/5511988880000");
    expect(linkDaCliente("551133334444")).toBe("https://wa.me/551133334444");
  });

  it("número fora do padrão não vira link", () => {
    expect(linkDaCliente(null)).toBeNull();
    expect(linkDaCliente("")).toBeNull();
    expect(linkDaCliente("11988880000")).toBeNull();
    expect(linkDaCliente("5511988880000999")).toBeNull();
    expect(linkDaCliente('55119888800"><script>')).toBeNull();
  });
});

describe("avisoPedidoNovo", () => {
  it("leva o valor e a quantidade, abre os Pedidos e não leva nome de cliente", () => {
    const aviso = avisoPedidoNovo(RITA);
    expect(aviso.titulo).toBe("Pedido novo na Vitrine online");
    expect(aviso.corpo).toMatch(/^R\$\s45,00, 3 itens\. O pedido já está em Pedidos\.$/);
    expect(aviso.rota).toBe("/pedidos");
    expect(`${aviso.titulo} ${aviso.corpo}`).not.toContain("Rita");
  });

  it("acerta o singular", () => {
    const um = avisoPedidoNovo({
      ...RITA,
      itens: [{ nome: "Bolo", variacao: null, quantidade: 1 }],
    });
    expect(um.corpo).toContain(", 1 item.");
  });
});

describe("montarEmailPedidoNovo", () => {
  it("o assunto leva o valor e não leva o nome da cliente", () => {
    const { assunto } = montarEmailPedidoNovo(RITA);
    expect(assunto).toMatch(/^Pedido novo na Vitrine online: R\$\s45,00$/);
    expect(assunto).not.toContain("Rita");
  });

  it("o corpo leva cliente, itens, total, entrega e o link do WhatsApp", () => {
    const email = montarEmailPedidoNovo(RITA);
    for (const corpo of [email.texto, email.html]) {
      expect(corpo).toContain("Pedido novo de Rita Alves");
      expect(corpo).toContain("2x Bolo de pote Belga");
      expect(corpo).toContain("1x Brigadeiro");
      expect(corpo).toContain("Entrega marcada pra 10/12.");
      expect(corpo).toContain("https://wa.me/5511988880000");
      expect(corpo).toContain("Falar com Rita Alves no WhatsApp");
      expect(corpo).toContain("https://one.usepolia.com.br/pedidos");
      expect(corpo).toContain("Quero abrir os pedidos");
    }
    expect(email.texto).toMatch(/Total: R\$\s45,00/);
    expect(email.html).toMatch(/Total: R\$(\s|&nbsp;)45,00/);
  });

  it("com cupom, o desconto aparece", () => {
    const email = montarEmailPedidoNovo(COM_CUPOM);
    expect(email.texto).toContain("Cupom PRIMEIRA: menos");
    expect(email.html).toContain("Cupom PRIMEIRA: menos");
  });

  it("sem nome, sem WhatsApp e sem entrega, o e-mail sai sem buraco", () => {
    const email = montarEmailPedidoNovo({
      ...RITA,
      cliente: null,
      whatsapp: null,
      entregaEm: null,
    });
    expect(email.texto).toContain("Pedido novo na Vitrine online");
    expect(email.texto).not.toContain("wa.me");
    expect(email.html).not.toContain("wa.me");
    expect(email.texto).not.toContain("Entrega marcada");
    expect(email.texto).not.toMatch(/null|undefined/);
    expect(email.html).not.toMatch(/null|undefined/);
  });

  it("escapa o que veio da vitrine pública", () => {
    const { html, texto } = montarEmailPedidoNovo({
      ...COM_CUPOM,
      cliente: '<img src=x onerror="alert(1)">',
      cupom: "<i>X</i>",
      itens: [{ nome: "<b>Bolo</b>", variacao: "<u>Belga</u>", quantidade: 1 }],
    });
    expect(html).not.toContain("<img src=x");
    expect(html).not.toContain("<b>Bolo");
    expect(html).not.toContain("<u>Belga");
    expect(html).not.toContain("<i>X");
    expect(html).toContain("&lt;img src=x");
    expect(texto).toContain("<b>Bolo</b>");
  });

  it("copy sem exclamação, sem travessão e com saída por Configurações", () => {
    const email = montarEmailPedidoNovo(COM_CUPOM);
    const aviso = avisoPedidoNovo(COM_CUPOM);
    for (const t of [email.assunto, email.texto, aviso.titulo, aviso.corpo]) {
      expect(t).not.toMatch(/[!—–]/);
      expect(t.toLowerCase()).not.toMatch(/quanto sobra|margem|jornada|etapa|trilha/);
    }
    expect(email.texto).toContain("desligar em Configurações");
  });
});
