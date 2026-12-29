import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { anunciosDoItemShopee } from "../../supabase/functions/_shared/shopee.ts";
import { salvarVinculos, temPro } from "./canalVinculos.server";
import { fiscalParaSalvar, lerFiscal, type DadosFiscais } from "./dadosFiscais";
import { obterAcessoShopee } from "./shopeeAcesso.server";
import {
  centralDoVendedor,
  detalhesAnuncios,
  enviarFoto,
  escreverShopee,
  lerShopee,
  shopeeAbertaPara,
  variacoesAnuncio,
} from "./shopeeApi";
import {
  CANAL,
  baixarDoCadastro,
  carregarProdutoShopee,
  fiscalDaMarca,
  produtosParaShopee,
  urlDaFoto,
  type ProdutoParaShopee,
  type ProdutoShopee,
} from "./shopeeProduto.server";
import {
  sugerirNaArvore,
  TETOS,
  camposDaFicha,
  canaisDeEnvio,
  corpoDaAtualizacao,
  corpoDasVariacoes,
  corpoDoAnuncio,
  corpoDoPreco,
  fichaSemResposta,
  fiscalDoCorpo,
  limitesDaCategoria,
  problemasDaAtualizacao,
  problemasDoAnuncio,
  problemasDoFiscal,
  skusCriados,
  type AtributoApiShopee,
  type CampoShopee,
  type CanalEnvioApi,
  type LimitesApiShopee,
  type LimitesShopee,
  type RespostaShopee,
  type Pacote,
} from "./shopeePublicar";
import { preencherFicha } from "./fichaAnuncio";
import { categoriaGuardada, dadosParaPreencher, guardarRespostas } from "./fichaAnuncio.server";

// "Anunciar na Shopee" (VND-47): um produto da Pólia vira anúncio pausado na loja
// dela, e depois recebe só as mudanças que ela marcar. Tudo é filtrado pelo user_id
// da sessão, e o que vem da tela é revalidado antes de ir para a Shopee.

export type { ProdutoParaShopee };

type Loja = { accessToken: string; shopId: string };
type Falha = { ok: false; error: string };
const falha = (error: string): Falha => ({ ok: false, error });
const FOTO_BYTES_MAX = 10 * 1024 * 1024;

async function liberar(
  userId: string,
): Promise<{ loja: Loja; error: null } | { loja: null; error: string }> {
  if (!(await temPro(userId)))
    return { loja: null, error: "A integração com a Shopee é do plano Pro." };
  if (!shopeeAbertaPara(userId))
    return { loja: null, error: "A integração com a Shopee ainda não está liberada." };
  const { acesso, error } = await obterAcessoShopee(userId);
  return acesso
    ? { loja: { accessToken: acesso.accessToken, shopId: acesso.shopId }, error: null }
    : { loja: null, error: error ?? "A Shopee não está conectada." };
}

/** Recusa por falta de dado fiscal. A Shopee responde em inglês ou em português. */
const PEDE_FISCAL = /\b(tax|ncm|cest|cfop|csosn|invoice|fisca(l|is))\b/i;

const motivo = (m: string | null) => (m ?? "sem motivo").slice(0, 300);

// ── Categoria e ficha ─────────────────────────────────────────────────────

export type CategoriaShopee = { id: string; nome: string };
export type FichaShopee = { campos: CampoShopee[]; limites: LimitesShopee };
/** A ficha da tela: já com o que o cadastro e os envios anteriores respondem. */
export type FichaPreenchida = FichaShopee & { sugeridas: RespostaShopee[] };

/** Só as categorias que aceitam anúncio, com o caminho inteiro no nome. null: sem resposta. */
async function categoriasDaLoja(loja: Loja): Promise<CategoriaShopee[] | null> {
  type Categoria = {
    category_id: number;
    parent_category_id?: number;
    display_category_name?: string;
    original_category_name?: string;
    has_children?: boolean;
  };
  const { data } = await lerShopee<{ category_list?: Categoria[] }>(
    loja,
    "/api/v2/product/get_category",
    { language: "pt-br" },
  );
  if (!data?.category_list) return null;
  const porId = new Map(data.category_list.map((c) => [c.category_id, c]));
  return data.category_list
    .filter((c) => !c.has_children)
    .map((c) => {
      const nomes: string[] = [];
      let atual: Categoria | undefined = c;
      for (let n = 0; atual && n < 8; n++) {
        nomes.unshift(atual.display_category_name || atual.original_category_name || "");
        atual = atual.parent_category_id ? porId.get(atual.parent_category_id) : undefined;
      }
      return { id: String(c.category_id), nome: nomes.filter(Boolean).join(" > ") };
    });
}

