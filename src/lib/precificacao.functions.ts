// "Quanto sobra" de uma venda: fonte única usada pela calculadora de preço,
// pelo card de Produtos e pelo passo de dinheiro do onboarding. Antes cada
// tela tinha sua própria conta inline e divergiam entre si (o card ignorava
// taxa/imposto e mostrava número maior que a calculadora, na mesma sessão).
//
// Taxa e imposto são % do PREÇO final ("por dentro"): o piso sem lucro =
// custo / (1 − (taxa + imposto)/100). O lucro, desde 30/11/2026 (pedido da
// Sil), é % SOBRE O CUSTO: com custo R$ 130,15 e 95% de lucro, a marca ganha
// R$ 123,64 e o preço = custo × 1,95 / (1 − taxas). Antes o lucro também era
// "por dentro" e 95% virava preço de R$ 56 mil.

export interface QuantoSobraInput {
  precoVenda: number;
  precoCusto: number;
  taxaVendaPct?: number;
  impostosPct?: number;
}

export function calcularTaxas({
  precoVenda,
  taxaVendaPct = 0,
  impostosPct = 0,
}: QuantoSobraInput): number {
  if (precoVenda <= 0) return 0;
  return precoVenda * ((taxaVendaPct + impostosPct) / 100);
}

// O que sobra de uma venda depois do custo direto e das taxas/impostos sobre o preço.
export function calcularQuantoSobra(input: QuantoSobraInput): number {
  if (input.precoVenda <= 0) return 0;
  return input.precoVenda - input.precoCusto - calcularTaxas(input);
}

// % do preço de venda que sobra, presa em 0 de propósito: serve pra largura de
// barra (não existe barra negativa). Pra TEXTO, use sobraDoProduto, que mostra
// o prejuízo em vez de esconder atrás de "0%".
export function calcularSobraPct(input: QuantoSobraInput): number {
  if (input.precoVenda <= 0) return 0;
  return Math.max(0, Math.round((calcularQuantoSobra(input) / input.precoVenda) * 100));
}

export interface SobraDoProduto {
  /** R$ que sobra por venda; negativo = cada venda fica abaixo do custo. */
  valor: number;
  /** % do preço que sobra, COM sinal (pode ser negativa). */
  pct: number;
  /** % presa entre 0 e 100, só pra largura de barra. */
  pctBarra: number;
  /** % de lucro SOBRE O CUSTO (a mesma do "Quanto quer lucrar"); null sem custo. */
  pctSobreCusto: number | null;
  prejuizo: boolean;
}

// Sobra de um produto do catálogo. Devolve null quando a conta não existe:
// sem preço de venda (produto criado pelo Planejamento com "preço a definir")
// ou sem custo cadastrado. Antes, custo vazio virava custo 0 e a venda rápida
// do Financeiro anunciava "sobram R$ 49" de um produto sem custo conhecido.
export function sobraDoProduto(params: {
  precoVenda: number;
  precoCusto: number | null;
  breakdown: CalculadoraBreakdown | null | undefined;
}): SobraDoProduto | null {
  const { precoVenda, precoCusto } = params;
  if (!(precoVenda > 0) || precoCusto == null) return null;
  const input: QuantoSobraInput = {
    precoVenda,
    precoCusto,
    ...taxasDoBreakdown(params.breakdown),
  };
  const valor = calcularQuantoSobra(input);
  const pct = Math.round((valor / precoVenda) * 100);
  return {
    valor,
    pct,
    pctBarra: Math.min(100, Math.max(0, pct)),
    pctSobreCusto: precoCusto > 0 ? Math.round((valor / precoCusto) * 100) : null,
    prejuizo: Math.round(valor * 100) < 0,
  };
}

// Simulador de desconto da calculadora. Taxa e imposto são % do preço, então
// caem junto com ele. O preço com desconto nunca fica negativo, e a sobra NÃO
// passa por calcularQuantoSobra: aquela devolve 0 quando o preço é 0, e com
// 100% de desconto o custo continua saindo do bolso (bug do QA-26: 100% ou
// mais mostrava "sobram R$ 0,00" sem o aviso de prejuízo).
// null = sem simulação (campo vazio, zero ou negativo).
export function simularDesconto(params: {
  precoVenda: number;
  precoCusto: number;
  taxaVendaPct?: number;
  impostosPct?: number;
  descontoPct: number;
}): { precoComDesconto: number; sobra: number; prejuizo: boolean } | null {
  const { descontoPct } = params;
  if (!Number.isFinite(descontoPct) || descontoPct <= 0) return null;
  const precoComDesconto = Math.max(0, params.precoVenda * (1 - descontoPct / 100));
  const taxas = calcularTaxas({
    precoVenda: precoComDesconto,
    precoCusto: params.precoCusto,
    taxaVendaPct: params.taxaVendaPct,
    impostosPct: params.impostosPct,
  });
  const sobra = precoComDesconto - params.precoCusto - taxas;
  return { precoComDesconto, sobra, prejuizo: Math.round(sobra * 100) < 0 };
}

