import { describe, expect, it } from "vitest";
import { emLotes } from "./canalLotes";
import { fotosDoAnuncio, medidasDoAnuncio } from "./mercadoLivreImportar";

describe("medidasDoAnuncio", () => {
  it("converte para quilo e centímetro; sem unidade ou fora do limite fica vazio", () => {
    expect(
      medidasDoAnuncio({
        attributes: [
          { id: "SELLER_PACKAGE_WEIGHT", value_name: "200 g" },
          { id: "SELLER_PACKAGE_HEIGHT", value_struct: { number: 105, unit: "mm" } },
          { id: "SELLER_PACKAGE_WIDTH", value_name: "10" },
          { id: "SELLER_PACKAGE_LENGTH", value_name: "900 cm" },
        ],
      }),
    ).toEqual({ peso_kg: 0.2, altura_cm: 10.5, largura_cm: null, comprimento_cm: null });
  });
});

describe("fotosDoAnuncio", () => {
  it("só aceita a rede de imagens do Mercado Livre, sem repetir, até 5", () => {
    const ml = (n: number) => `https://http2.mlstatic.com/${n}.jpg`;
    expect(
      fotosDoAnuncio({
        pictures: [
          { url: "http://http2.mlstatic.com/1.jpg" },
          { secure_url: ml(1) },
          { secure_url: "https://evil-mlstatic.com/a.jpg" },
          { secure_url: "https://mlstatic.com.evil.com/a.jpg" },
          { secure_url: "http://169.254.169.254/" },
          { secure_url: "lixo" },
          ...[2, 3, 4, 5, 6].map((n) => ({ secure_url: ml(n) })),
        ],
      }),
    ).toEqual([1, 2, 3, 4, 5].map(ml));
  });
});

describe("emLotes", () => {
  it("não separa as variações de um anúncio e não perde nenhuma", () => {
    const itens = ["a", "b", "a", "c", "b", "a"].map((produtoExternoId, n) => ({
      produtoExternoId,
      n,
    }));
    const lotes = emLotes(itens, 3);
    expect(lotes.map((l) => l.map((i) => i.produtoExternoId).join(""))).toEqual(["aaa", "bbc"]);
    expect(emLotes(itens, 2).flat()).toHaveLength(6);
  });
});
