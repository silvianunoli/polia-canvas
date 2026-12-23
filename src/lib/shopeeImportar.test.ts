import { describe, expect, it } from "vitest";
import { descricaoDoItem, fotosDoItem, medidasDoItem } from "./shopeeImportar";

describe("importar da Shopee", () => {
  it("medidas em quilo e centímetro; zero ou fora do limite fica vazio", () => {
    expect(
      medidasDoItem({
        weight: "0.2",
        dimension: { package_height: 10, package_width: 0, package_length: 900 },
      }),
    ).toEqual({ peso_kg: 0.2, altura_cm: 10, largura_cm: null, comprimento_cm: null });
  });

  it("descrição com fotos traz só o texto", () => {
    expect(descricaoDoItem({ description: " Oi " })).toBe("Oi");
    expect(
      descricaoDoItem({
        description_info: {
          extended_description: {
            field_list: [
              { field_type: "text", text: "Um" },
              { field_type: "image" },
              { field_type: "text", text: "Dois" },
            ],
          },
        },
      }),
    ).toBe("Um\n\nDois");
  });

  it("fotos só da rede da Shopee, sem repetir, até 5", () => {
    const f = (n: number) => `https://down-br.img.susercontent.com/file/${n}`;
    const image_url_list = [
      f(1),
      f(1).replace("https", "http"),
      "https://evilsusercontent.com/a",
      "https://susercontent.com.evil.com/a",
      "https://x@susercontent.com/a",
      "https://susercontent.com:8080/a",
      "http://169.254.169.254/",
      "lixo",
      ...[2, 3, 4, 5, 6].map(f),
    ];
    expect(fotosDoItem({ image: { image_url_list } })).toEqual([1, 2, 3, 4, 5].map(f));
  });
});
