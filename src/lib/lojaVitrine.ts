// Vitrine pública da loja do catálogo (ONE-148, /loja/<endereço>). Puro: o
// carrinho que a cliente monta, as contas do resumo, os selos de confiança e
// as máscaras do checkout. Não conhece React nem localStorage; o hook
// useCarrinhoLoja (components/loja) guarda e lê, e chama daqui.
import { normalizarWhatsapp } from "@/lib/leads";
import { opcaoDoItem, reais, type LojaPublica, type PedidoLoja, type ProdutoLoja, type ResultadoPedidoLoja } from "@/lib/loja";

/** Teto de itens e de quantidade que o pedidoLojaSchema aceita. */
export const MAX_ITENS_CARRINHO = 50;
export const MAX_QUANTIDADE_ITEM = 1000;

/** O que fica guardado no aparelho. Preço e nome nunca: saem da loja carregada. */
export interface ItemCarrinho {
  produtoId: string;
  skuId: string | null;
  variacaoNome: string | null;
  quantidade: number;
}

/** Item com o produto da loja junto, pronto pra mostrar e somar. */
export interface LinhaCarrinho extends ItemCarrinho {
  produto: ProdutoLoja;
  /** Preço de uma unidade: o da opção escolhida ou o do produto. */
  preco: number;
  total: number;
}

export const chaveCarrinho = (slug: string) => `loja-carrinho-${slug}`;
export const chaveEnvio = (slug: string) => `loja-carrinho-${slug}-envio`;

const mesmoItem = (a: Pick<ItemCarrinho, "produtoId" | "skuId">, b: Pick<ItemCarrinho, "produtoId" | "skuId">) =>
  a.produtoId === b.produtoId && (a.skuId ?? null) === (b.skuId ?? null);

/**
 * Limpa o que veio do localStorage contra a loja de agora: tira produto que
 * saiu, variação que sumiu e item sem variação de produto que passou a ter
 * (a escolha é obrigatória), junta repetidos e prende a quantidade no teto.
 * O nome da variação vem sempre da loja, não do que estava guardado.
 */
export function limparCarrinho(bruto: unknown, produtos: ProdutoLoja[]): ItemCarrinho[] {
  if (!Array.isArray(bruto)) return [];
  const porId = new Map(produtos.map((p) => [p.id, p]));
  const saida: ItemCarrinho[] = [];
  for (const cru of bruto) {
    if (!cru || typeof cru !== "object") continue;
    const i = cru as Partial<ItemCarrinho>;
    if (typeof i.produtoId !== "string") continue;
    const produto = porId.get(i.produtoId);
    // Preço sob consulta não entra no carrinho (o banco também recusa).
    if (!produto || produto.esgotado || produto.precoSobConsulta) continue;
    const skuId = typeof i.skuId === "string" ? i.skuId : null;
    let variacaoNome: string | null = null;
    if (produto.variacoes.length) {
      // Várias cores juntas ("<id>+<id>") passam pela mesma regra do banco.
      const v = opcaoDoItem(produto, skuId);
      if (!v || v.esgotada) continue;
      variacaoNome = v.nome;
    } else if (skuId) continue;
    const qtd = Math.floor(Number(i.quantidade));
    if (!Number.isFinite(qtd) || qtd < 1) continue;
    const ja = saida.find((x) => mesmoItem(x, { produtoId: produto.id, skuId }));
    if (ja) ja.quantidade = Math.min(MAX_QUANTIDADE_ITEM, ja.quantidade + qtd);
    else saida.push({ produtoId: produto.id, skuId, variacaoNome, quantidade: Math.min(MAX_QUANTIDADE_ITEM, qtd) });
    if (saida.length >= MAX_ITENS_CARRINHO) break;
  }
  return saida;
}

