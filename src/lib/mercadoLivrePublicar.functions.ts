import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { precoNoCanal } from "@/lib/custosMarca";
import { eanOficial } from "@/lib/codigosProduto";
import { salvarVinculos, temPro } from "./canalVinculos.server";
import { preencherFicha, type RespostaComum } from "./fichaAnuncio";
import { categoriaGuardada, dadosParaPreencher, guardarRespostas } from "./fichaAnuncio.server";
import { obterAcessoMercadoLivre, type AcessoMercadoLivre } from "./mercadoLivreAcesso.server";
import {
  anuncioCompleto,
  anunciosComCodigo,
  atributosDaCategoria,
  contaUsaFamilia,
  criarAnuncio,
  detalhesAnuncios,
  gravarDescricao,
  pausarAnuncio,
  sugerirCategorias,
  tarifaEstimada,
  validarAnuncio,
  type CategoriaMl,
} from "./mercadoLivreApi";
import {
  AVISO_PRECO_UNICO,
  LIMITES_ML,
  VARIACOES_MAX,
  aceitaGtin,
  campoDoEixo,
  camposDaFicha,
  codigoDoAnuncio,
  combinacaoDaVariacao,
  corpoComVariacoes,
  corpoDoAnuncio,
  eixosDasVariacoes,
  fichaSemResposta,
  motivoDaRecusa,
  precosDiferentes,
  problemasDasVariacoes,
  problemasDoAnuncio,
  recusouOModelo,
  soAvisos,
  type CampoFicha,
  type ModoTitulo,
  type Pacote,
  type VariacaoMl,
} from "./mercadoLivrePublicar";
import { anunciosDoItem } from "../../supabase/functions/_shared/mercadoLivre.ts";

// "Anunciar no Mercado Livre" (VND-46): um produto da Pólia vira anúncio pausado na
// loja dela. Toda leitura e escrita é filtrada pelo user_id da sessão; o que vem da
// tela é revalidado antes de ir para o Mercado Livre.

const CANAL = "mercado_livre";
const BUCKET = "produtos-fotos";

/** Aberto para todo o Pro. MERCADO_LIVRE_ANUNCIAR_ABERTO=0 fecha sem mexer no código. */
const aberto = () => process.env.MERCADO_LIVRE_ANUNCIAR_ABERTO !== "0";

type Liberado = { acesso: AcessoMercadoLivre; error: null } | { acesso: null; error: string };

async function liberar(userId: string): Promise<Liberado> {
  if (!(await temPro(userId)))
    return { acesso: null, error: "A integração com o Mercado Livre é do plano Pro." };
  if (!aberto())
    return { acesso: null, error: "Anunciar no Mercado Livre está fora do ar por enquanto." };
  const { acesso, error } = await obterAcessoMercadoLivre(userId);
  return acesso
    ? { acesso, error: null }
    : { acesso: null, error: error ?? "O Mercado Livre não está conectado." };
}

export const podeAnunciarMercadoLivre = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async () => aberto());

/** SKUs com anúncio do Mercado Livre ligado. */
async function skusLigados(userId: string): Promise<Set<string>> {
  const { data } = await supabaseAdmin
    .from("anuncio_vinculos" as never)
    .select("sku_id")
    .eq("user_id", userId)
    .eq("canal", CANAL);
  return new Set(((data as unknown as { sku_id: string }[] | null) ?? []).map((v) => v.sku_id));
}

/**
 * Produtos sem nada a anunciar. Com variação, só quando todas estão ligadas: um
 * envio que parou no meio continua de onde parou.
 */
async function produtosLigados(userId: string): Promise<Set<string>> {
  const ligados = await skusLigados(userId);
  if (!ligados.size) return new Set();
  const { data: skus } = await supabaseAdmin
    .from("produto_skus")
    .select("id, produto_id, variacao")
    .eq("user_id", userId)
    .eq("arquivado", false);
  const lista =
    (skus as { id: string; produto_id: string; variacao: string | null }[] | null) ?? [];
  const nomeadas = new Set(lista.filter((s) => s.variacao).map((s) => s.produto_id));
  const comLigada = new Set(lista.filter((s) => ligados.has(s.id)).map((s) => s.produto_id));
  for (const s of lista)
    if (nomeadas.has(s.produto_id) && s.variacao && !ligados.has(s.id))
      comLigada.delete(s.produto_id);
  return comLigada;
}