// Piso: custo "por dentro" das porcentagens que saem do preço final (taxa +
// imposto). Com 100% ou mais não existe preço, e devolve o próprio custo.
export function calcularPrecoSugerido(custoUnitario: number, pctTotal: number): number {
  if (pctTotal >= 100) return custoUnitario;
  return custoUnitario / (1 - pctTotal / 100);
}

// Preço com o lucro SOBRE O CUSTO (30/11/2026): custo × (1 + lucro%) e, por
// cima, a taxa e o imposto, que saem do preço final. Assim o lucro em R$ é
// exatamente custo × lucro%. Lucro negativo dá preço abaixo do piso.
export function calcularPrecoComLucro(
  custoUnitario: number,
  pctVenda: number,
  lucroSobreCustoPct: number,
): number {
  return calcularPrecoSugerido(custoUnitario * (1 + lucroSobreCustoPct / 100), pctVenda);
}

// Composição que a calculadora de preço salva junto ao produto (produtos.tsx),
// reaproveitada por qualquer tela que precise saber a taxa/imposto usados.
export interface CalculadoraBreakdown {
  perfil: "produto" | "servico" | "encomenda";
  valores: Record<string, string>;
}

export function taxasDoBreakdown(bk: CalculadoraBreakdown | null | undefined): {
  taxaVendaPct: number;
  impostosPct: number;
} {
  if (!bk) return { taxaVendaPct: 0, impostosPct: 0 };
  const n = (s?: string) => (s ? parseFloat(s.replace(",", ".")) || 0 : 0);
  if (bk.perfil === "produto") {
    return { taxaVendaPct: n(bk.valores.taxaVenda), impostosPct: n(bk.valores.impostos) };
  }
  if (bk.perfil === "encomenda") {
    return { taxaVendaPct: n(bk.valores.taxaVendaE), impostosPct: n(bk.valores.impostosE) };
  }
  return { taxaVendaPct: n(bk.valores.taxaVendaS), impostosPct: n(bk.valores.impostosS) };
}

// Custo DIRETO de uma unidade, sem o rateio dos custos fixos. O perfil
// "produto" da calculadora salva em preco_custo o custo direto + o rateio
// (fixos do mês / quantas vende). Pra quem já soma os custos fixos à parte
// (a Projeção), usar o preco_custo contava o fixo duas vezes (ONE-95,
// 08/10/2026): caderno a R$ 30,43 com R$ 300 de fixos dava 50 vendas pra
// empatar em vez de 25. Só desconta o rateio quando o preco_custo ainda é o
// que a calculadora salvou; custo editado à mão depois fica como está.
//
// Desde 09/10/2026 o rateio também leva o pró-labore (perfil produto) e o
// perfil serviço também rateia os custos fixos. A Projeção soma salário e
// fixos à parte, então os dois saem daqui.
export function custoDiretoDoProduto(
  precoCusto: number | null,
  bk: CalculadoraBreakdown | null | undefined,
): number {
  const custo = precoCusto ?? 0;
  if (!bk) return custo;
  const n = (s?: string) => (s ? parseFloat(s.replace(",", ".")) || 0 : 0);
  const v = bk.valores;
  const direto =
    bk.perfil === "produto"
      ? n(v.materiaPrima) + n(v.embalagem) + n(v.maoObra) + n(v.outrosDiretos)
      : bk.perfil === "encomenda"
        ? diretoDaEncomenda(v, n)
        : n(v.valorHora) * n(v.horas) +
          n(v.materiais) +
          n(v.deslocamento) +
          n(v.ferramentas) +
          n(v.outrosServico);
  const rateio = rateioDoBreakdown(bk);
  if (rateio <= 0) return custo;
  const salvoPelaCalculadora = Math.abs(custo - (direto + rateio)) < 0.01;
  return salvoPelaCalculadora ? direto : custo;
}

// Parte dos custos fixos do mês (e, no produto, do pró-labore) que cada
// venda carrega. Quantidade vazia divide por 1, como sempre foi.
export function calcularRateio(params: {
  custosFixosMes: number;
  proLaboreMes?: number;
  qtdMes: number;
}): number {
  const total = params.custosFixosMes + (params.proLaboreMes ?? 0);
  return total / Math.max(params.qtdMes, 1);
}

// Rateio que a calculadora embutiu no preco_custo salvo. Breakdown antigo do
// serviço não tem despesasFixas e dá 0, como era antes. No serviço o salário
// já entra pelo valor da hora, então o pró-labore não rateia.
export function rateioDoBreakdown(bk: CalculadoraBreakdown | null | undefined): number {
  if (!bk) return 0;
  const n = (s?: string) => (s ? parseFloat(s.replace(",", ".")) || 0 : 0);
  const v = bk.valores;
  if (bk.perfil === "produto") {
    return calcularRateio({
      custosFixosMes: n(v.despesasFixas),
      proLaboreMes: n(v.proLabore),
      qtdMes: n(v.qtd),
    });
  }
  if (bk.perfil === "servico") {
    return calcularRateio({ custosFixosMes: n(v.despesasFixas), qtdMes: n(v.qtdServicos) });
  }
  // Encomenda rateia desde 24/11/2026. Breakdown antigo não tem despesasFixas: 0.
  if (n(v.despesasFixas) <= 0) return 0;
  return calcularRateio({ custosFixosMes: n(v.despesasFixas), qtdMes: n(v.qtdEncomendas) });
}