/** Põe um no carrinho (soma se o mesmo produto e variação já estão lá). */
export function adicionarItem(
  itens: ItemCarrinho[],
  novo: Omit<ItemCarrinho, "quantidade">,
  quantidade = 1,
): ItemCarrinho[] {
  const idx = itens.findIndex((x) => mesmoItem(x, novo));
  if (idx >= 0)
    return itens.map((x, k) =>
      k === idx ? { ...x, quantidade: Math.min(MAX_QUANTIDADE_ITEM, x.quantidade + quantidade) } : x,
    );
  if (itens.length >= MAX_ITENS_CARRINHO) return itens;
  return [...itens, { ...novo, quantidade: Math.min(MAX_QUANTIDADE_ITEM, Math.max(1, quantidade)) }];
}

/** Muda a quantidade de um item; zero ou menos tira ele. */
export function mudarQuantidade(itens: ItemCarrinho[], indice: number, quantidade: number): ItemCarrinho[] {
  if (quantidade < 1) return itens.filter((_, k) => k !== indice);
  return itens.map((x, k) => (k === indice ? { ...x, quantidade: Math.min(MAX_QUANTIDADE_ITEM, quantidade) } : x));
}

/** Itens com o produto da loja junto (quem não bate com a loja fica de fora). */
export function linhasDoCarrinho(itens: ItemCarrinho[], produtos: ProdutoLoja[]): LinhaCarrinho[] {
  const porId = new Map(produtos.map((p) => [p.id, p]));
  const saida: LinhaCarrinho[] = [];
  for (const i of itens) {
    const produto = porId.get(i.produtoId);
    if (!produto) continue;
    const preco = opcaoDoItem(produto, i.skuId)?.preco ?? produto.preco;
    saida.push({ ...i, produto, preco, total: preco * i.quantidade });
  }
  return saida;
}

export interface ResumoCarrinho {
  quantidade: number;
  subtotal: number;
  /** Desconto do cupom (0 sem cupom). */
  desconto: number;
  /** Subtotal menos o desconto; o frete fica a combinar, fora da conta. */
  total: number;
  /** Cupom aplicado que não vale para nenhum produto do carrinho. */
  cupomSemProduto: boolean;
  /** Sinal sobre o total já com desconto. */
  sinal: number;
}

/** Cupom que a loja conferiu (cupom_da_loja). O desconto final é do banco. */
export interface CupomLoja {
  codigo: string;
  tipo: "percentual" | "valor";
  valor: number;
  /** Ids dos produtos em que o cupom vale (categoria, coleção ou escolhidos); null ou ausente = todos. */
  produtos?: string[] | null;
}

/** O cupom vale para este produto? */
export const cupomValeNoProduto = (cupom: CupomLoja, produtoId: string) => !cupom.produtos || cupom.produtos.includes(produtoId);

/** Código do jeito que o banco guarda: maiúsculo e sem espaço. */
export const normalizarCodigoCupom = (t: string) => t.replace(/\s+/g, "").toUpperCase();

/** 3 a 30 letras, números, hífen ou sublinhado (o check de catalogo_cupons.codigo). */
export const codigoCupomValido = (t: string) => /^[A-Z0-9_-]{3,30}$/.test(t);

/**
 * Desconto do cupom (24/11/2026, ONE-239). A mesma conta de
 * registrar_pedido_loja: porcentagem arredondada nos centavos, valor fixo
 * nunca maior que o subtotal.
 */
export function descontoDoCupom(subtotal: number, cupom: CupomLoja | null, queVale: number = subtotal): number {
  if (!cupom || !(subtotal > 0) || !(queVale > 0)) return 0;
  const bruto = cupom.tipo === "percentual" ? (queVale * cupom.valor) / 100 : cupom.valor;
  return Math.min(arredondar(bruto), queVale, subtotal);
}

/** Como o cupom aparece na loja: "10% de desconto", "R$ 15,00 de desconto". */
export function rotuloDoCupom(cupom: CupomLoja): string {
  const valor = cupom.tipo === "percentual" ? `${String(cupom.valor).replace(".", ",")}%` : reais(cupom.valor);
  return `${valor} de desconto${cupom.produtos ? " em alguns produtos" : ""}`;
}