/** Caminho no Storage de uma foto_url antiga, só se for do bucket e da pasta dela. */
function caminhoDaFoto(url: string | null, userId: string): string | null {
  const marca = `/storage/v1/object/public/${BUCKET}/${userId}/`;
  const i = url?.indexOf(marca) ?? -1;
  if (!url || i < 0) return null;
  const nome = url.slice(i + marca.length).split("?")[0];
  return nome && !nome.includes("..") ? `${userId}/${nome}` : null;
}

export type ProdutoParaAnunciarMl = {
  id: string;
  nome: string;
  temFoto: boolean;
  temMedidas: boolean;
  ligado: boolean;
};

export const listarProdutosParaAnunciarMl = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(
    async ({
      context,
    }): Promise<{ ok: false; error: string } | { ok: true; produtos: ProdutoParaAnunciarMl[] }> => {
      const { acesso, error } = await liberar(context.userId);
      if (!acesso) return { ok: false, error };
      const [{ data: produtos, error: erro }, { data: fotos }, ligados] = await Promise.all([
        supabaseAdmin
          .from("produtos")
          .select("id, nome, foto_url, peso_kg, altura_cm, largura_cm, comprimento_cm")
          .eq("user_id", context.userId)
          .eq("arquivado", false)
          .eq("tipo", "fisico")
          .order("nome"),
        supabaseAdmin
          .from("produto_fotos" as never)
          .select("produto_id")
          .eq("user_id", context.userId),
        produtosLigados(context.userId),
      ]);
      if (erro) return { ok: false, error: "A Pólia One não conseguiu ler os produtos agora." };
      const comFoto = new Set(
        ((fotos as unknown as { produto_id: string }[] | null) ?? []).map((f) => f.produto_id),
      );
      type Linha = Record<"peso_kg" | "altura_cm" | "largura_cm" | "comprimento_cm", unknown> & {
        id: string;
        nome: string;
        foto_url: string | null;
      };
      return {
        ok: true,
        produtos: ((produtos as unknown as Linha[] | null) ?? []).map((p) => ({
          id: p.id,
          nome: p.nome,
          temFoto: comFoto.has(p.id) || !!caminhoDaFoto(p.foto_url, context.userId),
          temMedidas: [p.peso_kg, p.altura_cm, p.largura_cm, p.comprimento_cm].every(
            (v) => v != null,
          ),
          ligado: ligados.has(p.id),
        })),
      };
    },
  );

type ProdutoCarregado = {
  nome: string;
  descricao: string;
  pacote: Partial<Pacote>;
  fotos: string[];
  skuId: string | null;
  codigo: string | null;
  /** Só o oficial, da GS1. */
  ean: string | null;
  saldo: number;
  /** Já teve entrada, venda ou ajuste: aí vale o saldo da Pólia, não o que ela digitar. */
  temMovimento: boolean;
  /** false: peça por encomenda, a Pólia não conta quantas há. */
  controlaEstoque: boolean;
  preco: number;
  prazoDias: number;
  /** Vazio em produto sem variação. */
  eixos: string[];
  variacoes: Array<VariacaoMl & { saldo: number; temMovimento: boolean; ligada: boolean }>;
};

