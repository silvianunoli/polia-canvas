import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ExcluirComConfirmacao } from "./ExcluirComConfirmacao";

afterEach(cleanup);

const pergunta = "Excluir este banner da loja? Ele sai na hora.";

describe("ExcluirComConfirmacao", () => {
  it("a lixeira pergunta antes e, confirmando, grava na hora", async () => {
    const onConfirmar = vi.fn(async () => true);
    render(
      <ExcluirComConfirmacao
        rotulo="Excluir o banner 1"
        pergunta={pergunta}
        onConfirmar={onConfirmar}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Excluir o banner 1" }));
    expect(screen.getByText(pergunta)).toBeTruthy();
    expect(onConfirmar).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: /^Excluir$/ }));
    expect(onConfirmar).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(pergunta)).toBeNull();
  });

  it("cancelar não grava nada", async () => {
    const onConfirmar = vi.fn(async () => true);
    render(
      <ExcluirComConfirmacao
        rotulo="Excluir o banner 1"
        pergunta={pergunta}
        onConfirmar={onConfirmar}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Excluir o banner 1" }));
    await userEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(onConfirmar).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Excluir o banner 1" })).toBeTruthy();
  });

  it("se a gravação falha, a pergunta continua aberta pra tentar de novo", async () => {
    const onConfirmar = vi.fn(async () => false);
    render(
      <ExcluirComConfirmacao
        rotulo="Excluir o banner 1"
        pergunta={pergunta}
        onConfirmar={onConfirmar}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Excluir o banner 1" }));
    await userEvent.click(screen.getByRole("button", { name: /^Excluir$/ }));
    expect(screen.getByText(pergunta)).toBeTruthy();
  });
});