/** Soma das peças, subtotal e o sinal (frete fica a combinar, fora da conta). */
export function resumoDoCarrinho(
  linhas: LinhaCarrinho[],
  sinalPercentual: number,
  cupom: CupomLoja | null = null,
): ResumoCarrinho {
  const subtotal = arredondar(linhas.reduce((s, l) => s + l.total, 0));
  // Cupom de categoria, coleção ou produtos escolhidos: a conta é só sobre eles.
  const queVale = cupom ? arredondar(linhas.reduce((s, l) => s + (cupomValeNoProduto(cupom, l.produtoId) ? l.total : 0), 0)) : 0;
  const desconto = descontoDoCupom(subtotal, cupom, queVale);
  const total = arredondar(subtotal - desconto);
  return {
    quantidade: linhas.reduce((s, l) => s + l.quantidade, 0),
    subtotal,
    desconto,
    total,
    cupomSemProduto: !!cupom && linhas.length > 0 && queVale <= 0,
    sinal: sinalPercentual > 0 ? arredondar((total * sinalPercentual) / 100) : 0,
  };
}

const arredondar = (v: number) => Math.round(v * 100) / 100;

/** Sinal de um produto só ("Comece com R$ X de sinal"); 0 quando a loja não pede sinal. */
export const sinalDoPreco = (preco: number, sinalPercentual: number) =>
  sinalPercentual > 0 ? arredondar((preco * sinalPercentual) / 100) : 0;

// ── cor da marca da cliente ──────────────────────────────────────────────────
// A vitrine é da marca da cliente, então as cores aqui são o tema neutro do
// modelo aprovado do Lab (Loveless), não tokens da Pólia. A cor de destaque é
// a que a dona escolheu; o que vira texto ou contorno é ajustado até passar
// contraste AA, pra uma cor clara (amarelo, menta) não sumir no fundo.

export const COR_DESTAQUE_PADRAO = "#C8387F";
const FUNDO_VITRINE = "#F6F3EF";
const TEXTO_VITRINE = "#141414";
const BRANCO = "#FFFFFF";

const HEX = /^#[0-9A-Fa-f]{6}$/;

export const corDaLoja = (cor: string | null | undefined) =>
  cor && HEX.test(cor) ? cor.toUpperCase() : COR_DESTAQUE_PADRAO;

const canais = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