async function carregarProduto(
  userId: string,
  produtoId: string,
): Promise<{ produto: ProdutoCarregado; error: null } | { produto: null; error: string }> {
  const falha = (error: string) => ({ produto: null, error });
  const [{ data }, { data: skusBanco, error: erroSkus }, { data: fotosBanco }, { data: custos }] =
    await Promise.all([
      supabaseAdmin
        .from("produtos")
        .select(
          "nome, descricao, foto_url, preco_venda, peso_kg, altura_cm, largura_cm, comprimento_cm, prazo_dias_uteis, pronta_entrega, controla_estoque, sku, ean, eixos_variacao",
        )
        .eq("user_id", userId)
        .eq("id", produtoId)
        .eq("arquivado", false)
        .eq("tipo", "fisico")
        .maybeSingle(),
      supabaseAdmin
        .from("produto_skus")
        .select("id, sku, ean, preco_venda, variacao, opcoes")
        .eq("user_id", userId)
        .eq("produto_id", produtoId)
        .eq("arquivado", false)
        .order("variacao"),
      supabaseAdmin
        .from("produto_fotos" as never)
        .select("path")
        .eq("user_id", userId)
        .eq("produto_id", produtoId)
        .order("ordem"),
      supabaseAdmin
        .from("custos_marca" as never)
        .select("acrescimo_canais")
        .eq("user_id", userId)
        .maybeSingle(),
    ]);
  const p = data as unknown as {
    nome: string;
    descricao: string | null;
    foto_url: string | null;
    preco_venda: number | null;
    peso_kg: number | null;
    altura_cm: number | null;
    largura_cm: number | null;
    comprimento_cm: number | null;
    prazo_dias_uteis: number | null;
    pronta_entrega: boolean | null;
    controla_estoque: boolean | null;
    sku: string | null;
    ean: string | null;
    eixos_variacao: unknown;
  } | null;
  if (!p || erroSkus) return falha("Esse produto não pode ser anunciado.");
  type Sku = {
    id: string;
    sku: string | null;
    ean: string | null;
    preco_venda: number | null;
    variacao: string | null;
    opcoes: unknown;
  };
  const todos = (skusBanco as unknown as Sku[] | null) ?? [];
  // A linha padrão, sem nome, fica guardada quando ainda tem saldo antigo: não é variação.
  const nomeadas = todos.filter((s) => s.variacao);
  const skus = nomeadas.length ? nomeadas : todos.slice(0, 1);
  if (nomeadas.length > VARIACOES_MAX)
    return falha(`A Pólia envia até ${VARIACOES_MAX} variações por produto.`);
  const ids = skus.map((s) => s.id);
  const [{ data: saldos, error: erroSaldo }, { data: movimentos, error: erroMov }] = ids.length
    ? await Promise.all([
        supabaseAdmin
          .from("estoque_saldos" as never)
          .select("sku_id, saldo")
          .in("sku_id", ids),
        Promise.all(
          ids.map((id) =>
            supabaseAdmin
              .from("estoque_movimentos")
              .select("sku_id")
              .eq("user_id", userId)
              .eq("sku_id", id)
              .limit(1)
              .maybeSingle(),
          ),
        ).then((r) => ({
          data: r.flatMap((x) => (x.data ? [x.data.sku_id] : [])),
          error: r.find((x) => x.error)?.error ?? null,
        })),
      ])
    : [
        { data: [], error: null },
        { data: [] as string[], error: null },
      ];
  if (erroSaldo || erroMov)
    return falha("A Pólia One não conseguiu ler o estoque agora. Tenta de novo.");
  const saldoDe = new Map(
    ((saldos as unknown as { sku_id: string; saldo: number }[] | null) ?? []).map((s) => [
      s.sku_id,
      Math.max(0, Math.floor(Number(s.saldo ?? 0))),
    ]),
  );
  const comMovimento = new Set<string>(movimentos ?? []);
  const sku = nomeadas.length ? null : (skus[0] ?? null);
  let fotos = ((fotosBanco as unknown as { path: string }[] | null) ?? []).map((f) => f.path);
  if (!fotos.length) {
    const antiga = caminhoDaFoto(p.foto_url, userId);
    if (antiga) fotos = [antiga];
  }
  const acrescimo = Number(
    (custos as unknown as { acrescimo_canais?: Record<string, number> } | null)?.acrescimo_canais
      ?.mercado_livre ?? 0,
  );
  const numero = (v: number | null) => (v != null && Number(v) > 0 ? Number(v) : undefined);
  const precoDe = (v: number | null | undefined) =>
    precoNoCanal(Number(v || p.preco_venda || 0), acrescimo);
  const { eixos, valores } = eixosDasVariacoes(p.eixos_variacao, nomeadas);
  const ligados = nomeadas.length ? await skusLigados(userId) : new Set<string>();
  return {
    produto: {
      nome: p.nome,
      descricao: p.descricao ?? "",
      pacote: {
        pesoKg: numero(p.peso_kg),
        alturaCm: numero(p.altura_cm),
        larguraCm: numero(p.largura_cm),
        comprimentoCm: numero(p.comprimento_cm),
      },
      fotos: fotos.map((f) => supabaseAdmin.storage.from(BUCKET).getPublicUrl(f).data.publicUrl),
      skuId: sku?.id ?? null,
      // Produto sem linha de estoque: o código mora só no cadastro.
      codigo: sku?.sku?.trim() || p.sku?.trim() || null,
      ean: eanOficial(sku?.ean || p.ean),
      saldo: sku ? (saldoDe.get(sku.id) ?? 0) : 0,
      temMovimento: !!sku && comMovimento.has(sku.id),
      controlaEstoque: !!p.controla_estoque,
      preco: precoDe(sku?.preco_venda),
      eixos: nomeadas.length ? eixos : [],
      variacoes: nomeadas.map((s, n) => ({
        skuId: s.id,
        nome: s.variacao!,
        valores: valores[n],
        preco: precoDe(s.preco_venda),
        quantidade: saldoDe.get(s.id) ?? 0,
        saldo: saldoDe.get(s.id) ?? 0,
        temMovimento: comMovimento.has(s.id),
        ligada: ligados.has(s.id),
        codigo: codigoDoAnuncio(s.sku, s.id),
        ean: eanOficial(s.ean),
      })),
      prazoDias: p.pronta_entrega ? 0 : Math.min(p.prazo_dias_uteis ?? 0, LIMITES_ML.prazoMax),
    },
    error: null,
  };
}

