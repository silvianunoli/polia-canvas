// Loja da marca (white label, lojas_marca): o que a dona edita na Pólia One sem
// pedir pra ninguém (Sil, 22/11/2026): título dos carrosséis, banners e capa das
// coleções. Puro: a tela e o banco usam as mesmas regras, e a função
// loja_marca_salvar_vitrine confere tudo de novo no servidor.

export const MAX_BANNERS_LOJA_MARCA = 5;
export const MAX_TITULO = 60;
export const MAX_ALT = 160;

/** Blocos da página inicial que têm título, com o padrão que a loja usa quando fica vazio. */
export const TITULOS_DA_LOJA = [
  { bloco: "produtos", nome: "Primeiro carrossel", padrao: "Mais vendidos" },
  { bloco: "atalhos", nome: "Cartões das coleções", padrao: "Explore por coleção" },
  { bloco: "destaques", nome: "Segundo carrossel", padrao: "Destaques" },
  { bloco: "rotina", nome: "Carrossel com botões de categoria", padrao: "Complete seu pedido" },
  { bloco: "universos", nome: "Coleções em cartão alto", padrao: "Coleções" },
  { bloco: "depoimentos", nome: "Depoimentos", padrao: "Depoimentos" },
  { bloco: "instagram", nome: "Posts do Instagram", padrao: "No Instagram" },
] as const;

export type BlocoComTitulo = (typeof TITULOS_DA_LOJA)[number]["bloco"];

export interface TituloDoBloco {
  titulo: string;
  acima: string;
}

export interface BannerDaLoja {
  imagemPath: string;
  celularPath: string | null;
  link: string;
  alt: string;
}

/**
 * Painel de abertura (30/11/2026): o primeiro slide do topo da loja, com a chamada, o
 * texto e a capa. Não é banner: mora em conteudo.chamada, subchamada, capa_path e
 * mostrar_painel. Sem banner nenhum, a loja mostra o painel de qualquer jeito.
 */
export interface PainelDaLoja {
  mostrar: boolean;
  chamada: string;
  subchamada: string;
  capaPath: string | null;
}

export const MAX_CHAMADA = 80;
export const MAX_SUBCHAMADA = 200;

export function lerPainel(conteudo: Record<string, unknown>): PainelDaLoja {
  return {
    mostrar: conteudo.mostrar_painel !== false,
    chamada: texto(conteudo.chamada),
    subchamada: texto(conteudo.subchamada),
    capaPath: texto(conteudo.capa_path).trim() || null,
  };
}

/** Mesma regra da loja: o painel aparece se a dona não escondeu e tem chamada, ou se não há banner. */
export const painelAparece = (painel: PainelDaLoja, banners: BannerDaLoja[]) =>
  !banners.length || (painel.mostrar && !!painel.chamada.trim());

export function problemaDoPainel(painel: PainelDaLoja): string | null {
  if (painel.mostrar && !painel.chamada.trim())
    return 'Escreva a chamada do painel, ou desmarque "Mostrar o painel".';
  if (painel.chamada.trim().length > MAX_CHAMADA)
    return `A chamada do painel vai até ${MAX_CHAMADA} caracteres.`;
  if (painel.subchamada.trim().length > MAX_SUBCHAMADA)
    return `O texto do painel vai até ${MAX_SUBCHAMADA} caracteres.`;
  return null;
}

/** Só os blocos que a loja mostra hoje, na ordem dela. */
export function titulosVisiveis(blocos: unknown): Array<(typeof TITULOS_DA_LOJA)[number]> {
  const lista = Array.isArray(blocos)
    ? blocos.filter((b): b is string => typeof b === "string")
    : [];
  if (!lista.length) return TITULOS_DA_LOJA.slice(0, 4);
  return lista.flatMap((b) => TITULOS_DA_LOJA.filter((t) => t.bloco === b));
}

const texto = (v: unknown) => (typeof v === "string" ? v : "");

/** Lê os títulos gravados; o que faltar volta vazio (vazio = padrão da loja). */
export function lerTitulos(rotulos: unknown): Record<BlocoComTitulo, TituloDoBloco> {
  const r = rotulos && typeof rotulos === "object" ? (rotulos as Record<string, unknown>) : {};
  return Object.fromEntries(
    TITULOS_DA_LOJA.map(({ bloco }) => {
      const um =
        r[bloco] && typeof r[bloco] === "object" ? (r[bloco] as Record<string, unknown>) : {};
      return [bloco, { titulo: texto(um.titulo), acima: texto(um.acima) }];
    }),
  ) as Record<BlocoComTitulo, TituloDoBloco>;
}