async function lerFicha(loja: Loja, categoriaId: string): Promise<FichaShopee | null> {
  const [arvore, limites] = await Promise.all([
    lerShopee<{ list?: Array<{ attribute_tree?: AtributoApiShopee[] }> }>(
      loja,
      "/api/v2/product/get_attribute_tree",
      { category_id_list: categoriaId, language: "pt-BR" },
    ),
    lerShopee<LimitesApiShopee>(loja, "/api/v2/product/get_item_limit", {
      category_id: categoriaId,
    }),
  ]);
  if (arvore.error || limites.error) return null;
  return {
    campos: camposDaFicha(arvore.data?.list?.[0]?.attribute_tree ?? []),
    limites: limitesDaCategoria(limites.data),
  };
}

async function comSugestoes(
  ficha: FichaShopee | null,
  p: { userId: string; produtoId: string; categoriaId: string },
): Promise<FichaPreenchida | null> {
  if (!ficha) return null;
  const dados = await dadosParaPreencher({ canal: CANAL, ...p });
  const sugeridas = sugerirNaArvore(ficha.campos, (campos) => preencherFicha(campos, dados));
  return { ...ficha, sugeridas };
}

const semAcento = (t: string) =>
  t
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

export const buscarCategoriasShopee = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ termo: z.string().trim().min(2).max(60) }).parse(input),
  )
  .handler(
    async ({ data, context }): Promise<Falha | { ok: true; categorias: CategoriaShopee[] }> => {
      const { loja, error } = await liberar(context.userId);
      if (!loja) return falha(error);
      const todas = await categoriasDaLoja(loja);
      if (!todas) return falha("A Shopee não devolveu as categorias. Tenta de novo.");
      const termo = semAcento(data.termo);
      return {
        ok: true,
        categorias: todas.filter((c) => semAcento(c.nome).includes(termo)).slice(0, 50),
      };
    },
  );

const categoriaId = z.string().regex(/^\d{1,15}$/);

export const fichaDaCategoriaShopee = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ categoriaId, produtoId: z.string().uuid() }).parse(input),
  )
  .handler(async ({ data, context }): Promise<Falha | { ok: true; ficha: FichaPreenchida }> => {
    const { loja, error } = await liberar(context.userId);
    if (!loja) return falha(error);
    const ficha = await comSugestoes(await lerFicha(loja, data.categoriaId), {
      userId: context.userId,
      ...data,
    });
    return ficha
      ? { ok: true, ficha }
      : falha("A Shopee não devolveu a ficha da categoria. Tenta de novo.");
  });

// ── Escolher e revisar ────────────────────────────────────────────────────

export const listarProdutosParaShopee = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<Falha | { ok: true; produtos: ProdutoParaShopee[] }> => {
    const { loja, error } = await liberar(context.userId);
    if (!loja) return falha(error);
    const produtos = await produtosParaShopee(context.userId);
    return produtos
      ? { ok: true, produtos }
      : falha("A Pólia One não conseguiu ler os produtos agora.");
  });

export type AnuncioPreparado = Omit<ProdutoShopee, "fiscal"> & {
  fiscal: DadosFiscais;
  /** Parte veio do último produto preenchido: a tela avisa para conferir. */
  fiscalSugerido: boolean;
  /** Sugestões da Shopee para o nome do produto. A primeira já vem escolhida. */
  categorias: CategoriaShopee[];
  ficha: FichaPreenchida | null;
};

const produtoInput = z.object({ produtoId: z.string().uuid() });