export type AnuncioPreparado = ProdutoCarregado & {
  categorias: CategoriaMl[];
  /** Modelo antigo do Mercado Livre: as variações têm que custar o mesmo. */
  umPrecoSo: boolean;
};

/** Monta a tela de revisão com as categorias que o Mercado Livre sugere. Não grava nada. */
export const prepararAnuncioMl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ produtoId: z.string().uuid() }).parse(input))
  .handler(
    async ({
      data,
      context,
    }): Promise<{ ok: false; error: string } | { ok: true; anuncio: AnuncioPreparado }> => {
      const { acesso, error } = await liberar(context.userId);
      if (!acesso) return { ok: false, error };
      const r = await carregarProduto(context.userId, data.produtoId);
      if (!r.produto) return { ok: false, error: r.error };
      // Sem sugestão a tela continua: ela procura a categoria por palavra.
      const [{ categorias }, anterior, familia] = await Promise.all([
        sugerirCategorias({ accessToken: acesso.accessToken, texto: r.produto.nome }),
        categoriaGuardada(context.userId, CANAL, data.produtoId),
        r.produto.variacoes.length ? contaUsaFamilia(acesso.accessToken) : Promise.resolve(true),
      ]);
      return {
        ok: true,
        anuncio: {
          ...r.produto,
          umPrecoSo: !familia,
          categorias: anterior
            ? [anterior, ...categorias.filter((c) => c.id !== anterior.id)]
            : categorias,
        },
      };
    },
  );

export const buscarCategoriasMl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ termo: z.string().trim().min(2).max(120) }).parse(input),
  )
  .handler(
    async ({
      data,
      context,
    }): Promise<{ ok: false; error: string } | { ok: true; categorias: CategoriaMl[] }> => {
      const { acesso, error } = await liberar(context.userId);
      if (!acesso) return { ok: false, error };
      const r = await sugerirCategorias({ accessToken: acesso.accessToken, texto: data.termo });
      if (r.error)
        return { ok: false, error: "O Mercado Livre não devolveu as categorias. Tenta de novo." };
      return { ok: true, categorias: r.categorias };
    },
  );

const categoriaId = z.string().regex(/^MLB\d{1,20}$/);

export const fichaDaCategoriaMl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ categoriaId, produtoId: z.string().uuid() }).parse(input),
  )
  .handler(
    async ({
      data,
      context,
    }): Promise<
      { ok: false; error: string } | { ok: true; campos: CampoFicha[]; sugeridas: RespostaComum[] }
    > => {
      const { acesso, error } = await liberar(context.userId);
      if (!acesso) return { ok: false, error };
      const [r, lido, dados] = await Promise.all([
        atributosDaCategoria({
          accessToken: acesso.accessToken,
          categoriaId: data.categoriaId,
        }),
        carregarProduto(context.userId, data.produtoId),
        dadosParaPreencher({ userId: context.userId, canal: CANAL, ...data }),
      ]);
      if (r.error)
        return { ok: false, error: "O Mercado Livre não devolveu a ficha. Tenta de novo." };
      if (!lido.produto) return { ok: false, error: lido.error };
      const { eixos, variacoes } = lido.produto;
      const temEan = variacoes.length ? variacoes.every((v) => v.ean) : !!lido.produto.ean;
      // O que varia (cor, versão) vem do cadastro: não se pergunta na ficha.
      const daVariacao = new Set(eixos.map((e) => campoDoEixo(r.atributos, e)));
      const campos = camposDaFicha(r.atributos, temEan).filter((c) => !daVariacao.has(c.id));
      const sugeridas = preencherFicha(
        campos.map((c) => ({ ...c, unidades: c.unidade ? [c.unidade] : [] })),
        dados,
      );
      return { ok: true, campos, sugeridas };
    },
  );

const tipo = z.enum(["gold_special", "gold_pro"]);

export const tarifaDoAnuncioMl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({ categoriaId, tipo, preco: z.number().positive().max(LIMITES_ML.precoMax) })
      .parse(input),
  )
  .handler(async ({ data, context }): Promise<{ tarifa: number | null }> => {
    const { acesso } = await liberar(context.userId);
    return {
      tarifa: acesso ? await tarifaEstimada({ accessToken: acesso.accessToken, ...data }) : null,
    };
  });

