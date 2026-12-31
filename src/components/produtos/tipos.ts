import type { CalculadoraBreakdown } from "@/lib/precificacao.functions";

export type ProdutoTipo = "fisico" | "digital" | "servico";

export interface PrecoHistorico {
  preco: number;
  data: string;
}

export interface Produto {
  id: string;
  user_id: string;
  nome: string;
  tipo: string;
  foto_url: string | null;
  preco_venda: number;
  preco_custo: number | null;
  descricao: string | null;
  /** Só pra dona da marca (código, fornecedor). Não sai em nada que a cliente vê. */
  observacao_interna: string | null;
  canal: string | null;
  /** Liga o estoque (VND-03). Nasce false. */
  controla_estoque: boolean;
  /** Aparece na Vitrine online (Pro). Liga na janela do produto desde 22/11/2026. */
  no_catalogo?: boolean;
  /** Aparece na Loja da marca (ONE-291). Só importa em conta com loja própria. */
  na_loja_marca?: boolean;
  /** Na vitrine, a cliente escolhe a cor da paleta da loja (ONE-217). */
  usa_paleta?: boolean;
  /** Nome da cor que aparece na foto ("Cor da foto (Preto e branco)"). */
  cor_da_foto?: string | null;
  /** Com paleta: quantas cores a cliente pode misturar na vitrine (1 a 3). */
  max_cores?: number;
  /** Na vitrine, combinado pelo WhatsApp: preço (sem carrinho), cor, tamanho. */
  preco_sob_consulta?: boolean;
  cor_sob_consulta?: boolean;
  tamanho_sob_consulta?: boolean;
  /** Na vitrine: pronta entrega (sai sem prazo de produção). false = sob encomenda. */
  pronta_entrega?: boolean;
  /** Posição na lista e na loja (1 = primeiro). null = sem número, vai pelo cadastro mais recente. */
  catalogo_ordem?: number | null;
  /** Categoria da vitrine (produto_categorias). Também é a da Loja da marca. */
  categoria_id?: string | null;
  /** Preço promocional, o "por" (ONE-239). Vale quando menor que o preço de venda. */
  preco_promocional?: number | string | null;
  /** Encomenda sob medida (ONE-258): o quarto Tipo da tela, produto físico no banco. */
  sob_medida?: boolean;
  /** Dados da nota fiscal (jsonb, ver lib/dadosFiscais). */
  fiscal?: unknown;
  /** Dados que os marketplaces pedem (jsonb, ver lib/fichaAnuncio). */
  ficha_anuncio?: unknown;
  /** Pacote pronto para envio. */
  peso_kg?: number | null;
  altura_cm?: number | null;
  largura_cm?: number | null;
  comprimento_cm?: number | null;
  prazo_dias_uteis?: number | null;
  /** Código da marca, único por conta. Variação tem o dela (produto_skus). */
  sku?: string | null;
  /** Só números (ver lib/codigosProduto). Começa com 2 quando a Pólia gerou. */
  ean?: string | null;
  arquivado: boolean;
  preco_atualizado_em: string | null;
  historico_precos: PrecoHistorico[];
  calculadora_breakdown: CalculadoraBreakdown | null;
  created_at: string;
  updated_at: string;
}

export interface Prefill {
  nome?: string;
  preco_venda?: number;
  preco_custo?: number;
  tipo?: ProdutoTipo;
  calculadora_breakdown?: CalculadoraBreakdown;
}

export const TIPO_LABEL: Record<string, string> = {
  fisico: "Produto físico",
  digital: "Produto digital",
  servico: "Serviço",
};

// Dinheiro sempre com duas casas: sem isso o toLocaleString mostrava
// "R$ 44,1" (ONE-74).
export function fmt(v: number) {
  // Sinal antes do símbolo ("-R$ 2,91"), igual a formatarReais; antes saía "R$ -2,91".
  const corpo = Math.abs(v).toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${v < 0 && corpo !== "0,00" ? "-" : ""}R$ ${corpo}`;
}

export function fmtData(iso: string) {
  // iso pode vir como ISO completo ou "YYYY-MM-DD". Data sem hora o JavaScript lê
  // como meia-noite UTC, que no Brasil ainda é o dia anterior: meio-dia local resolve.
  const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${iso}T12:00:00` : iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(
    2,
    "0",
  )}/${d.getFullYear()}`;
}

// Texto digitado num campo de valor, no jeito brasileiro, vira um texto que
// todo leitor da calculadora entende (parseFloat com vírgula trocada por
// ponto, aqui e no breakdown salvo). Antes o campo era type="number" e
// "1.500" de aluguel virava R$ 1,50 sem aviso (revisão de 24/11/2026).
// - Com vírgula, a vírgula é o decimal e os pontos são de milhar: "1.500,50" → "1500,50".
// - Sem vírgula, ponto seguido de grupos de 3 dígitos é milhar: "1.500" → "1500".
//   "1.5" e "12.50" ficam como estão (decimal). "0.500" também (começa com 0).
// - Espaço e "R$" saem. O resto fica, pra numInvalido apontar o erro.
export function normalizarDigitado(texto: string): string {
  const t = texto.replace(/R\$/gi, "").replace(/\s/g, "");
  if (t.includes(",")) return t.replace(/\./g, "");
  if (/^-?[1-9]\d{0,2}(\.\d{3})+$/.test(t)) return t.replace(/\./g, "");
  return t;
}

// Número que a tela põe sozinha num campo (do banco, de uma soma, do
// Financeiro) sai com vírgula e duas casas: "34,45", "120,00". Antes saía
// String(34.45) = "34.45" (pedido da Sil, 24/11/2026, ONE-257). Sem separador
// de milhar, pra o campo continuar sendo lido igual por normalizarDigitado.
export function numeroParaCampo(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return "";
  return n.toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
    useGrouping: false,
  });
}

// Texto já salvo com ponto decimal ("74.38", composição antiga da
// Calculadora) aparece com vírgula ("74,38"). Só mexe em número simples com
// ponto; o resto (vazio, "1500", "12,5", nome) fica como está. Mesmo valor:
// todo leitor troca a vírgula por ponto antes do parseFloat.
export function virgulaNoTexto(s: string): string {
  return /^-?\d+\.\d+$/.test(s) ? s.replace(".", ",") : s;
}

/** Valor digitado como número que não deixa custo negativo entrar na conta. */
export function numPos(s: string) {
  return Math.max(0, num(s));
}

export function num(s: string) {
  const v = parseFloat(s.replace(",", "."));
  return Number.isFinite(v) ? v : 0;
}

// "Coloque um número." inline — negativo ou texto não-numérico num campo que
// já tem algo digitado (campo vazio não é erro, é só ainda-não-preenchido).
// Desde 24/11/2026 o campo é texto: "12,5abc" ou "1.2.3" também contam como
// inválidos (antes o parseFloat lia o começo e seguia calado).
// `permiteNegativo`: o "Quanto quer lucrar (%)" aceita lucro negativo de
// propósito, é o que mostra o aviso de preço abaixo do piso.
export function numInvalido(s: string, permiteNegativo = false): boolean {
  const t = s.trim();
  if (!t) return false;
  const padrao = permiteNegativo ? /^-?(\d+([.,]\d*)?|[.,]\d+)$/ : /^(\d+([.,]\d*)?|[.,]\d+)$/;
  return !padrao.test(t);
}

/** Busca do Catálogo de Produtos: sem diferença de maiúscula nem de acento ("lilas" acha "Lilás"). */
export function nomeBate(nome: string, busca: string): boolean {
  const limpa = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
  const b = limpa(busca);
  return !b || limpa(nome).includes(b);
}