/** Monta a tela de revisão. Não grava nada. */
export const prepararAnuncioShopee = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => produtoInput.parse(input))
  .handler(async ({ data, context }): Promise<Falha | { ok: true; anuncio: AnuncioPreparado }> => {
    const { loja, error } = await liberar(context.userId);
    if (!loja) return falha(error);
    const r = await carregarProdutoShopee(context.userId, data.produtoId);
    if (!r.produto) return falha(r.error);
    // Sem sugestão a tela continua: ela procura a categoria por palavra.
    const [sugeridas, todas, anterior, fiscal] = await Promise.all([
      lerShopee<{ category_id?: number[] }>(loja, "/api/v2/product/category_recommend", {
        item_name: r.produto.nome,
      }),
      categoriasDaLoja(loja),
      categoriaGuardada(context.userId, CANAL, data.produtoId),
      fiscalDaMarca(context.userId, r.produto.fiscal),
    ]);
    // A do último envio primeiro, se a Shopee ainda tiver.
    const ids = [...(anterior ? [anterior.id] : []), ...(sugeridas.data?.category_id ?? [])];
    const categorias = [...new Set(ids.map(String))]
      .flatMap((id) => todas?.find((c) => c.id === id) ?? [])
      .slice(0, 5);
    return {
      ok: true,
      anuncio: {
        ...r.produto,
        ...fiscal,
        fotos: r.produto.fotos.map(urlDaFoto),
        categorias,
        ficha: categorias[0]
          ? await comSugestoes(await lerFicha(loja, categorias[0].id), {
              userId: context.userId,
              produtoId: data.produtoId,
              categoriaId: categorias[0].id,
            })
          : null,
      },
    };
  });

// ── Criar ─────────────────────────────────────────────────────────────────

/** Uma por vez, na ordem do cadastro: a primeira é a capa. */
async function subirFotos(
  caminhos: string[],
): Promise<{ imagens: string[]; error: string | null }> {
  const imagens: string[] = [];
  for (const [n, caminho] of caminhos.entries()) {
    const arquivo = await baixarDoCadastro(caminho);
    if (!arquivo || arquivo.size > FOTO_BYTES_MAX)
      return { imagens, error: `A foto ${n + 1} não abriu ou passa de 10 MB.` };
    const r = await enviarFoto({ arquivo, nome: `foto-${n + 1}.${caminho.split(".").pop()}` });
    if (!r.imagemId)
      return { imagens, error: `A Shopee recusou a foto ${n + 1}: ${motivo(r.error)}` };
    imagens.push(r.imagemId);
  }
  return { imagens, error: null };
}

const medida = z.number().positive().max(TETOS.medidaCm);
const preco = z.number().positive().max(TETOS.preco);
const curto = z.string().trim().max(12);
// Opcional: uma aba aberta antes desta versão não manda, e vale o cadastro.
const fiscalInput = z
  .object({
    ncm: curto,
    cest: curto,
    cfopInterno: curto,
    cfopExterno: curto,
    csosn: curto,
    origem: curto,
    unidade: curto,
  })
  .optional();
const enviarInput = z.object({
  fiscal: fiscalInput,
  produtoId: z.string().uuid(),
  titulo: z.string().trim().min(1).max(TETOS.titulo),
  descricao: z.string().trim().min(1).max(TETOS.descricao),
  categoriaId,
  pacote: z.object({
    pesoKg: z.number().positive().max(TETOS.pesoKg),
    alturaCm: medida,
    larguraCm: medida,
    comprimentoCm: medida,
  }),
  prazoDias: z.number().int().min(0).max(TETOS.prazo),
  itens: z
    .array(
      z.object({
        skuId: z.string().uuid().nullable(),
        preco,
        quantidade: z.number().int().min(0).max(TETOS.quantidade),
      }),
    )
    .min(1)
    .max(TETOS.variacoes),
  respostas: z
    .array(
      z.object({
        id: z.string().regex(/^\d{1,20}$/),
        valorId: z
          .string()
          .regex(/^\d{1,20}$/)
          .nullable()
          .optional(),
        texto: z.string().trim().max(200).nullable().optional(),
        unidade: z.string().max(20).nullable().optional(),
      }),
    )
    .max(100),
});

export type ResultadoAnuncio =
  | Falha
  | { ok: true; itemId: string; ligado: boolean; central: string; avisos: string[] };

export const criarAnuncioShopee = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => enviarInput.parse(input))
  .handler(async ({ data, context }): Promise<ResultadoAnuncio> => {
    const { loja, error } = await liberar(context.userId);
    if (!loja) return falha(error);
    // Dois cliques, ou duas abas, não criam dois anúncios do mesmo produto. O id da
    // usuária entra na chave para ninguém travar o produto de outra.
    const chave = `shopee:${context.userId}:${data.produtoId}`;
    const { data: dono, error: erroTrava } = await supabaseAdmin.rpc(
      "pegar_trava_com_dono" as never,
      { p_chave: chave, p_segundos: 300 } as never,
    );
    if (erroTrava || !dono)
      return falha("Esse produto já está sendo enviado. Espera uns minutos e confere a lista.");
    try {
      return await criar(data, context, loja);
    } finally {
      await supabaseAdmin.rpc(
        "soltar_trava_com_dono" as never,
        { p_chave: chave, p_dono: dono } as never,
      );
    }
  });

