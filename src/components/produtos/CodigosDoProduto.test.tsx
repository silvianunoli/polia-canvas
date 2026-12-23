import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { eanInterno, eanValido, type Codigos } from "@/lib/codigosProduto";
import type { VariacaoComCodigos } from "./codigosDados";

const lerCodigosEmUso = vi.hoisted(() => vi.fn());
vi.mock("./codigosDados", () => ({ lerCodigosEmUso }));

import { CodigosDoProduto } from "./CodigosDoProduto";

function Tela({ nome = "Caneca de lua", sku = "", variacoes = [] as VariacaoComCodigos[] }) {
  const [valor, setValor] = useState<Codigos>({ sku, ean: "" });
  const [lista, setLista] = useState(variacoes);
  return (
    <CodigosDoProduto
      userId="u"
      nome={nome}
      valor={valor}
      onMudar={setValor}
      variacoes={lista}
      onMudarVariacao={(chave, c) =>
        setLista((l) => l.map((v) => (v.chave === chave ? { ...v, ...c } : v)))
      }
    />
  );
}

const campo = (nome: string | RegExp) => screen.getByLabelText(nome) as HTMLInputElement;
const botao = (nome: string) => screen.getByRole("button", { name: nome }) as HTMLButtonElement;

describe("CodigosDoProduto", () => {
  beforeEach(() => {
    lerCodigosEmUso.mockReset();
    lerCodigosEmUso.mockResolvedValue({ skus: new Set(), eans: new Set() });
  });

  it("gera o SKU do produto e das variações sem trocar o que já existe", async () => {
    render(
      <Tela
        sku="MEU-1"
        variacoes={[
          { chave: "a", nome: "Azul", sku: "", ean: "" },
          { chave: "b", nome: "Rosa", sku: "R-9", ean: "" },
        ]}
      />,
    );
    fireEvent.click(botao("Gerar SKU"));
    await waitFor(() => expect(campo("SKU de Azul").value).toBe("MEU-1-AZU"));
    expect(campo("Código (SKU)").value).toBe("MEU-1");
    expect(campo("SKU de Rosa").value).toBe("R-9");
    expect(campo("EAN de Azul").value).toBe("");
    expect(botao("Gerar SKU").disabled).toBe(true);
  });

  it("gera EAN de uso interno e avisa que não é o oficial", async () => {
    render(<Tela />);
    fireEvent.click(botao("Gerar EAN"));
    await waitFor(() => expect(campo(/^EAN/).value).not.toBe(""));
    expect(eanValido(campo(/^EAN/).value)).toBe(true);
    expect(eanInterno(campo(/^EAN/).value)).toBe(true);
    expect(screen.getByText(/emitido pela GS1 Brasil/)).toBeTruthy();
  });

  it("avisa quando o EAN digitado não confere", () => {
    render(<Tela />);
    fireEvent.change(campo(/^EAN/), { target: { value: "4006381333932" } });
    expect(screen.getByText("Esse EAN não confere.")).toBeTruthy();
  });

  it("sem nome não gera SKU; falha de leitura não preenche nada", async () => {
    lerCodigosEmUso.mockResolvedValue(null);
    render(<Tela nome="" />);
    expect(botao("Gerar SKU").disabled).toBe(true);
    fireEvent.click(botao("Gerar EAN"));
    expect((await screen.findByRole("alert")).textContent).toContain("não conseguiu gerar");
    expect(campo(/^EAN/).value).toBe("");
  });
});
