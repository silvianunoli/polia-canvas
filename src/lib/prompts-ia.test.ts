import { describe, it, expect } from "vitest";
import { montarPromptAimer } from "./aimer.functions";
import { montarPrompt as montarPromptPlanejamento } from "./planejamentoIa.functions";

// Higiene dos prompts de IA: nenhum prompt ensina o modelo a usar travessão
// (o modelo repete o que vê), e todos carregam a regra explícita de saída.
// A garantia determinística fica no sanitizador (ver gemini.server.test.ts);
// aqui é a primeira camada, o prompt limpo.

const REGRA_SAIDA =
  "Nunca use travessão (—) nem meia-risca (–) na resposta. Use vírgula, dois pontos ou ponto final. Essa regra não tem exceção.";

// A única menção legítima aos caracteres é dentro da própria regra.
function semTravessaoForaDaRegra(texto: string) {
  return !/[—–―‑]/.test(texto.split(REGRA_SAIDA).join(""));
}

describe("prompts de IA sem travessão e com a regra de saída", () => {
  it("Poly", () => {
    const { systemInstruction, prompt } = montarPromptAimer({
      pergunta: "Qual produto sobra mais?",
      historico: [{ autor: "user", texto: "oi" }],
      contextoProjete: "Entradas do mês: R$ 1.000,00",
    });
    expect(systemInstruction).toContain(REGRA_SAIDA);
    expect(semTravessaoForaDaRegra(systemInstruction + prompt)).toBe(true);
  });

  it("Planejamento (rascunho de campo)", () => {
    const { systemInstruction, prompt } = montarPromptPlanejamento("Qual é o propósito?", {
      businessType: "doceria",
      businessName: "Doce da Ana",
      produtos: [{ nome: "Bolo", tipo: "produto", descricao: "bolo caseiro" }],
      camposModulo: [{ campo: "missao", valor: "vender bolo" }],
    });
    expect(systemInstruction).toContain(REGRA_SAIDA);
    expect(semTravessaoForaDaRegra(systemInstruction + prompt)).toBe(true);
  });
});