type Contexto = { userId: string; supabase: Parameters<typeof salvarVinculos>[0]["supabase"] };
type Modelos = { model?: Array<{ model_id?: number; tier_index?: number[] }> };

async function criar(
  data: z.infer<typeof enviarInput>,
  context: Contexto,
  loja: Loja,
): Promise<ResultadoAnuncio> {
  const r = await carregarProdutoShopee(context.userId, data.produtoId);
  if (!r.produto) return falha(r.error);
  const { produto } = r;
  const ligacoes = await vinculosDoProduto(context.userId, data.produtoId);
  if (!ligacoes) return falha("A Pólia One não conseguiu conferir as ligações. Tenta de novo.");
  if (ligacoes.length) return falha("Esse produto já tem anúncio ligado na Shopee.");

  // Variação, código e nome vêm do banco; da tela, só preço e quantidade.
  const daTela = new Map(data.itens.map((i) => [i.skuId ?? "", i]));
  if (daTela.size !== produto.itens.length || produto.itens.some((i) => !daTela.has(i.skuId ?? "")))
    return falha("As variações do produto mudaram. Recarregue a tela e confira de novo.");
  const itens = produto.itens.map((i) => {
    const { preco, quantidade } = daTela.get(i.skuId ?? "")!;
    return { ...i, preco, quantidade };
  });

  const fiscal = lerFiscal({ ...produto.fiscal, ...data.fiscal });
  const ficha = await lerFicha(loja, data.categoriaId);
  if (!ficha) return falha("A Shopee não devolveu a ficha da categoria. Tenta de novo.");
  const faltas = problemasDoAnuncio({
    ...data,
    itens,
    eixos: produto.eixos,
    fotos: produto.fotos.length,
    limites: ficha.limites,
  });
  const semResposta = fichaSemResposta(ficha.campos, data.respostas);
  if (semResposta.length) faltas.push(`Preencha na ficha: ${semResposta.join(", ")}.`);
  faltas.push(...problemasDoFiscal(fiscal));
  if (faltas.length) return falha(faltas[0]);

  const envio = await lerShopee<{ logistics_channel_list?: CanalEnvioApi[] }>(
    loja,
    "/api/v2/logistics/get_channel_list",
  );
  if (envio.error) return falha("A Shopee não devolveu as formas de envio. Tenta de novo.");
  const canais = canaisDeEnvio(envio.data?.logistics_channel_list ?? [], data.pacote);
  if (!canais.length)
    return falha(
      "Nenhuma forma de envio ligada na loja aceita esse pacote. Confira o peso e as medidas, ou o Envio na Central do Vendedor.",
    );

  const fotos = await subirFotos(produto.fotos.slice(0, ficha.limites.fotos));
  if (fotos.error) return falha(fotos.error);

  const criado = await escreverShopee<{ item_id?: number }>(
    loja,
    "/api/v2/product/add_item",
    corpoDoAnuncio({
      ...data,
      itens,
      imagens: fotos.imagens,
      campos: ficha.campos,
      canais,
      limites: ficha.limites,
      fiscal,
    }),
  );
  if (!criado.data?.item_id)
    return falha(
      criado.semResposta || !criado.error
        ? "A Shopee não respondeu se criou o anúncio. Antes de enviar de novo, confira os pausados na Central do Vendedor: se ele estiver lá, use Ligar anúncios."
        : `A Shopee recusou o anúncio: ${motivo(criado.error)}${
            !fiscalDoCorpo(fiscal) && PEDE_FISCAL.test(criado.error)
              ? " A loja precisa dos dados fiscais: preencha e envie de novo."
              : ""
          }`,
    );
  const itemId = String(criado.data.item_id);

  let modelos: NonNullable<Modelos["model"]> = [];
  if (produto.eixos.length) {
    const v = await escreverShopee<Modelos>(
      loja,
      "/api/v2/product/init_tier_variation",
      corpoDasVariacoes(itemId, produto.eixos, itens),
    );
    if (v.error && !v.semResposta) return desfazer(loja, itemId, v.error);
    modelos = v.data?.model ?? [];
    // Resposta sem os ids: as variações podem ter entrado mesmo assim.
    if (!skusCriados(itemId, produto.eixos, itens, modelos)) {
      const lidas = await lerShopee<Modelos>(loja, "/api/v2/product/get_model_list", {
        item_id: itemId,
      });
      modelos = lidas.data?.model ?? [];
      if (!lidas.error && !modelos.length)
        return desfazer(loja, itemId, v.error ?? "as variações não entraram");
    }
  }

  // Daqui em diante o anúncio existe: nada mais vira erro, só aviso.
  const avisos: string[] = [];
  const { error: erroProduto } = await context.supabase
    .from("produtos")
    .update({
      peso_kg: data.pacote.pesoKg,
      altura_cm: data.pacote.alturaCm,
      largura_cm: data.pacote.larguraCm,
      comprimento_cm: data.pacote.comprimentoCm,
      ...(data.fiscal && fiscalDoCorpo(fiscal) ? { fiscal: fiscalParaSalvar(fiscal) } : {}),
      ...(produto.descricao.trim() ? {} : { descricao: data.descricao }),
    } as never)
    .eq("user_id", context.userId)
    .eq("id", data.produtoId);
  if (erroProduto)
    avisos.push("As medidas e os dados fiscais não ficaram guardados no cadastro do produto.");
  await guardarRespostas({
    userId: context.userId,
    canal: CANAL,
    produtoId: data.produtoId,
    categoria: { id: data.categoriaId },
    respostas: data.respostas,
  }).catch(() => null);

  const skus = skusCriados(itemId, produto.eixos, itens, modelos);
  if (!skus)
    avisos.push(
      "A Shopee não confirmou as variações. Confira no anúncio, na Central do Vendedor, antes de colocar no ar.",
    );
  const v = skus
    ? await salvarVinculos({
        userId: context.userId,
        supabase: context.supabase,
        canal: CANAL,
        nomeCanal: "Shopee",
        artigo: "a",
        itens: itens.map((i, n) => ({
          produtoExternoId: itemId,
          skuExternoId: skus[n],
          destino: i.skuId ? `sku:${i.skuId}` : `produto:${data.produtoId}`,
          quantidade: i.quantidade,
        })),
      }).catch(() => null)
    : null;
  return {
    ok: true,
    itemId,
    ligado: !!v?.ok && v.ligados === itens.length,
    central: centralDoVendedor(),
    avisos,
  };
}

