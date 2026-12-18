import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import type { AnchorHTMLAttributes, ReactNode } from "react";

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

const track = vi.fn();
vi.mock("@/lib/analytics", () => ({ track: (...a: unknown[]) => track(...a) }));

import { CTA, PaginaCatalogo } from "@/components/landing/catalogo/PaginaCatalogo";
import { CONTEUDO_GERAL } from "@/components/landing/catalogo/conteudo";
import { precoDoExemplo } from "@/components/landing/catalogo/calculoDeExemplo";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  track.mockClear();
});

function montar(conteudo = CONTEUDO_GERAL) {
  render(
    <PaginaCatalogo
      conteudo={conteudo}
      busca={{ origem: "vitrine-online", utm_source: "meta", fbclid: "abc" }}
    />,
  );
  return screen.getByRole("main");
}

/** O texto da página mais o que o leitor de tela lê nas telas e nas fotos. */
function tudoQueSeLe(main: HTMLElement): string {
  const rotulos = Array.from(main.querySelectorAll("[aria-label], [alt]")).map(
    (el) => el.getAttribute("aria-label") ?? el.getAttribute("alt") ?? "",
  );
  return [main.textContent ?? "", ...rotulos].join(" ");
}

const href = (a: HTMLElement) => a.getAttribute("href") ?? "";

describe("landing do catálogo virtual (/vitrine-online)", () => {
  it("tem um h1 só, com o título da Sil, e um h2 por seção", () => {
    const main = montar();
    const h1 = within(main).getAllByRole("heading", { level: 1 });
    expect(h1.map((h) => h.textContent)).toEqual([CONTEUDO_GERAL.hero.titulo]);
    expect(within(main).getAllByRole("heading", { level: 2 })).toHaveLength(12);
  });

  it("anuncia os dois preços, a economia e a cobrança anual à vista", () => {
    const texto = montar().textContent ?? "";
    expect(texto).toContain("R$ 14,90/mês");
    expect(texto).toContain("R$ 119,90/ano");
    expect(texto).toContain("Economize R$ 58,90 por ano.");
    expect(texto).toContain("33% de economia");
    expect(texto).toContain("Equivalente a R$ 9,99 por mês, com cobrança anual à vista.");
    expect(texto).toContain("R$ 119,90 cobrados anualmente.");
  });

  it("diz os limites de verdade e nunca promete ilimitado, grátis ou teste", () => {
    const lido = tudoQueSeLe(montar());
    expect(lido).toContain("Até 300 produtos cadastrados");
    expect(lido).toContain("Até quatro fotos por produto");
    expect(lido).not.toMatch(/ilimitad|sem limite/i);
    expect(lido).not.toMatch(/gr[áa]tis|teste gr/i);
    // A única menção a gratuito é a pergunta que responde "Não".
    expect(lido.match(/gratuito/gi)).toHaveLength(1);
  });

  it("não usa travessão nem as palavras vetadas no briefing e no CLAUDE.md", () => {
    const lido = tudoQueSeLe(montar());
    expect(lido).not.toContain("\u2014");
    expect(lido).not.toMatch(
      /disruptiv|ecossistema|revolucion|potencializ|tecnologia de ponta|enquanto dorme|multipliqu|\bfeira\b|\betapa|jornada|do seu jeito|no seu ritmo|no seu tempo/i,
    );
    expect(lido).not.toMatch(/\bPremium\b|\bPro\b/);
  });

  it("os CTAs gerais descem pros preços e só os dois de assinar vão pro pagamento", () => {
    const main = montar();
    for (const a of within(main).getAllByRole("link", { name: CTA }))
      expect(href(a)).toBe("#planos");
    expect(href(within(main).getByRole("link", { name: "Quero criar meu catálogo" }))).toBe(
      "#planos",
    );
    expect(main.querySelector("#planos")).not.toBeNull();

    for (const ciclo of ["mensal", "anual"]) {
      const destino = href(within(main).getByRole("link", { name: `Assinar ${ciclo}` }));
      expect(destino).toMatch(/^\/planos\?/);
      expect(destino).toContain("plano=vitrine");
      expect(destino).toContain(`ciclo=${ciclo}`);
      expect(destino).toContain("origem=vitrine-online");
      expect(destino).toContain("utm_source=meta");
      expect(destino).not.toContain("fbclid");
      expect(destino).toMatch(/#pagamento$/);
    }
  });

  it("o catálogo demonstrativo abre a loja configurada, em outra aba e medido", () => {
    const main = montar();
    const links = within(main).getAllByRole("link", { name: /Conhecer catálogo demonstrativo/ });
    expect(links).toHaveLength(2);
    for (const a of links) {
      expect(href(a)).toBe(CONTEUDO_GERAL.demo.url);
      expect(a.getAttribute("target")).toBe("_blank");
      expect(a.getAttribute("data-track")).toBe("catalogo_demo_clicado");
    }
  });

  it("mostra os nove segmentos, e só vira link o que já tem página", () => {
    const nomes = CONTEUDO_GERAL.segmentos.map((s) => s.nome);
    expect(nomes).toHaveLength(9);
    expect(nomes).toContain("Impressão 3D");
    expect(nomes).toContain("Sublimação");
    const main = montar();
    for (const nome of nomes) {
      const h3 = within(main).getByRole("heading", { level: 3, name: nome });
      expect(h3.closest("a")).toBeNull();
    }
    cleanup();

    const comLink = {
      ...CONTEUDO_GERAL,
      segmentos: [{ ...CONTEUDO_GERAL.segmentos[0], href: "/catalogo-para-croche" }],
    };
    const h3 = within(montar(comLink)).getByRole("heading", { level: 3, name: nomes[0] });
    expect(h3.closest("a")?.getAttribute("href")).toBe("/catalogo-para-croche");
  });

  it("o preço do exemplo é o mesmo na loja, no pedido e na calculadora", () => {
    const [produto] = CONTEUDO_GERAL.loja.produtos;
    expect(precoDoExemplo()).toBe(produto.preco);
    // A mensagem usa espaço que não quebra depois de "R$".
    const texto = (montar().textContent ?? "").replaceAll("\u00a0", " ");
    expect(texto).toContain("Total: R$ 89,90");
    expect(texto).toContain("7 dias úteis");
  });

  it("registra a chegada nos preços uma vez só", () => {
    const vigias: Array<{ cb: IntersectionObserverCallback; el?: Element }> = [];
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        v: (typeof vigias)[number];
        constructor(cb: IntersectionObserverCallback) {
          this.v = { cb };
          vigias.push(this.v);
        }
        observe(el: Element) {
          this.v.el ??= el;
        }
        disconnect() {
          this.v.el = undefined;
        }
      },
    );
    montar();
    const doPreco = vigias.filter((v) => v.el?.id === "planos");
    expect(doPreco).toHaveLength(1);
    const chega = () => {
      if (doPreco[0].el)
        doPreco[0].cb(
          [{ isIntersecting: true } as IntersectionObserverEntry],
          {} as IntersectionObserver,
        );
    };
    chega();
    chega();
    expect(track).toHaveBeenCalledTimes(1);
    expect(track).toHaveBeenCalledWith("catalogo_precos_vistos", { landing: "vitrine-online" });
  });
});
