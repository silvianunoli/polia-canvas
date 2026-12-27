import { createHmac } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  avisoAutenticoShopee,
  dataDoPedidoShopee,
  itensDoPedidoShopee,
  observacaoDoPedidoShopee,
  pedidoDoAvisoShopee,
  statusVendaShopee,
  taxaPeloRepasseShopee,
} from "../../supabase/functions/_shared/shopee.ts";
import {
  detalhesPedidosShopee,
  pedidosAlteradosShopee,
  repasseDoPedidoShopee,
} from "../../supabase/functions/_shared/shopeeCliente.ts";

const cred = { partnerId: "1", partnerKey: "chave-de-mentira", ambiente: "teste" as const };
const loja = { accessToken: "tok", shopId: "99" };
afterEach(() => vi.unstubAllGlobals());

describe("aviso assinado", () => {
  const url = "https://x.supabase.co/functions/v1/shopee-webhook";
  const corpoCru =
    '{"code":3,"shop_id":99,"data":{"ordersn":"261223ABC","status":"READY_TO_SHIP"}}';
  const assinatura = createHmac("sha256", "k").update(`${url}|${corpoCru}`).digest("hex");

  it("aceita só a assinatura do endereço e do corpo exatos", async () => {
    const ok = { chave: "k", url, corpoCru, assinatura };
    expect(await avisoAutenticoShopee(ok)).toBe(true);
    expect(await avisoAutenticoShopee({ ...ok, corpoCru: corpoCru + " " })).toBe(false);
    expect(await avisoAutenticoShopee({ ...ok, chave: "outra" })).toBe(false);
    expect(await avisoAutenticoShopee({ ...ok, chave: "" })).toBe(false);
    expect(await avisoAutenticoShopee({ ...ok, assinatura: null })).toBe(false);
  });

  it("lê o pedido do code 3 e ignora o resto", () => {
    expect(pedidoDoAvisoShopee(JSON.parse(corpoCru))).toEqual({
      shopId: "99",
      pedidoId: "261223ABC",
    });
    expect(pedidoDoAvisoShopee({ code: 4, shop_id: 99, data: { ordersn: "A" } })).toBeNull();
    expect(pedidoDoAvisoShopee({ code: 3, shop_id: 99, data: { ordersn: "A,B" } })).toBeNull();
    expect(pedidoDoAvisoShopee({ code: 3, shop_id: 99, data: null })).toBeNull();
    expect(pedidoDoAvisoShopee(null)).toBeNull();
  });
});

describe("pedido vira venda", () => {
  it("só pago entra; pedido de cancelamento não mexe", () => {
    for (const s of ["INVOICE_PENDING", "READY_TO_SHIP", "SHIPPED", "COMPLETED"])
      expect(statusVendaShopee(s)).toBe("a_receber");
    expect(statusVendaShopee("CANCELLED")).toBe("cancelada");
    for (const s of ["UNPAID", "IN_CANCEL", "TO_RETURN", undefined])
      expect(statusVendaShopee(s)).toBeNull();
  });

  it("liga pela variação, tira unidade cancelada e usa o preço com desconto", () => {
    const itens = itensDoPedidoShopee(
      {
        item_list: [
          {
            item_id: 10,
            model_id: 0,
            item_name: "Lisa",
            model_quantity_purchased: 2,
            model_original_price: 50,
            model_discounted_price: 45,
          },
          {
            item_id: 11,
            model_id: 7,
            item_name: "Cor",
            model_name: "Azul",
            model_quantity_purchased: 3,
            cancelled_qty: 1,
            model_original_price: 60,
            model_discounted_price: 60,
          },
          {
            item_id: 12,
            model_id: 0,
            item_name: "Combo",
            model_quantity_purchased: 1,
            model_original_price: 30,
            model_discounted_price: 0,
          },
          {
            item_id: 13,
            model_id: 0,
            item_name: "Fora",
            model_quantity_purchased: 1,
            cancelled_qty: 1,
            model_original_price: 5,
          },
        ],
      },
      new Map([
        ["10", "sku-a"],
        ["11:7", "sku-b"],
      ]),
    );
    expect(itens.map((i) => [i.sku_id, i.variacao, i.quantidade, i.preco_unitario])).toEqual([
      ["sku-a", null, 2, 45],
      ["sku-b", "Azul", 2, 60],
      [null, null, 1, 30],
    ]);
    // 90 + 120 + 30 = 240
    expect(taxaPeloRepasseShopee(itens, 191.4)).toBe(48.6);
    expect(taxaPeloRepasseShopee(itens, 250)).toBe(0);
    expect(taxaPeloRepasseShopee(itens, 0)).toBeNull();
    expect(taxaPeloRepasseShopee(itens, null)).toBeNull();
    expect(observacaoDoPedidoShopee("P1", itens, "regra")).toBe(
      "Pedido P1 da Shopee · taxa estimada pela regra cadastrada · sem produto ligado: Combo",
    );
  });

  it("a data é a do pagamento, no dia de Brasília", () => {
    const s = Date.parse("2026-12-24T01:30:00Z") / 1000;
    expect(dataDoPedidoShopee({ pay_time: s, create_time: 1 })).toBe("2026-12-23");
    expect(dataDoPedidoShopee({ pay_time: null, create_time: s })).toBe("2026-12-23");
  });
});

describe("chamadas de pedido", () => {
  const resposta = (response: unknown) => {
    const f = vi.fn(async (_url: string) => new Response(JSON.stringify({ error: "", response })));
    vi.stubGlobal("fetch", f);
    return f;
  };

  it("lista por alteração e não repete o mesmo cursor", async () => {
    const f = resposta({ more: true, next_cursor: "c1", order_list: [{ order_sn: "A" }] });
    const p = { ...loja, de: 1, ate: 2 };
    expect(await pedidosAlteradosShopee(cred, { ...p, cursor: "" })).toEqual({
      ids: ["A"],
      proximo: "c1",
      error: null,
    });
    expect((await pedidosAlteradosShopee(cred, { ...p, cursor: "c1" })).proximo).toBeNull();
    expect(new URL(f.mock.calls[0][0]).searchParams.get("time_range_field")).toBe("update_time");
  });

  it("o detalhe não pede dado da compradora", async () => {
    const f = resposta({ order_list: [{ order_sn: "A" }] });
    await detalhesPedidosShopee(cred, { ...loja, ids: ["A", "B"] });
    const q = new URL(f.mock.calls[0][0]).searchParams;
    expect(q.get("order_sn_list")).toBe("A,B");
    expect(q.get("response_optional_fields")).toBe("item_list,pay_time");
  });

  it("lê o repasse previsto", async () => {
    resposta({ order_income: { escrow_amount: 41.5 } });
    expect(await repasseDoPedidoShopee(cred, { ...loja, pedidoId: "A" })).toEqual({
      repasse: 41.5,
      devolucao: false,
      error: null,
    });
    resposta({});
    expect((await repasseDoPedidoShopee(cred, { ...loja, pedidoId: "A" })).repasse).toBeNull();
  });
});
