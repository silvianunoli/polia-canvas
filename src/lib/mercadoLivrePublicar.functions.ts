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
  LIMITES_ML,
  aceitaGtin,
  camposDaFicha,
  codigoDoAnuncio,
  corpoDoAnuncio,
  fichaSemResposta,
  motivoDaRecusa,
  problemasDoAnuncio,
  recusouOModelo,
  soAvisos,
  type CampoFicha,
  type ModoTitulo,
  type Pacote,
} from "./mercadoLivrePublicar";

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

/** Produtos que já têm anúncio do Mercado Livre ligado. */
async function produtosLigados(userId: string): Promise<Set<string>> {
  const { data } = await supabaseAdmin
    .from("anuncio_vinculos" as never)
    .select("sku_id")
    .eq("user_id", userId)
    .eq("canal", CANAL);
  const ids = ((data as unknown as { sku_id: string }[] | null) ?? []).map((v) => v.sku_id);
  if (!ids.length) return new Set();
  const { data: skus } = await supabaseAdmin
    .from("produto_skus")
    .select("produto_id")
    .eq("user_id", userId)
    .in("id", ids);
  return new Set(((skus as { produto_id: string }[] | null) ?? []).map((s) => s.produto_id));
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
          "nome, descricao, foto_url, preco_venda, peso_kg, altura_cm, largura_cm, comprimento_cm, prazo_dias_uteis, pronta_entrega, controla_estoque, sku, ean",
        )
        .eq("user_id", userId)
        .eq("id", produtoId)
        .eq("arquivado", false)
        .eq("tipo", "fisico")
        .maybeSingle(),
      supabaseAdmin
        .from("produto_skus")
        .select("id, sku, ean, preco_venda")
        .eq("user_id", userId)
        .eq("produto_id", produtoId)
        .eq("arquivado", false),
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
  } | null;
  if (!p || erroSkus) return falha("Esse produto não pode ser anunciado.");
  const skus =
    (skusBanco as unknown as
      | { id: string; sku: string | null; ean: string | null; preco_venda: number | null }[]
      | null) ?? [];
  if (skus.length > 1)
    return falha(
      "Produto com variações ainda não sai da Pólia. Crie o anúncio direto no Mercado Livre e ligue depois.",
    );
  const sku = skus[0] ?? null;
  const [{ data: saldo }, { data: movimento }] = sku
    ? await Promise.all([
        supabaseAdmin
          .from("estoque_saldos" as never)
          .select("saldo")
          .eq("sku_id", sku.id)
          .maybeSingle(),
        supabaseAdmin
          .from("estoque_movimentos")
          .select("sku_id")
          .eq("user_id", userId)
          .eq("sku_id", sku.id)
          .limit(1)
          .maybeSingle(),
      ])
    : [{ data: null }, { data: null }];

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
      saldo: Math.max(
        0,
        Math.floor(Number((saldo as unknown as { saldo: number } | null)?.saldo ?? 0)),
      ),
      temMovimento: !!movimento,
      controlaEstoque: !!p.controla_estoque,
      preco: precoNoCanal(Number(sku?.preco_venda ?? p.preco_venda ?? 0), acrescimo),
      prazoDias: p.pronta_entrega ? 0 : Math.min(p.prazo_dias_uteis ?? 0, LIMITES_ML.prazoMax),
    },
    error: null,
  };
}

export type AnuncioPreparado = ProdutoCarregado & { categorias: CategoriaMl[] };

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
      const [{ categorias }, anterior] = await Promise.all([
        sugerirCategorias({ accessToken: acesso.accessToken, texto: r.produto.nome }),
        categoriaGuardada(context.userId, CANAL, data.produtoId),
      ]);
      return {
        ok: true,
        anuncio: {
          ...r.produto,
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
      const campos = camposDaFicha(r.atributos, !!lido.produto.ean);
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
  /** Ligar ao produto da Pólia. Não passa a controlar estoque de quem não controla. */
  ligar: z.boolean(),
});

export type ResultadoAnuncioMl =
  | { ok: false; error: string }
  | {
      ok: true;
      itemId: string;
      link: string | null;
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