function luminancia(hex: string): number {
  const [r, g, b] = canais(hex).map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contraste(a: string, b: string): number {
  const [x, y] = [luminancia(a), luminancia(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}

/** Mistura `cor` com `alvo` (0 = só cor, 1 = só alvo), em sRGB, como o color-mix. */
function misturar(cor: string, alvo: string, peso: number): string {
  const a = canais(cor);
  const b = canais(alvo);
  return `#${a
    .map((c, i) => Math.round(c * (1 - peso) + b[i] * peso).toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase()}`;
}

/** Puxa a cor na direção de `alvo` até ela fechar `minimo` de contraste contra `fundo`. */
function ajustarAte(cor: string, alvo: string, fundo: string, minimo: number): string {
  for (let peso = 0; peso <= 1; peso += 0.05) {
    const c = misturar(cor, alvo, peso);
    if (contraste(c, fundo) >= minimo) return c;
  }
  return alvo;
}

export interface CoresDaVitrine {
  destaque: string;
  /** Destaque pra texto pequeno e contorno de foco sobre o fundo claro (AA 4,5). */
  destaqueTexto: string;
  /** Texto em cima do destaque (contador da sacola). */
  destaqueSobre: string;
  /** Destaque claro sobre a faixa escura do fechamento (AA 4,5). */
  destaqueClaro: string;
}

export function coresDaVitrine(cor: string | null | undefined): CoresDaVitrine {
  const destaque = corDaLoja(cor);
  return {
    destaque,
    destaqueTexto: ajustarAte(destaque, TEXTO_VITRINE, FUNDO_VITRINE, 4.5),
    destaqueSobre: contraste(destaque, BRANCO) >= contraste(destaque, TEXTO_VITRINE) ? BRANCO : TEXTO_VITRINE,
    destaqueClaro: ajustarAte(misturar(destaque, BRANCO, 0.45), BRANCO, TEXTO_VITRINE, 4.5),
  };
}

// ── selos de confiança (vitrine e página do produto) ─────────────────────────

export type IconeSelo = "relogio" | "carteira" | "entrega" | "whatsapp";
export interface Selo {
  icone: IconeSelo;
  titulo: string;
  texto: string;
}

/**
 * Só o que a dona configurou vira selo; nada inventado. `prontaEntrega` troca o
 * selo do prazo (página de produto de pronta entrega, ou loja toda assim).
 */
export function selosDaLoja(
  loja: Pick<LojaPublica, "prazoDiasUteis" | "sinalPercentual" | "entregaTexto" | "whatsapp">,
  prontaEntrega = false,
): Selo[] {
  const selos: Selo[] = [];
  const dias = loja.prazoDiasUteis;
  selos.push(
    prontaEntrega
      ? { icone: "relogio", titulo: "Pronta entrega", texto: "sai depois da confirmação" }
      : { icone: "relogio", titulo: `Pronto em ${dias} ${dias === 1 ? "dia útil" : "dias úteis"}`, texto: "depois da confirmação" },
  );
  if (loja.sinalPercentual > 0)
    selos.push({ icone: "carteira", titulo: `Sinal de ${loja.sinalPercentual}%`, texto: "pra começar o pedido" });
  if (loja.entregaTexto?.trim()) selos.push({ icone: "entrega", titulo: "Entrega", texto: loja.entregaTexto.trim() });
  if (loja.whatsapp) selos.push({ icone: "whatsapp", titulo: "Pedido direto pelo WhatsApp", texto: "a loja confirma com você" });
  return selos;
}

// ── checkout ─────────────────────────────────────────────────────────────────

export const soDigitos = (s: string) => s.replace(/\D/g, "");

/** "(11) 98888-0000" enquanto a cliente digita. Aceita colar com +55. */
export function mascararWhatsapp(v: string): string {
  const d = soDigitos(v).replace(/^55(?=\d{10,11}$)/, "").slice(0, 11);
  if (!d.length) return "";
  if (d.length <= 2) return `(${d}`;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

/** "01310-100" enquanto digita. */
export function mascararCep(v: string): string {
  return soDigitos(v).slice(0, 8).replace(/^(\d{5})(\d)/, "$1-$2");
}

export interface DadosCheckout {
  nome: string;
  whatsapp: string;
  cep: string;
  rua: string;
  numero: string;
  complemento: string;
  bairro: string;
  cidade: string;
  uf: string;
  presente: boolean;
  presentePara: string;
  observacao: string;
}

export const DADOS_VAZIOS: DadosCheckout = {
  nome: "",
  whatsapp: "",
  cep: "",
  rua: "",
  numero: "",
  complemento: "",
  bairro: "",
  cidade: "",
  uf: "",
  presente: false,
  presentePara: "",
  observacao: "",
};

export type CampoCheckout = keyof DadosCheckout;

/** Erros por campo, na ordem da tela (o primeiro recebe o foco). */
export function validarCheckout(d: DadosCheckout, pedeEndereco: boolean): Partial<Record<CampoCheckout, string>> {
  const e: Partial<Record<CampoCheckout, string>> = {};
  if (!d.nome.trim()) e.nome = "Escreva seu nome.";
  if (!normalizarWhatsapp(d.whatsapp)) e.whatsapp = "Confira o número, com DDD.";
  if (pedeEndereco) {
    if (soDigitos(d.cep).length !== 8) e.cep = "O CEP tem 8 números.";
    if (!d.rua.trim()) e.rua = "Escreva a rua.";
    if (!d.numero.trim()) e.numero = "Escreva o número (ou s/n).";
    if (!d.cidade.trim()) e.cidade = "Escreva a cidade.";
    if (!/^[A-Za-z]{2}$/.test(d.uf.trim())) e.uf = "Use a sigla, como SP.";
  }
  if (d.presente && !d.presentePara.trim()) e.presentePara = "Escreva o nome de quem vai receber.";
  return e;
}

/** Endereço numa linha só, no teto de 300 do pedido. Vazio quando a loja não pede. */
export function enderecoEmLinha(d: DadosCheckout, pedeEndereco: boolean): string | undefined {
  if (!pedeEndereco) return undefined;
  const rua = [d.rua.trim(), d.numero.trim(), d.complemento.trim()].filter(Boolean).join(", ");
  const cidade = [d.cidade.trim(), d.uf.trim().toUpperCase()].filter(Boolean).join("/");
  const cep = soDigitos(d.cep).length === 8 ? `CEP ${mascararCep(d.cep)}` : "";
  const linha = [rua, d.bairro.trim(), cidade, cep].filter(Boolean).join(" - ");
  return linha ? linha.slice(0, 300) : undefined;
}

/** Corpo do pedido sem o id, o token e o campo-isca (esses entram na hora de enviar). */
export function montarPedido(
  slug: string,
  itens: ItemCarrinho[],
  d: DadosCheckout,
  pedeEndereco: boolean,
): Omit<PedidoLoja, "id" | "turnstileToken" | "hp"> {
  const presentePara = d.presente && d.presentePara.trim() ? d.presentePara.trim().slice(0, 120) : undefined;
  const observacao = d.observacao.trim() ? d.observacao.trim().slice(0, 400) : undefined;
  return {
    slug,
    itens: itens.map((i) => ({ produtoId: i.produtoId, skuId: i.skuId, quantidade: i.quantidade })),
    cliente: { nome: d.nome.trim().slice(0, 120), whatsapp: mascararWhatsapp(d.whatsapp) },
    endereco: enderecoEmLinha(d, pedeEndereco),
    presentePara,
    observacao,
  };
}

/**
 * Assinatura do pedido: muda quando muda o carrinho ou algum dado. Enquanto
 * ela for a mesma, o id do pedido também é, e o segundo toque em "Confirmar"
 * cai como repetido no banco em vez de virar outro pedido. Hash curto (não
 * criptográfico) pra não guardar o dado da cliente em texto no aparelho.
 */
export function assinaturaDoPedido(corpo: unknown): string {
  const s = JSON.stringify(corpo);
  let h1 = 0x811c9dc5;
  let h2 = 5381;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 16777619) >>> 0;
    h2 = (Math.imul(h2, 33) + c) >>> 0;
  }
  return `${h1.toString(36)}${h2.toString(36)}${s.length.toString(36)}`;
}

/** Id do pedido: o mesmo enquanto a assinatura não muda, um novo quando muda. */
export function idDoPedido(
  anterior: { assinatura: string; id: string } | null,
  assinatura: string,
  novoId: () => string,
): { assinatura: string; id: string } {
  if (anterior && anterior.assinatura === assinatura && /^[A-Za-z0-9-]{8,64}$/.test(anterior.id)) return anterior;
  return { assinatura, id: novoId() };
}

export function gerarIdPedido(): string {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === "function") return c.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

/** Itens no formato que mensagemDoPedido espera. */
/**
 * O que vai embaixo do nome do item: a opção escolhida e o que é sob consulta,
 * no mesmo texto que o banco grava ("Cor sob consulta · Tamanho sob consulta").
 */
export function detalheDoItem(
  produto: Pick<ProdutoLoja, "corSobConsulta" | "tamanhoSobConsulta">,
  variacaoNome: string | null,
): string | null {
  const partes = [
    variacaoNome,
    produto.corSobConsulta ? "Cor sob consulta" : null,
    produto.tamanhoSobConsulta ? "Tamanho sob consulta" : null,
  ].filter(Boolean);
  return partes.length ? partes.join(" · ") : null;
}

export function itensDaMensagem(linhas: LinhaCarrinho[]) {
  return linhas.map((l) => ({
    nome: l.produto.nome,
    variacao: detalheDoItem(l.produto, l.variacaoNome),
    quantidade: l.quantidade,
    preco: l.preco,
  }));
}

/** O motivo que o servidor devolve, no português que a cliente lê (mesmo tom do /l/$slug). */
export function mensagemDoErroPedido(motivo: Extract<ResultadoPedidoLoja, { ok: false }>["motivo"] | "rede"): string {
  switch (motivo) {
    case "turnstile":
      return "A verificação anti-robô não passou. Marque de novo a caixa acima e tente.";
    case "whatsapp":
      return "Confira o número do WhatsApp, com DDD.";
    case "indisponivel":
      return "A loja deixou de receber pedidos agora há pouco. Fale com a marca pelo perfil onde você achou o link.";
    case "invalido":
      return "Algum item do carrinho mudou ou saiu da loja. Atualize a página e confira o carrinho.";
    case "limite":
      return "A loja recebeu muitos pedidos deste aparelho hoje. Tente de novo amanhã.";
    case "cupom":
      return "Esse cupom não vale mais. Tire o cupom do carrinho ou confira o código com a marca.";
    default:
      return "Não deu pra enviar o pedido agora. Tente de novo em instantes.";
  }
}

export const primeiroNome = (nome: string) => nome.trim().split(/\s+/)[0] ?? "";

/** Link do WhatsApp da loja com a mensagem pronta. Null quando a loja não tem número. */
export function linkWhatsapp(whatsapp: string | null, texto: string): string | null {
  const numero = whatsapp ? soDigitos(whatsapp) : "";
  if (numero.length < 10) return null;
  return `https://wa.me/${numero}?text=${encodeURIComponent(texto)}`;
}

/**
 * Confere o cupom novo na tela da Vitrine (ONE-239) e devolve o motivo, ou
 * null se pode criar. Mesmas travas do banco (catalogo_cupons).
 */
export function problemaDoCupomNovo(c: {
  codigo: string;
  tipo: "percentual" | "valor" | "frete_gratis";
  valor: number | null;
  limiteUsos: number | null;
  alcance?: "todos" | "categoria" | "colecao" | "produtos";
  alcanceIds?: string[];
  cidades?: string[];
}): string | null {
  if (!codigoCupomValido(c.codigo)) return "Use de 3 a 30 letras, números, hífen ou sublinhado, sem espaço.";
  if (c.tipo !== "frete_gratis") {
    if (!(c.valor != null && c.valor > 0)) return "Coloque o valor do desconto.";
    if (c.tipo === "percentual" && c.valor >= 100) return "A porcentagem precisa ser menor que 100%.";
    const alcance = c.alcance ?? "todos";
    if (alcance !== "todos" && !c.alcanceIds?.length)
      return alcance === "produtos" ? "Escolha ao menos um produto." : `Escolha a ${alcance === "colecao" ? "coleção" : "categoria"}.`;
    if ((c.alcanceIds?.length ?? 0) > 200) return "Escolha até 200 produtos.";
  }
  if (c.cidades?.some((x) => !/^[A-Z]{2}:[^:]{2,60}$/.test(x) || x.includes("\n"))) return "Confira o nome das cidades.";
  if (c.limiteUsos != null && !(Number.isInteger(c.limiteUsos) && c.limiteUsos >= 1)) return "O limite de usos precisa ser um número inteiro, a partir de 1.";
  return null;
}
