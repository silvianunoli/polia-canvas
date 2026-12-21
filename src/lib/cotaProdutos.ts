import { COTAS_CONFERE, COTA_VITRINE_PRODUTOS, ehBeta, tierDoPlano } from "@/lib/planos";

/**
 * Teto de produtos ativos por plano, num lugar só (ONE-277, 21/12/2026).
 *
 * Produtos, o cadastro, a Calculadora e a importação de planilha perguntam aqui
 * quantos produtos cabem. O banco trava igual, em duas triggers de `produtos`:
 * assert_cota_confere (conta sem plano, 5) e assert_limite_produtos_vitrine
 * (plano Vitrine, 300). Premium, Pro e beta não têm teto.
 *
 * Conta: produto ativo. Inativo não conta, então desativar abre espaço.
 */
export type CotaDeProdutos = {
  limite: number;
  /** Nome do plano como a tela escreve. */
  nomePlano: "Grátis" | "Vitrine";
  /**
   * O que passou do teto fica só leitura? Só na conta sem plano (regra de
   * 27/07/2026). No Vitrine, quem desceu de plano com mais de 300 segue
   * editando tudo; o que trava é cadastrar e reativar.
   */
  excedenteSoLeitura: boolean;
};

type Meta = { plano: string | null | undefined; carregando: boolean };

/** A cota de produtos da conta, ou null quando não há teto (ou o perfil ainda carrega). */
export function cotaDeProdutos(meta: Meta): CotaDeProdutos | null {
  if (meta.carregando || ehBeta(meta.plano)) return null;
  const tier = tierDoPlano(meta.plano);
  if (tier === "confere") {
    return { limite: COTAS_CONFERE.produtos, nomePlano: "Grátis", excedenteSoLeitura: true };
  }
  if (tier === "vitrine") {
    return { limite: COTA_VITRINE_PRODUTOS, nomePlano: "Vitrine", excedenteSoLeitura: false };
  }
  return null;
}

/** Quantos produtos ativos ainda cabem; null quando não há teto. */
export function restanteDaCota(cota: CotaDeProdutos | null, ativos: number): number | null {
  return cota ? Math.max(0, cota.limite - ativos) : null;
}

export function cotaCheia(cota: CotaDeProdutos | null, ativos: number): boolean {
  return !!cota && ativos >= cota.limite;
}

/** Faltando 10% do teto ou menos, a tela avisa quanto ainda cabe. Só faz sentido em teto grande. */
export function pertoDoTeto(cota: CotaDeProdutos | null, ativos: number): boolean {
  if (!cota || cota.limite < 50 || ativos >= cota.limite) return false;
  return ativos >= Math.ceil(cota.limite * 0.9);
}

const produtos = (n: number) => (n === 1 ? "1 produto" : `${n} produtos`);

/** Aviso do teto cheio, na lista, no cadastro e na Calculadora. O link "Assinar o Premium" vem depois. */
export function textoCotaCheia(cota: CotaDeProdutos): string {
  return `No plano ${cota.nomePlano} cabem ${cota.limite} produtos ativos. Desative um na lista ou assine o Premium pra cadastrar mais.`;
}

/** Aviso de que o teto está perto. */
export function textoPertoDoTeto(cota: CotaDeProdutos, ativos: number): string {
  const cabem = cota.limite - ativos;
  return `No plano ${cota.nomePlano} cabem ${cota.limite} produtos ativos. Hoje são ${ativos}, então ${cabem === 1 ? "cabe mais 1" : `cabem mais ${cabem}`}. No Premium não há limite.`;
}

/** Tentou reativar um produto com o teto cheio. */
export function textoReativarCheio(cota: CotaDeProdutos): string {
  return `No plano ${cota.nomePlano} cabem ${cota.limite} produtos ativos. Desative um pra ativar este.`;
}

/** Tentou reativar vários de uma vez e não cabem todos. */
export function textoReativarVarios(cota: CotaDeProdutos, ativos: number): string {
  const cabem = Math.max(0, cota.limite - ativos);
  return `No plano ${cota.nomePlano} cabem ${cota.limite} produtos ativos. Hoje são ${ativos}, então dá pra ativar ${cabem === 0 ? "nenhum" : `até ${cabem}`}.`;
}

/** Na importação: quantos ainda cabem. */
export function textoCabemNaImportacao(cota: CotaDeProdutos, restante: number): string {
  return `No plano ${cota.nomePlano} ${restante === 1 ? "cabe mais 1 produto" : `cabem mais ${restante} produtos`}.`;
}

/** Na importação: marcou mais do que cabe. */
export function textoPassouNaImportacao(
  cota: CotaDeProdutos,
  restante: number,
  marcados: number,
): string {
  return `No plano ${cota.nomePlano} ${restante === 1 ? "cabe mais 1" : `cabem mais ${restante}`}. Desmarque ${produtos(marcados - restante)} pra importar.`;
}

/**
 * O banco recusou a gravação pelo teto (a tela não sabia, ou a conta encheu em
 * outra aba). Vale pra qualquer plano, então não cita o número.
 */
export const TEXTO_CADASTRO_CHEIO =
  "O cadastro de produtos do plano dessa conta está cheio. Desative um produto na lista ou assine o Premium pra cadastrar mais.";