const medida = z.number().positive().max(LIMITES_ML.medidaCmMax);
const enviarInput = z.object({
  produtoId: z.string().uuid(),
  titulo: z.string().trim().min(1).max(LIMITES_ML.tituloMax),
  descricao: z.string().trim().min(1).max(LIMITES_ML.descricaoMax),
  categoriaId,
  categoriaNome: z.string().max(300).optional(),
  tipo,
  preco: z.number().positive().max(LIMITES_ML.precoMax),
  quantidade: z.number().int().min(1).max(LIMITES_ML.quantidadeMax),
  prazoDias: z.number().int().min(0).max(LIMITES_ML.prazoMax),
  pacote: z.object({
    pesoKg: z.number().positive().max(LIMITES_ML.pesoKgMax),
    alturaCm: medida,
    larguraCm: medida,
    comprimentoCm: medida,
  }),
  respostas: z
    .array(
      z.object({
        id: z.string().regex(/^[A-Z0-9_]{1,80}$/),
        valorId: z.string().max(40).nullable().optional(),
        texto: z.string().trim().max(200).nullable().optional(),
      }),
    )
    .max(150),
  variacoes: z
    .array(
      z.object({
        skuId: z.string().uuid(),
        preco: z.number().positive().max(LIMITES_ML.precoMax),
        quantidade: z.number().int().min(1).max(LIMITES_ML.quantidadeMax),
      }),
    )
    .max(VARIACOES_MAX)
    .optional(),
  /** Ligar ao produto da Pólia. Não passa a controlar estoque de quem não controla. */
  ligar: z.boolean(),
});

export type ResultadoAnuncioMl =
  | { ok: false; error: string }
  | {
      ok: true;
      itemId: string;
      link: string | null;
      /** Quantos anúncios nasceram (modelo de família: um por variação). */
      quantos?: number;
      /** false: o Mercado Livre não confirmou a pausa, o anúncio pode estar no ar. */
      pausado: boolean;
      avisos: string[];
    };

type Envio = z.infer<typeof enviarInput>;

export const criarAnuncioMl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => enviarInput.parse(input))
  .handler(async ({ data, context }): Promise<ResultadoAnuncioMl> => {
    const { acesso, error } = await liberar(context.userId);
    if (!acesso) return { ok: false, error };
    // Dois cliques, ou duas abas, não criam dois anúncios do mesmo produto.
    const chave = `ml_anunciar:${data.produtoId}`;
    const { data: dono, error: erroTrava } = await supabaseAdmin.rpc(
      "pegar_trava_com_dono" as never,
      { p_chave: chave, p_segundos: 180 } as never,
    );
    if (erroTrava || !dono)
      return { ok: false, error: "Esse produto já está sendo enviado. Espera um minuto." };
    try {
      return await criar(data, context, acesso);
    } finally {
      await supabaseAdmin.rpc(
        "soltar_trava_com_dono" as never,
        { p_chave: chave, p_dono: dono } as never,
      );
    }
  });

