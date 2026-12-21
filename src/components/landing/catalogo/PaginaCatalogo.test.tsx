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

import { CTA, PaginaCatalogo, REFORCO } from "@/components/landing/catalogo/PaginaCatalogo";
import { CONTEUDO_GERAL } from "@/components/landing/catalogo/conteudo";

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
  it("tem um h1 só, com o título da Sil, e as seis seções do briefing", () => {
    const main = montar();
    const h1 = within(main).getAllByRole("heading", { level: 1 });
    expect(h1.map((h) => h.textContent)).toEqual([CONTEUDO_GERAL.hero.titulo]);
    // Diagnóstico, transformação, benefícios, oferta, e a sexta em duas partes
    // (perguntas e fecho).
    expect(
      within(main)
        .getAllByRole("heading", { level: 2 })
        .map((h) => h.textContent),
    ).toEqual([
      "Quantas oportunidades de venda podem estar esperando uma resposta sua?",
      "Enquanto você cuida do seu negócio, seu catálogo continua trabalhando.",
      "Seu negócio pode ser pequeno. A experiência de compra das suas clientes não precisa ser.",
      "Tudo o que você precisa para profissionalizar suas vendas por menos de R$ 15 por mês.",
      "Perguntas frequentes",
      "Seu talento merece uma vitrine que nunca fecha.",
    ]);
  });

  it("o topo tem só apoio, título, uma frase, botão e preço, e o catálogo vem antes do demonstrativo", () => {
    const topo = montar().querySelector("section") as HTMLElement;
    // Ordem do celular pedida pela Sil em 19/12/2026: é a ordem do código.
    const ordem = Array.from(topo.querySelectorAll("h1, p, a, figure"))
      .filter((el) => !el.closest("figure") || el.tagName === "FIGURE")
      .map((el) => (el.tagName === "FIGURE" ? "catálogo" : (el.textContent ?? "").trim()));
    expect(ordem).toEqual([
      "Catálogo virtual inteligente",
      "Seu negócio aberto 24 horas por dia. Mesmo enquanto você dorme.",
      "Automatize seus pedidos pelo WhatsApp com um catálogo virtual personalizado para sua marca.",
      CTA,
      "R$ 14,90/mês · 7 dias de garantia",
      "catálogo",
      "Conhecer catálogo demonstrativo (abre em outra aba)",
    ]);
  });

  it("fecha com a promessa central", () => {
    const texto = montar().textContent ?? "";
    // A promessa central fecha a página; o topo ficou só com título, uma frase e botões.
    expect(texto.split(REFORCO)).toHaveLength(2);
    expect(texto).toContain(
      "O problema não é vender pelo WhatsApp. É precisar fazer tudo por ele.",
    );
    expect(texto).toContain("Empreender já exige muito de você. Vender pode ser mais simples.");
  });

  it("anuncia os dois preços, a economia e a cobrança anual à vista", () => {
    const texto = montar().textContent ?? "";
    expect(texto).toContain("R$ 14,90/mês · 7 dias de garantia");
    expect(texto).toContain("R$ 119,90/ano");
    expect(texto).toContain("Economize R$ 58,90 por ano.");
    expect(texto).toContain("Aproximadamente 33% de economia");
    expect(texto).toContain("Equivalente a R$ 9,99 por mês. Cobrança anual à vista.");
    expect(texto).toContain("A partir de R$ 14,90 no plano mensal.");
    expect(texto).toContain("Pagamento seguro via Stripe.");
  });

  it("diz os limites de verdade e nunca promete ilimitado, grátis ou teste", () => {
    const lido = tudoQueSeLe(montar());
    expect(lido).toContain("Até 300 produtos cadastrados");
    expect(lido).toContain("Até quatro fotografias por produto");
    expect(lido).not.toMatch(/ilimitad|sem limite/i);
    expect(lido).not.toMatch(/gr[áa]tis|gratuit|teste gr/i);
  });

  it("não inventa venda fechada, pagamento aprovado nem resultado garantido", () => {
    const lido = tudoQueSeLe(montar());
    expect(lido).not.toMatch(/venda (conclu[íi]da|realizada)|pagamento (aprovado|confirmado)/i);
    expect(lido).not.toMatch(/garanti(mos|do|da)\b|dobr(e|ar) (suas|as) vendas|fature/i);
    // Quem cobra a venda é a dona; o Stripe só aparece ligado à assinatura.
    expect(lido.match(/Stripe/g)).toHaveLength(1);
  });

  it("não usa travessão nem o vocabulário vetado no CLAUDE.md", () => {
    const lido = tudoQueSeLe(montar());
    expect(lido).not.toContain("\u2014");
    expect(lido).not.toMatch(
      /disruptiv|ecossistema|revolucion|\bfeira\b|\betapa|jornada|do seu jeito|no seu ritmo|no seu tempo/i,
    );
    expect(lido).not.toMatch(/\bPremium\b|\bPro\b/);
  });

  it("os CTAs gerais descem pros preços e só os dois de assinar vão pro pagamento", () => {
    const main = montar();
    const gerais = within(main).getAllByRole("link", { name: CTA });
    expect(gerais).toHaveLength(2);
    for (const a of gerais) expect(href(a)).toBe("#planos");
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
    const links = [
      within(main).getByRole("link", { name: /Conhecer catálogo demonstrativo/ }),
      within(main).getByRole("link", { name: /Explorar catálogo demonstrativo/ }),
    ];
    for (const a of links) {
      expect(href(a)).toBe(CONTEUDO_GERAL.demo.url);
      expect(a.getAttribute("target")).toBe("_blank");
      expect(a.getAttribute("data-track")).toBe("catalogo_demo_clicado");
    }
  });

  it("mostra a compra em cinco telas, e a quinta é a mensagem de verdade", () => {
    const main = montar();
    const faixa = within(main).getByRole("list", { name: "A compra no catálogo, em cinco telas" });
    const passos = within(faixa).getAllByRole("listitem");
    expect(passos.map((p) => p.textContent?.replace(/^\d/, "").trim().split("*")[0])).toEqual([
      "Acessa o catálogo",
      "Conhece os produtos",
      "Escolhe as opções",
      "Monta o carrinho",
      expect.stringMatching(/^Envia o pedido pelo WhatsApp/),
    ]);
    expect(within(faixa).getAllByRole("img")).toHaveLength(5);
    // A mensagem usa espaço que não quebra depois de "R$".
    const texto = (faixa.textContent ?? "").replaceAll("\u00a0", " ");
    expect(texto).toContain("Pedido pela loja da Doces da Ana");
    expect(texto).toContain("Caixa de brigadeiros gourmet, 6 un., Sortida x1");
    expect(texto).toContain("Sinal de 50% pra começar");
  });

  it("as cinco perguntas viram um pedido só, com valor, cor e prazo", () => {
    const main = montar();
    for (const p of CONTEUDO_GERAL.perguntasRepetidas) expect(main.textContent).toContain(`“${p}”`);
    const pedido = within(main).getByRole("img", { name: /^Pedido ilustrativo organizado/ });
    expect(pedido.getAttribute("aria-label")).toContain("cor Bege, prazo de 7 dias úteis");
    expect(pedido.textContent).toContain("R$ 89,90");
  });

  it("mostra os nove segmentos, e só vira link o que já tem página", () => {
    const nomes = CONTEUDO_GERAL.segmentos.map((s) => s.nome);
    expect(nomes).toHaveLength(9);
    expect(nomes).toContain("Impressão 3D");
    expect(nomes).toContain("Sublimação");
    const main = montar();
    for (const nome of nomes) {
      const h4 = within(main).getByRole("heading", { level: 4, name: nome });
      expect(h4.closest("a")).toBeNull();
    }
    cleanup();

    const comLink = {
      ...CONTEUDO_GERAL,
      segmentos: [{ ...CONTEUDO_GERAL.segmentos[0], href: "/catalogo-para-croche" }],
    };
    const h4 = within(montar(comLink)).getByRole("heading", { level: 4, name: nomes[0] });
    expect(h4.closest("a")?.getAttribute("href")).toBe("/catalogo-para-croche");
  });

  it("as perguntas começam todas recolhidas", () => {
    const main = montar();
    const itens = main.querySelectorAll("#perguntas details");
    expect(itens).toHaveLength(CONTEUDO_GERAL.perguntas.length);
    for (const d of itens) expect(d.hasAttribute("open")).toBe(false);
  });

  it("registra a chegada nos preços uma vez só", () => {
    const vigias: Array<{ cb: IntersectionObserverCallback; el?: Element; quantos: number }> = [];
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        v: (typeof vigias)[number];
        constructor(cb: IntersectionObserverCallback) {
          this.v = { cb, quantos: 0 };
          vigias.push(this.v);
        }
        observe(el: Element) {
          this.v.el ??= el;
          this.v.quantos++;
        }
        disconnect() {
          this.v.el = undefined;
        }
      },
    );
    montar();
    // A barra do celular também vigia os preços, junto com outras zonas. O vigia
    // da medição é o que olha só pra eles.
    const doPreco = vigias.filter((v) => v.el?.id === "planos" && v.quantos === 1);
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