/** Apaga o anúncio que acabou de nascer sem as variações, para ela poder enviar de novo. */
async function desfazer(loja: Loja, itemId: string, porque: string): Promise<Falha> {
  const { error } = await escreverShopee(loja, "/api/v2/product/delete_item", {
    item_id: Number(itemId),
  });
  return falha(
    `A Shopee recusou as variações: ${motivo(porque)}.${
      error
        ? ` O anúncio ${itemId} ficou pausado e sem variações: apague na Central do Vendedor antes de enviar de novo.`
        : ""
    }`,
  );
}

// ── Atualizar um anúncio ligado ───────────────────────────────────────────

type Vinculo = { produto_externo_id: string; sku_externo_id: string; sku_id: string };

async function vinculosDoProduto(userId: string, produtoId: string): Promise<Vinculo[] | null> {
  const { data, error } = await supabaseAdmin
    .from("anuncio_vinculos" as never)
    .select("produto_externo_id, sku_externo_id, sku_id, produto_skus!inner(produto_id)")
    .eq("user_id", userId)
    .eq("canal", CANAL)
    .eq("produto_skus.produto_id", produtoId);
  return error ? null : ((data as unknown as Vinculo[] | null) ?? []);
}

const RECUSA_STATUS: Record<string, string> = {
  BANNED: "A Shopee bloqueou este anúncio. Confira o motivo na Central do Vendedor.",
  REVIEWING: "O anúncio está em análise na Shopee. Dá para atualizar quando a análise terminar.",
};