async function criar(
  data: Envio,
  context: { userId: string; supabase: Parameters<typeof salvarVinculos>[0]["supabase"] },
  acesso: AcessoMercadoLivre,
): Promise<ResultadoAnuncioMl> {
  const falha = (error: string): ResultadoAnuncioMl => ({ ok: false, error });
  const { accessToken, vendedoraId } = acesso;
  const r = await carregarProduto(context.userId, data.produtoId);
  if (!r.produto) return falha(r.error);
  const { produto } = r;
  if (produto.variacoes.length) return criarVariacoes(data, context, acesso, produto);
  if ((await produtosLigados(context.userId)).has(data.produtoId))
    return falha("Esse produto já tem anúncio ligado no Mercado Livre.");
  const faltas = problemasDoAnuncio({ ...data, fotos: produto.fotos.length });
  if (faltas.length) return falha(faltas[0]);

  // Anúncio criado antes e não ligado: acha pelo código.
  const codigo = codigoDoAnuncio(produto.codigo, data.produtoId);
  const procurar = async () => {
    const achados = await anunciosComCodigo({ accessToken, vendedoraId, codigo });
    if (achados.error) return { error: achados.error, itemId: null };
    if (!achados.ids.length) return { error: null, itemId: null };
    const detalhe = await detalhesAnuncios({ accessToken, ids: achados.ids });
    const vivo = detalhe.anuncios.find((a) => a.id && a.status !== "closed");
    return { error: detalhe.error, itemId: vivo?.id ?? null };
  };
  const antes = await procurar();
  if (antes.error)
    return falha(
      "O Mercado Livre não respondeu se já existe anúncio desse produto. Tenta de novo.",
    );
  if (antes.itemId)
    return falha(
      `Esse produto já tem o anúncio ${antes.itemId} no Mercado Livre. Ligue ele em "Ligar anúncios".`,
    );

  const ficha = await atributosDaCategoria({ accessToken, categoriaId: data.categoriaId });
  if (ficha.error) return falha("O Mercado Livre não devolveu a ficha. Tenta de novo.");
  const ean = aceitaGtin(ficha.atributos) ? produto.ean : null;
  const campos = camposDaFicha(ficha.atributos, !!ean);
  const semResposta = fichaSemResposta(campos, data.respostas);
  if (semResposta.length) return falha(`Preencha na ficha: ${semResposta.join(", ")}.`);

  // Confere sem criar. Se a recusa for pelo modelo do nome, tenta uma vez no outro.
  const montar = (modo: ModoTitulo) =>
    corpoDoAnuncio({ ...data, modo, fotos: produto.fotos, codigo, ean, campos });
  const primeiro: ModoTitulo = (await contaUsaFamilia(accessToken)) ? "familia" : "titulo";
  let corpo = montar(primeiro);
  let conferido = await validarAnuncio({ accessToken, corpo });
  if (!conferido.ok && recusouOModelo(conferido.causas, conferido.error)) {
    corpo = montar(primeiro === "familia" ? "titulo" : "familia");
    conferido = await validarAnuncio({ accessToken, corpo });
  }
  // Só com avisos, quem decide é a criação de verdade logo abaixo.
  if (!conferido.ok && !soAvisos(conferido.causas))
    return falha(
      `O Mercado Livre não aceitou o anúncio: ${motivoDaRecusa(conferido.causas, conferido.error)}`,
    );

  const criado = await criarAnuncio({ accessToken, corpo });
  let itemId = criado.id;
  if (!itemId && (criado.status === 0 || criado.status >= 500)) {
    // Sem resposta não quer dizer sem anúncio: procura para não deixar um solto no ar.
    await new Promise((ok) => setTimeout(ok, 3000));
    itemId = (await procurar()).itemId;
    if (!itemId)
      return falha(
        "O Mercado Livre não respondeu se criou o anúncio. Confere em Anúncios, no Mercado Livre, antes de enviar de novo: se ele estiver lá, está no ar.",
      );
  }
  if (!itemId)
    return falha(
      `O Mercado Livre recusou o anúncio: ${motivoDaRecusa(criado.causas, criado.error)}`,
    );

  let { pausado } = await pausarAnuncio({ accessToken, itemId });
  if (!pausado) ({ pausado } = await pausarAnuncio({ accessToken, itemId }));

  // Daqui em diante o anúncio existe: nada mais vira erro, só aviso.
  const avisos: string[] = [];
  const descricao = await gravarDescricao({ accessToken, itemId, texto: data.descricao });
  if (descricao.error)
    avisos.push("A descrição não entrou. Escreva direto no anúncio, no Mercado Livre.");

  const { error: erroProduto } = await context.supabase
    .from("produtos")
    .update({
      peso_kg: data.pacote.pesoKg,
      altura_cm: data.pacote.alturaCm,
      largura_cm: data.pacote.larguraCm,
      comprimento_cm: data.pacote.comprimentoCm,
      ...(produto.descricao.trim() ? {} : { descricao: data.descricao }),
    } as never)
    .eq("user_id", context.userId)
    .eq("id", data.produtoId);
  if (erroProduto) avisos.push("As medidas não ficaram guardadas no cadastro do produto.");
  await guardarRespostas({
    userId: context.userId,
    canal: CANAL,
    produtoId: data.produtoId,
    categoria: { id: data.categoriaId, nome: data.categoriaNome },
    respostas: data.respostas,
  }).catch(() => null);

  if (data.ligar) {
    const v = await salvarVinculos({
      userId: context.userId,
      supabase: context.supabase,
      canal: CANAL,
      nomeCanal: "Mercado Livre",
      semEstoque: !produto.controlaEstoque,
      itens: [
        {
          produtoExternoId: itemId,
          skuExternoId: itemId,
          destino: produto.skuId ? `sku:${produto.skuId}` : `produto:${data.produtoId}`,
          quantidade: data.quantidade,
        },
      ],
    }).catch(() => null);
    if (!v?.ok || v.ligados !== 1)
      avisos.push('O anúncio não ficou ligado ao produto. Ligue em "Ligar anúncios".');
  }
  return { ok: true, itemId, link: criado.link, pausado, avisos };
}

