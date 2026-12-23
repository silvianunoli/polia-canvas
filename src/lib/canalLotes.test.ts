import { describe, expect, it } from "vitest";
import { emLotes } from "./canalLotes";

const item = (produtoExternoId: string, destino = "novo") => ({ produtoExternoId, destino });
const ids = (lotes: { produtoExternoId: string }[][]) =>
  lotes.map((l) => l.map((i) => i.produtoExternoId).join(""));

describe("emLotes", () => {
  it("não separa as variações de um anúncio e não perde nenhuma", () => {
    const itens = ["a", "b", "a", "c", "b", "a"].map((x) => item(x));
    expect(ids(emLotes(itens, 3))).toEqual(["aaa", "bbc"]);
    expect(emLotes(itens, 2).flat()).toHaveLength(6);
  });

  it("anúncios do mesmo produto vão juntos; produto novo e não ligar, não", () => {
    const itens = [item("a", "produto:1"), item("b"), item("c"), item("d", "produto:1")];
    expect(ids(emLotes(itens, 2))).toEqual(["ad", "bc"]);
  });

  it("junta grupos que só depois se mostram ligados", () => {
    const itens = [item("a", "sku:1"), item("b", "sku:2"), item("a", "sku:2")];
    const lotes = emLotes(itens, 1);
    expect(lotes).toHaveLength(1);
    expect(lotes[0]).toHaveLength(3);
  });
});