/** O anúncio do produto, lido agora na Shopee. */
async function carregarAnuncio(userId: string, loja: Loja, produtoId: string) {
  const nao = (error: string, sumiu = false) => ({ anuncio: null, error, sumiu });
  const [r, vinculos] = await Promise.all([
    carregarProdutoShopee(userId, produtoId),
    vinculosDoProduto(userId, produtoId),
  ]);
  if (!r.produto) return nao(r.error);
  if (!vinculos) return nao("A Pólia One não conseguiu ler as ligações agora. Tenta de novo.");
  const ids = new Set(vinculos.map((v) => v.produto_externo_id));
  if (!ids.size) return nao("Este produto ainda não tem anúncio ligado na Shopee.");
  if (ids.size > 1)
    return nao("Este produto está ligado a mais de um anúncio. Atualize pela Central do Vendedor.");
  const itemId = [...ids][0];
  const { itens, error } = await detalhesAnuncios({ ...loja, ids: [itemId] });
  if (error) return nao("A Shopee não devolveu o anúncio agora. Tenta de novo.");
  const item = itens[0];
  if (!item || /DELETE/.test(item.item_status ?? ""))
    return nao("Este anúncio foi apagado na Shopee.", true);
  if (item.item_status !== "NORMAL" && item.item_status !== "UNLIST")
    return nao(RECUSA_STATUS[item.item_status ?? ""] ?? "O anúncio não pode ser atualizado agora.");

  let linhas = null;
  if (item.has_model) {
    const { variacoes } = await variacoesAnuncio({ ...loja, itemId });
    if (!variacoes) return nao("A Shopee não devolveu as variações agora. Tenta de novo.");
    linhas = anunciosDoItemShopee(item, variacoes);
  } else linhas = anunciosDoItemShopee(item, null);
  // Só as variações ligadas: as outras ficam como estão na Shopee.
  const precos = (linhas ?? []).flatMap((l) => {
    const v = vinculos.find((x) => x.sku_externo_id === l.skuExternoId);
    const i = v && r.produto.itens.find((x) => x.skuId === v.sku_id);
    return i
      ? [
          {
            skuExternoId: l.skuExternoId,
            variacao: i.variacao,
            atual: l.preco ?? null,
            novo: i.preco,
          },
        ]
      : [];
  });
  const categoria = (item as { category_id?: number }).category_id;
  const limites = categoria
    ? await lerShopee<LimitesApiShopee>(loja, "/api/v2/product/get_item_limit", {
        category_id: String(categoria),
      })
    : null;
  return {
    anuncio: {
      produto: r.produto,
      itemId,
      noAr: item.item_status === "NORMAL",
      titulo: item.item_name ?? "",
      precos,
      limites: limitesDaCategoria(limites?.data ?? null),
    },
    error: null,
    sumiu: false,
  };
}

export type AtualizacaoPreparada = {
  noAr: boolean;
  tituloNaShopee: string;
  titulo: string;
  descricao: string;
  fotos: string[];
  pacote: Partial<Pacote>;
  fiscal: DadosFiscais;
  fiscalSugerido: boolean;
  precos: { skuExternoId: string; variacao: string | null; atual: number | null; novo: number }[];
  limites: LimitesShopee;
};

export const prepararAtualizacaoShopee = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => produtoInput.parse(input))
  .handler(
    async ({
      data,
      context,
    }): Promise<
      (Falha & { sumiu?: boolean }) | { ok: true; atualizacao: AtualizacaoPreparada }
    > => {
      const { loja, error } = await liberar(context.userId);
      if (!loja) return falha(error);
      const r = await carregarAnuncio(context.userId, loja, data.produtoId);
      if (!r.anuncio) return { ok: false, error: r.error, sumiu: r.sumiu };
      const { produto, noAr, titulo, precos, limites } = r.anuncio;
      return {
        ok: true,
        atualizacao: {
          noAr,
          tituloNaShopee: titulo,
          titulo: produto.nome,
          descricao: produto.descricao,
          fotos: produto.fotos.slice(0, limites.fotos).map(urlDaFoto),
          pacote: produto.pacote,
          ...(await fiscalDaMarca(context.userId, produto.fiscal)),
          precos,
          limites,
        },
      };
    },
  );

const atualizarInput = z.object({
  produtoId: z.string().uuid(),
  titulo: z.string().trim().max(TETOS.titulo),
  descricao: z.string().trim().max(TETOS.descricao),
  partes: z.object({
    preco: z.boolean(),
    texto: z.boolean(),
    fotos: z.boolean(),
    pacote: z.boolean(),
    fiscal: z.boolean().default(false),
  }),
  fiscal: fiscalInput,
  precos: z
    .array(z.object({ skuExternoId: z.string().regex(/^\d{1,20}(:\d{1,20})?$/), preco }))
    .max(TETOS.variacoes),
});

