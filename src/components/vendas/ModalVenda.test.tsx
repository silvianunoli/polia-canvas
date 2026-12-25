import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { VendaLinha } from "./dados";

const receberVenda = vi.hoisted(() => vi.fn());
const cancelarVenda = vi.hoisted(() => vi.fn());
vi.mock("./dados", () => ({ receberVenda, cancelarVenda }));

import { ModalVenda } from "./ModalVenda";

const venda = {
  id: "v1",
  canal: "tiktok_shop",
  data: "2026-12-23",
  status: "a_receber",
  clienteId: null,
  clienteNome: null,
  subtotal: 49.9,
  desconto: 0,
  frete: 0,
  taxaCanal: 8.99,
  custoEnvio: 0,
  total: 49.9,
  observacao: "Pedido 1 do TikTok Shop",
  itens: [
    {
      produtoId: null,
      produtoNome: "Caderno Pontilhado Wire-o A5",
      variacao: "Padrão",
      quantidade: 1,
      precoUnitario: 49.9,
      custoUnitario: null,
    },
  ],
} as unknown as VendaLinha;

function abrir(status: VendaLinha["status"] = "a_receber") {
  const onClose = vi.fn();
  const onMudou = vi.fn();
  render(<ModalVenda venda={{ ...venda, status }} onClose={onClose} onMudou={onMudou} />);
  return { onClose, onMudou };
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("ModalVenda", () => {
  it("marca como recebida pelo painel", async () => {
    receberVenda.mockResolvedValue({ error: null });
    const { onMudou } = abrir();
    expect(screen.getByRole("dialog", { name: "Venda de 23/12/2026" })).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Marcar como recebida" }));
    expect(receberVenda).toHaveBeenCalledWith("v1", expect.any(String));
    expect(onMudou).toHaveBeenCalledOnce();
  });

  it("só cancela depois da confirmação aberta por cima do painel", async () => {
    cancelarVenda.mockResolvedValue({ error: null });
    const { onMudou, onClose } = abrir();
    await userEvent.click(screen.getByRole("button", { name: "Cancelar venda" }));
    expect(cancelarVenda).not.toHaveBeenCalled();
    expect(screen.getByText("Cancelar esta venda?")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Cancelar venda" }));
    expect(cancelarVenda).toHaveBeenCalledWith("v1");
    expect(onMudou).toHaveBeenCalledOnce();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("venda cancelada só oferece fechar", () => {
    abrir("cancelada");
    expect(screen.queryByRole("button", { name: "Cancelar venda" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Marcar como recebida" })).toBeNull();
    expect(screen.getAllByRole("button", { name: "Fechar" }).length).toBeGreaterThan(0);
  });

  it("diz de onde veio a taxa do TikTok Shop e esconde na cancelada", () => {
    const mostrar = (extra: Partial<VendaLinha>) => {
      cleanup();
      render(<ModalVenda venda={{ ...venda, ...extra }} onClose={vi.fn()} onMudou={vi.fn()} />);
    };
    mostrar({});
    expect(screen.getByText("Taxa estimada do TikTok Shop")).toBeTruthy();
    mostrar({ taxaOrigem: "prevista" });
    expect(screen.getByText("Taxa prevista pelo TikTok Shop")).toBeTruthy();
    mostrar({ taxaOrigem: "real" });
    expect(screen.getByText("Taxa do TikTok Shop")).toBeTruthy();
    mostrar({ status: "cancelada" });
    expect(screen.queryByText(/^Taxa/)).toBeNull();
  });
});
