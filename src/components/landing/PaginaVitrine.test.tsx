import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import type { AnchorHTMLAttributes, ReactNode } from "react";
import { tiersPagos } from "@/lib/planos";
import { precoBR } from "@/components/landing/preco";

// O Link do router precisa de contexto de rota; aqui basta o <a> com o destino e
// a busca escrita no href, pra conferir pra onde cada botão leva.
vi.mock("@tanstack/react-router", () => ({
  Link: ({
    to,
    search,
    hash,
    ...rest
  }: AnchorHTMLAttributes<HTMLAnchorElement> & {
    to: string;
    search?: Record<string, string>;
    hash?: string;
  }) => (
    <a
      href={`${to}?${new URLSearchParams(search ?? {}).toString()}${hash ? `#${hash}` : ""}`}
      {...rest}
    />
  ),
}));

// O Reveal anima ao entrar na tela (IntersectionObserver), que o jsdom não tem.
vi.mock("@/components/site/Reveal", () => ({
  Reveal: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));

import { PaginaVitrine } from "@/components/landing/PaginaVitrine";

afterEach(cleanup);

function montar() {
  render(<PaginaVitrine busca={{ origem: "vitrine-online", utm_source: "meta" }} />);
  return screen.getByRole("main");
}

/** O texto da página mais o que o leitor de tela lê nos mocks e nas fotos. */
function tudoQueSeLe(main: HTMLElement): string {
  const rotulos = Array.from(main.querySelectorAll("[aria-label], [alt]")).map(
    (el) => el.getAttribute("aria-label") ?? el.getAttribute("alt") ?? "",
  );
  return [main.textContent ?? "", ...rotulos].join(" ");
}

describe("landing do Catálogo online (/vitrine-online)", () => {
  it("abre com o título aprovado pela Sil, num h1 só", () => {
    const main = montar();
    const h1 = within(main).getAllByRole("heading", { level: 1 });
    expect(h1).toHaveLength(1);
    expect(h1[0].textContent).toBe(
      "Seu catálogo online em minutos.Receba pedidos organizados automaticamente, direto no seu WhatsApp.",
    );
  });

  // Pedido da Sil (02/12/2026): "troque Vitrine por Catálogo Online". No sistema e em
  // planos.ts o nome segue "Vitrine"; se a lista do plano mudar lá e a palavra voltar
  // pra esta página, este teste avisa.
  it("chama o recurso de Catálogo online: a palavra vitrine não aparece", () => {
    const lido = tudoQueSeLe(montar());
    expect(lido).not.toMatch(/vitrine/i);
    expect(lido).toContain("Catálogo online da marca:");
    expect(lido).toContain("O Catálogo online foi feito pra você que:");
  });

  // Pedido da Sil (01/12/2026): "o único plano que deve ser mostrado é o plano de 19".
  it("mostra só o plano de entrada: Premium e Pro não aparecem na página", () => {
    const texto = montar().textContent ?? "";
    expect(texto).not.toMatch(/\bPremium\b/);
    expect(texto).not.toMatch(/\bPro\b/);
  });

  // Pedido da Sil (02/12/2026): a seção da fundadora sai desta página (segue na home).
  it("não traz a seção da fundadora", () => {
    const lido = tudoQueSeLe(montar());
    expect(lido).not.toContain("Quem fez");
    expect(lido).not.toContain("Sou a Sil");
    expect(lido).not.toContain("fundadora");
  });

  it("tira o preço de planos.ts, com o valor por dia e o anual", () => {
    const { vitrine } = tiersPagos();
    const texto = montar().textContent ?? "";
    expect(texto).toContain(`${precoBR(vitrine.precoMensal)} por mês`);
    expect(texto).toContain(`${precoBR(vitrine.precoAnual)} no ano`);
    // R$ 19,90 dividido por 30 dá R$ 0,66: "menos de R$ 0,70".
    expect(texto).toContain("Menos de R$ 0,70 por dia");
  });

  it("todo botão leva pro pagamento do plano de entrada, com a origem da landing", () => {
    const main = montar();
    const links = within(main)
      .getAllByRole("link")
      .map((a) => a.getAttribute("href") ?? "");
    expect(links.length).toBeGreaterThanOrEqual(5);
    for (const href of links) {
      expect(href).toMatch(/^\/planos\?/);
      expect(href).toContain("plano=vitrine");
      expect(href).toContain("origem=vitrine-online");
      expect(href).toContain("utm_source=meta");
      expect(href).toMatch(/#pagamento$/);
    }
    expect(links.filter((h) => h.includes("ciclo=anual"))).toHaveLength(1);
  });

  it("o pedido de exemplo fecha a conta do carrinho ao WhatsApp", () => {
    const texto = montar().textContent ?? "";
    // 147 + 49 = 196; cupom de 10% = 19,60; total 176,40; sinal de 50% = 88,20.
    expect(texto).toContain("Total: R$ 176,40");
    expect(texto).toContain("Sinal de 50% pra começar: R$ 88,20");
    expect(texto).toContain("Marina Costa · R$ 176,40");
  });
});