// Material + trabalho + extras de uma encomenda salva (sem o rateio dos fixos).
function diretoDaEncomenda(v: Record<string, string>, n: (s?: string) => number): number {
  const lista = (json?: string): Record<string, string>[] => {
    try {
      const x = JSON.parse(json || "[]");
      return Array.isArray(x) ? x : [];
    } catch {
      return [];
    }
  };
  const material = lista(v.itensMaterial).reduce(
    (acc, it) => acc + n(it.quantidade) * n(it.custoUnitario),
    0,
  );
  const extras = lista(v.itensExtras).reduce((acc, it) => acc + n(it.valor), 0);
  return material + n(v.valorHora) * n(v.horas) + extras;
}

// ── Detalhamento do custo direto (09/10/2026, perfil Produto) ──
// Material vem em pacote e é usado aos poucos: "paguei R$ 40 em 500 folhas e
// uso 40 por caderno" = R$ 3,20 na peça. "Veio quanto" vazio ou zero conta
// como 1 (o preço já é de uma unidade). Vale pra matéria-prima e embalagem.
export interface ItemInsumoNum {
  pago: number;
  rende: number;
  usoPorPeca: number;
}

export function custoNaPeca(item: ItemInsumoNum): number {
  if (!(item.pago > 0) || !(item.usoPorPeca > 0)) return 0;
  const rende = item.rende > 0 ? item.rende : 1;
  return (item.pago / rende) * item.usoPorPeca;
}

export function somarInsumos(itens: ItemInsumoNum[]): number {
  return itens.reduce((acc, it) => acc + custoNaPeca(it), 0);
}

// Mão de obra de uma peça pelo tempo: 45 min a R$ 40/h = R$ 30.
export function maoDeObraPorPeca(minutos: number, valorHora: number): number {
  if (!(minutos > 0) || !(valorHora > 0)) return 0;
  return (minutos / 60) * valorHora;
}

// ── Modo Encomenda (Projete): material por item + trabalho por hora + custos
// extras, na mesma fórmula acima, sem conta paralela. O piso é o custo com
// taxa e imposto; o preço sugerido põe o lucro sobre o custo (quantoSobraPct).
export interface EncomendaInput {
  itensMaterial: { quantidade: number; custoUnitario: number }[];
  horas: number;
  valorHora: number;
  itensExtras: { valor: number }[];
  /**
   * Custos fixos do mês e quantas encomendas a marca faz por mês (24/11/2026).
   * Antes a Encomenda não rateava o fixo e a mesma peça saía mais barata
   * aqui que no Produto. O salário já entra pela hora, sem pró-labore.
   */
  custosFixosMes?: number;
  qtdMes?: number;
  taxaVendaPct: number;
  impostosPct: number;
  quantoSobraPct: number;
}

export interface EncomendaResultado {
  custoMaterial: number;
  custoTrabalho: number;
  custoExtras: number;
  rateioFixos: number;
  custoTotal: number;
  piso: number;
  precoSugerido: number;
  taxasReais: number;
  lucroReais: number;
  sobraPct: number;
  invalido: boolean;
}

export function calcularEncomenda(input: EncomendaInput): EncomendaResultado {
  const custoMaterial = input.itensMaterial.reduce(
    (acc, it) => acc + it.quantidade * it.custoUnitario,
    0,
  );
  const custoTrabalho = input.horas * input.valorHora;
  const custoExtras = input.itensExtras.reduce((acc, it) => acc + it.valor, 0);
  const rateioFixos =
    (input.custosFixosMes ?? 0) > 0
      ? calcularRateio({ custosFixosMes: input.custosFixosMes ?? 0, qtdMes: input.qtdMes ?? 0 })
      : 0;
  const custoTotal = custoMaterial + custoTrabalho + custoExtras + rateioFixos;

  const pctVenda = input.taxaVendaPct + input.impostosPct;
  const invalido = pctVenda >= 100;

  const piso = calcularPrecoSugerido(custoTotal, pctVenda);
  const precoSugerido = calcularPrecoComLucro(custoTotal, pctVenda, input.quantoSobraPct);

  const sobraInput: QuantoSobraInput = {
    precoVenda: precoSugerido,
    precoCusto: custoTotal,
    taxaVendaPct: input.taxaVendaPct,
    impostosPct: input.impostosPct,
  };
  const taxasReais = calcularTaxas(sobraInput);
  const lucroReais = calcularQuantoSobra(sobraInput);
  const sobraPct = calcularSobraPct(sobraInput);

  return {
    custoMaterial,
    custoTrabalho,
    custoExtras,
    rateioFixos,
    custoTotal,
    piso,
    precoSugerido,
    taxasReais,
    lucroReais,
    sobraPct,
    invalido,
  };
}