export function lerBanners(banners: unknown): BannerDaLoja[] {
  if (!Array.isArray(banners)) return [];
  return banners.flatMap((b) => {
    if (!b || typeof b !== "object") return [];
    const o = b as Record<string, unknown>;
    const imagemPath = texto(o.imagem_path).trim();
    if (!imagemPath) return [];
    return [
      {
        imagemPath,
        celularPath: texto(o.imagem_celular_path).trim() || null,
        link: texto(o.link),
        alt: texto(o.alt),
      },
    ];
  });
}

/** Mesma regra da loja: caminho interno (/produtos) ou endereço https. Vazio pode. */
export function problemaDoLink(link: string): string | null {
  const v = link.trim();
  if (!v) return null;
  if (v.length > 300) return "O link passa de 300 caracteres.";
  if (/^\/(?!\/)/.test(v) || /^https:\/\//.test(v)) return null;
  return "Use um caminho da loja, como /produtos, ou um endereço que comece com https://";
}

/** O motivo que impede salvar, ou null. */
export function problemaParaSalvar(
  titulos: Record<string, TituloDoBloco>,
  banners: BannerDaLoja[],
): string | null {
  for (const t of Object.values(titulos)) {
    if (t.titulo.trim().length > MAX_TITULO || t.acima.trim().length > MAX_TITULO)
      return `Cada título vai até ${MAX_TITULO} caracteres.`;
  }
  if (banners.length > MAX_BANNERS_LOJA_MARCA)
    return `A loja leva até ${MAX_BANNERS_LOJA_MARCA} banners.`;
  for (const [i, b] of banners.entries()) {
    const p = problemaDoLink(b.link);
    if (p) return `Banner ${i + 1}: ${p}`;
    if (b.alt.trim().length > MAX_ALT)
      return `Banner ${i + 1}: a descrição vai até ${MAX_ALT} caracteres.`;
  }
  return null;
}

/** O corpo da função loja_marca_salvar_vitrine. */
export function corpoDaVitrine(
  titulos: Record<string, TituloDoBloco>,
  banners: BannerDaLoja[],
  painel: PainelDaLoja,
) {
  return {
    p_painel: {
      mostrar: painel.mostrar,
      chamada: painel.chamada.trim() || null,
      subchamada: painel.subchamada.trim() || null,
      capa_path: painel.capaPath,
    },
    p_rotulos: Object.fromEntries(
      Object.entries(titulos).map(([k, t]) => [
        k,
        { titulo: t.titulo.trim(), acima: t.acima.trim() },
      ]),
    ),
    p_banners: banners.map((b) => ({
      imagem_path: b.imagemPath,
      imagem_celular_path: b.celularPath,
      link: b.link.trim() || null,
      alt: b.alt.trim(),
    })),
  };
}

/** Arquivos que saíram da loja depois de salvar: podem ser apagados do Storage. */
export function arquivosQueSairam(antes: BannerDaLoja[], depois: BannerDaLoja[]): string[] {
  const ficam = new Set(depois.flatMap((b) => [b.imagemPath, b.celularPath ?? ""]));
  return antes
    .flatMap((b) => [b.imagemPath, b.celularPath ?? ""])
    .filter((p) => p && !ficam.has(p));
}

/** Tabela "Detalhes do produto" na loja (22/11/2026): medidas, material, cuidados. */
export const MAX_DETALHES = 20;
export const MAX_DETALHE_NOME = 60;
export const MAX_DETALHE_VALOR = 200;

export interface DetalheDoProduto {
  nome: string;
  valor: string;
}

/** Lê o que veio do banco; linha torta some. */
export function lerDetalhes(valor: unknown): DetalheDoProduto[] {
  if (!Array.isArray(valor)) return [];
  return valor.flatMap((l) => {
    if (!l || typeof l !== "object") return [];
    const o = l as Record<string, unknown>;
    return [{ nome: texto(o.nome), valor: texto(o.valor) }];
  });
}

/** Linha toda vazia sai; o resto vai aparado, na ordem da tela. */
export function detalhesParaSalvar(linhas: DetalheDoProduto[]): DetalheDoProduto[] {
  return linhas
    .map((l) => ({ nome: l.nome.trim(), valor: l.valor.trim() }))
    .filter((l) => l.nome || l.valor);
}

/** O motivo que impede salvar, ou null. Mesmas regras de produto_detalhes_validos no banco. */
export function problemaDosDetalhes(linhas: DetalheDoProduto[]): string | null {
  const limpas = detalhesParaSalvar(linhas);
  if (limpas.length > MAX_DETALHES) return `A tabela de detalhes vai até ${MAX_DETALHES} linhas.`;
  for (const [i, l] of limpas.entries()) {
    if (!l.nome || !l.valor)
      return `Detalhes do produto, linha ${i + 1}: preencha o nome e o valor, ou apague a linha.`;
    if (l.nome.length > MAX_DETALHE_NOME)
      return `Detalhes do produto, linha ${i + 1}: o nome vai até ${MAX_DETALHE_NOME} caracteres.`;
    if (l.valor.length > MAX_DETALHE_VALOR)
      return `Detalhes do produto, linha ${i + 1}: o valor vai até ${MAX_DETALHE_VALOR} caracteres.`;
  }
  return null;
}

// Em breve (27/11/2026): a loja fecha com uma frase da dona, e o link de teste abre a
// loja inteira só pra quem tem ele.
export const MAX_FRASE_EM_BREVE = 200;

/** Endereço público do site: o site_url gravado ou, sem ele, o domínio da loja. */
export function enderecoDaLoja(siteUrl: string | null | undefined, dominio: string): string {
  return siteUrl && /^https:\/\/[a-z0-9.-]+$/.test(siteUrl) ? siteUrl : `https://${dominio}`;
}

export const linkDeTeste = (endereco: string, token: string) => `${endereco}/previa/${token}`;

export function problemaDaFraseEmBreve(frase: string): string | null {
  return frase.trim().length > MAX_FRASE_EM_BREVE
    ? `A frase passa de ${MAX_FRASE_EM_BREVE} caracteres.`
    : null;
}

// Salvar banner por banner (30/11/2026, Sil: "gostaria de poder salvar os banners de forma
// unitária"). A tela guarda de onde cada banner veio (`origem` = o imagemPath dele no banco;
// null = novo). Salvar um banner grava a lista do banco com só ele mudado: o que está
// pendente nos outros cartões não vai junto.

export interface BannerNaTela extends BannerDaLoja {
  origem: string | null;
}

export const bannersParaTela = (salvos: BannerDaLoja[]): BannerNaTela[] =>
  salvos.map((b) => ({ ...b, origem: b.imagemPath }));

export function bannerDoBanco(card: BannerNaTela): BannerDaLoja {
  const { origem: _origem, ...banner } = card;
  return banner;
}

const salvoDe = (salvos: BannerDaLoja[], card: BannerNaTela) =>
  card.origem ? (salvos.find((b) => b.imagemPath === card.origem) ?? null) : null;

/** Já está no banco (e não foi excluído por outra aba ou aparelho). */
export const bannerEstaNoBanco = (salvos: BannerDaLoja[], card: BannerNaTela) =>
  salvoDe(salvos, card) !== null;

/** Novo ou diferente do que está no banco. */
export function bannerMudou(salvos: BannerDaLoja[], card: BannerNaTela): boolean {
  const salvo = salvoDe(salvos, card);
  return !salvo || JSON.stringify(salvo) !== JSON.stringify(bannerDoBanco(card));
}

/** A lista do banco com este banner gravado: troca o dele, ou entra no fim se é novo. */
export function salvosComUm(salvos: BannerDaLoja[], card: BannerNaTela): BannerDaLoja[] {
  const novo = bannerDoBanco(card);
  return bannerEstaNoBanco(salvos, card)
    ? salvos.map((b) => (b.imagemPath === card.origem ? novo : b))
    : [...salvos, novo];
}

/** A lista do banco sem este banner. */
export const salvosSemUm = (salvos: BannerDaLoja[], card: BannerNaTela): BannerDaLoja[] =>
  card.origem ? salvos.filter((b) => b.imagemPath !== card.origem) : salvos;

/** A lista do banco na ordem em que os banners salvos aparecem na tela (as setas). */
export function salvosNaOrdem(salvos: BannerDaLoja[], tela: BannerNaTela[]): BannerDaLoja[] {
  const naOrdem = tela.flatMap((c) => {
    const s = salvoDe(salvos, c);
    return s ? [s] : [];
  });
  return [...naOrdem, ...salvos.filter((b) => !naOrdem.includes(b))];
}

/** O que impede salvar um banner só, ou null. */
export function problemaDoBanner(b: BannerDaLoja): string | null {
  const link = problemaDoLink(b.link);
  if (link) return link;
  if (b.alt.trim().length > MAX_ALT) return `A descrição vai até ${MAX_ALT} caracteres.`;
  return null;
}