export const atualizarAnuncioShopee = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => atualizarInput.parse(input))
  .handler(async ({ data, context }): Promise<Falha | { ok: true }> => {
    const { loja, error } = await liberar(context.userId);
    if (!loja) return falha(error);
    const r = await carregarAnuncio(context.userId, loja, data.produtoId);
    if (!r.anuncio) return falha(r.error);
    const { produto, itemId, limites } = r.anuncio;
    const precos = new Map(data.precos.map((p) => [p.skuExternoId, p.preco]));
    // O anúncio e as variações saem da ligação no banco: a tela só manda o valor.
    if (
      data.partes.preco &&
      (precos.size !== r.anuncio.precos.length ||
        r.anuncio.precos.some((p) => !precos.has(p.skuExternoId)))
    )
      return falha("As variações mudaram. Recarregue a tela e confira de novo.");
    const fiscal = lerFiscal({ ...produto.fiscal, ...data.fiscal });
    const faltas = problemasDaAtualizacao({
      ...data,
      fiscal,
      fotos: produto.fotos.length,
      pacote: produto.pacote,
      precos: [...precos.values()],
      limites,
    });
    if (faltas.length) return falha(faltas[0]);

    let imagens: string[] = [];
    if (data.partes.fotos) {
      const fotos = await subirFotos(produto.fotos.slice(0, limites.fotos));
      if (fotos.error) return falha(fotos.error);
      imagens = fotos.imagens;
    }
    const corpo = corpoDaAtualizacao({
      ...data,
      itemId,
      imagens,
      pacote: produto.pacote,
      fiscal,
    });
    if (corpo) {
      const enviado = await escreverShopee(loja, "/api/v2/product/update_item", corpo);
      if (enviado.error)
        return falha(
          enviado.semResposta
            ? "A Shopee não respondeu se atualizou o anúncio. Confira na Central do Vendedor antes de tentar de novo."
            : `A Shopee recusou a atualização: ${motivo(enviado.error)}`,
        );
    }
    // Já está na Shopee: se o cadastro não gravar, a próxima vez só pede de novo.
    if (data.partes.fiscal)
      await context.supabase
        .from("produtos")
        .update({ fiscal: fiscalParaSalvar(fiscal) } as never)
        .eq("user_id", context.userId)
        .eq("id", data.produtoId);
    if (data.partes.preco) {
      const enviado = await escreverShopee<{ failure_list?: Array<{ failed_reason?: string }> }>(
        loja,
        "/api/v2/product/update_price",
        corpoDoPreco(itemId, precos),
      );
      if (enviado.semResposta)
        return falha(
          "A Shopee não respondeu se mudou o preço. Confira na Central do Vendedor antes de tentar de novo.",
        );
      const recusa = enviado.error ?? enviado.data?.failure_list?.[0]?.failed_reason;
      // A Shopee recusa variações com preços muito distantes e só diz "try later".
      const valores = [...precos.values()];
      const distantes = Math.max(...valores) > 3 * Math.min(...valores);
      if (recusa || enviado.data?.failure_list?.length)
        return falha(
          `${corpo ? "O restante foi atualizado, mas a" : "A"} Shopee recusou ${
            precos.size > 1 ? "o preço de pelo menos uma variação" : "o preço"
          }: ${motivo(recusa ?? null)}${
            distantes
              ? " Os preços das variações estão muito distantes entre si, e a Shopee pode recusar por isso."
              : ""
          }`,
        );
    }
    return { ok: true };
  });

/** Para anúncio apagado na Shopee: a Pólia esquece e o produto pode ser enviado de novo. */
export const desligarAnuncioShopee = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => produtoInput.parse(input))
  .handler(async ({ data, context }): Promise<{ ok: boolean }> => {
    const vinculos = await vinculosDoProduto(context.userId, data.produtoId);
    if (!vinculos) return { ok: false };
    if (!vinculos.length) return { ok: true };
    const { error } = await supabaseAdmin
      .from("anuncio_vinculos" as never)
      .delete()
      .eq("user_id", context.userId)
      .eq("canal", CANAL)
      .in(
        "sku_id",
        vinculos.map((v) => v.sku_id),
      );
    return { ok: !error };
  });