/** Produto com variações: um anúncio por variação (família) ou a lista (modelo antigo). */
async function criarVariacoes(
  data: Envio,
  context: Parameters<typeof criar>[1],
  acesso: AcessoMercadoLivre,
  produto: ProdutoCarregado,
): Promise<ResultadoAnuncioMl> {
  const falha = (error: string): ResultadoAnuncioMl => ({ ok: false, error });
  const { accessToken, vendedoraId } = acesso;
  const daTela = new Map((data.variacoes ?? []).map((v) => [v.skuId, v]));
  if (
    daTela.size !== produto.variacoes.length ||
    produto.variacoes.some((v) => !daTela.has(v.skuId))
  )
    return falha("As variações do produto mudaram. Recarregue a tela e confira de novo.");
  const todas = produto.variacoes.map((v) => ({
    ...v,
    preco: daTela.get(v.skuId)!.preco,
    quantidade: daTela.get(v.skuId)!.quantidade,
  }));
  const pendentes = todas.filter((v) => !v.ligada);
  if (!pendentes.length) return falha("Todas as variações já têm anúncio ligado no Mercado Livre.");
  const faltas = [
    ...problemasDoAnuncio({ ...data, fotos: produto.fotos.length }),
    ...problemasDasVariacoes(todas),
  ];
  if (faltas.length) return falha(faltas[0]);

  const ficha = await atributosDaCategoria({ accessToken, categoriaId: data.categoriaId });
  if (ficha.error) return falha("O Mercado Livre não devolveu a ficha. Tenta de novo.");
  const ean = aceitaGtin(ficha.atributos);
  const daVariacao = new Set(produto.eixos.map((e) => campoDoEixo(ficha.atributos, e)));
  const campos = camposDaFicha(ficha.atributos, ean && pendentes.every((v) => v.ean)).filter(
    (c) => !daVariacao.has(c.id),
  );
  const semResposta = fichaSemResposta(campos, data.respostas);
  if (semResposta.length) return falha(`Preencha na ficha: ${semResposta.join(", ")}.`);
  const variacoes = pendentes.map((v) => ({ ...v, ean: ean ? v.ean : null }));

  // Anúncio criado antes e não ligado: acha pelo código de cada variação.
  for (const v of variacoes) {
    const achados = await anunciosComCodigo({ accessToken, vendedoraId, codigo: v.codigo });
    const detalhe =
      !achados.error && achados.ids.length
        ? await detalhesAnuncios({ accessToken, ids: achados.ids })
        : null;
    if (achados.error || detalhe?.error)
      return falha(
        "O Mercado Livre não respondeu se já existe anúncio desse produto. Tenta de novo.",
      );
    const vivo = detalhe?.anuncios.find((a) => a.id && a.status !== "closed");
    if (vivo?.id)
      return falha(
        `A variação ${v.nome} já tem o anúncio ${vivo.id} no Mercado Livre. Ligue ele em "Ligar anúncios".`,
      );
  }

  const base = { ...data, fotos: produto.fotos, campos };
  type Lote = { corpo: unknown; variacoes: typeof variacoes };
  const montar = (modo: ModoTitulo): Lote[] =>
    modo === "familia"
      ? variacoes.map((v) => ({
          variacoes: [v],
          corpo: corpoDoAnuncio({
            ...base,
            modo,
            preco: v.preco,
            quantidade: v.quantidade,
            codigo: v.codigo,
            ean: v.ean,
            combinacao: combinacaoDaVariacao(ficha.atributos, produto.eixos, v.valores),
          }),
        }))
      : [
          {
            variacoes,
            corpo: corpoComVariacoes(
              { ...base, modo, codigo: variacoes[0].codigo },
              ficha.atributos,
              produto.eixos,
              variacoes,
            ),
          },
        ];

  // Confere tudo antes de criar o primeiro. Recusa pelo modelo: tenta o outro.
  const conferir = async (lotes: Lote[]) => {
    for (const lote of lotes) {
      const r = await validarAnuncio({ accessToken, corpo: lote.corpo });
      if (!r.ok && !soAvisos(r.causas)) return r;
    }
    return null;
  };
  let modo: ModoTitulo = (await contaUsaFamilia(accessToken)) ? "familia" : "titulo";
  if (modo === "titulo" && precosDiferentes(variacoes)) return falha(AVISO_PRECO_UNICO);
  let lotes = montar(modo);
  let recusa = await conferir(lotes);
  if (recusa && recusouOModelo(recusa.causas, recusa.error)) {
    modo = modo === "familia" ? "titulo" : "familia";
    if (modo === "titulo" && precosDiferentes(variacoes)) return falha(AVISO_PRECO_UNICO);
    lotes = montar(modo);
    recusa = await conferir(lotes);
  }
  if (recusa)
    return falha(
      `O Mercado Livre não aceitou o anúncio: ${motivoDaRecusa(recusa.causas, recusa.error)}`,
    );

  const avisos: string[] = [];
  const criados: { itemId: string; link: string | null }[] = [];
  const vinculos: Parameters<typeof salvarVinculos>[0]["itens"] = [];
  let pausado = true;
  for (const lote of lotes) {
    const nomes = lote.variacoes.map((v) => v.nome).join(", ");
    const criado = await criarAnuncio({ accessToken, corpo: lote.corpo });
    let itemId = criado.id;
    if (!itemId && (criado.status === 0 || criado.status >= 500)) {
      await new Promise((ok) => setTimeout(ok, 3000));
      const achados = await anunciosComCodigo({
        accessToken,
        vendedoraId,
        codigo: lote.variacoes[0].codigo,
      });
      itemId = achados.ids[0] ?? null;
    }
    if (!itemId) {
      const motivo =
        criado.status === 0 || criado.status >= 500
          ? "o Mercado Livre não respondeu. Confere em Anúncios antes de enviar de novo"
          : motivoDaRecusa(criado.causas, criado.error);
      if (!criados.length) return falha(`${nomes}: ${motivo}.`);
      avisos.push(`${nomes} não entrou: ${motivo}. Envie de novo para completar.`);
      continue;
    }
    let pausa = await pausarAnuncio({ accessToken, itemId });
    if (!pausa.pausado) pausa = await pausarAnuncio({ accessToken, itemId });
    pausado = pausado && pausa.pausado;
    criados.push({ itemId, link: criado.link });
    if ((await gravarDescricao({ accessToken, itemId, texto: data.descricao })).error)
      avisos.push(`A descrição de ${nomes} não entrou. Escreva direto no anúncio.`);

    if (modo === "familia") {
      const [v] = lote.variacoes;
      vinculos.push({
        produtoExternoId: itemId,
        skuExternoId: itemId,
        destino: `sku:${v.skuId}`,
        quantidade: v.quantidade,
      });
    } else {
      // Os ids das variações só vêm na leitura do anúncio.
      const lido = await anuncioCompleto({ accessToken, itemId });
      const linhas = lido.anuncio ? anunciosDoItem(lido.anuncio) : [];
      for (const v of lote.variacoes) {
        const linha =
          linhas.find((l) => l.codigo === v.codigo) ??
          linhas.find((l) => l.variacao === v.valores.join(" / "));
        if (!linha) {
          avisos.push(`${v.nome} não ficou ligada. Ligue em "Ligar anúncios".`);
          continue;
        }
        vinculos.push({
          produtoExternoId: itemId,
          skuExternoId: linha.skuExternoId,
          destino: `sku:${v.skuId}`,
          quantidade: v.quantidade,
        });
      }
    }
  }

  const { error: erroProduto } = await context.supabase
    .from("produtos")
    .update({
      peso_kg: data.pacote.pesoKg,
      altura_cm: data.pacote.alturaCm,
      largura_cm: data.pacote.larguraCm,
      comprimento_cm: data.pacote.comprimentoCm,
      ...(produto.descricao.trim() ? {} : { descricao: data.descricao }),
    } as never)
    .eq("user_id", context.userId)
    .eq("id", data.produtoId);
  if (erroProduto) avisos.push("As medidas não ficaram guardadas no cadastro do produto.");
  await guardarRespostas({
    userId: context.userId,
    canal: CANAL,
    produtoId: data.produtoId,
    categoria: { id: data.categoriaId, nome: data.categoriaNome },
    respostas: data.respostas,
  }).catch(() => null);

  if (data.ligar && vinculos.length) {
    const v = await salvarVinculos({
      userId: context.userId,
      supabase: context.supabase,
      canal: CANAL,
      nomeCanal: "Mercado Livre",
      semEstoque: !produto.controlaEstoque,
      itens: vinculos,
    }).catch(() => null);
    if (!v?.ok || v.ligados !== vinculos.length)
      avisos.push('Nem todo anúncio ficou ligado ao produto. Ligue em "Ligar anúncios".');
  }
  return {
    ok: true,
    itemId: criados.map((c) => c.itemId).join(", "),
    link: criados[0]?.link ?? null,
    quantos: criados.length,
    pausado,
    avisos,
  };
}
