import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { lerFiscal, type DadosFiscais } from "./dadosFiscais";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { precoNoCanal } from "@/lib/custosMarca";
import { salvarVinculos, temPro } from "./canalVinculos.server";
import {
  casarSkus,
  corpoDaAtualizacao,
  corpoDoPreco,
  podeReenviar,
  modoDeSalvar,
  precoAtual,
  situacaoDoAnuncio,
  type Situacao,
  problemasDaAtualizacao,
  type ModoDeSalvar,
  type ProdutoNoTiktok,
} from "./tiktokShopAtualizar";
import {
  atributosDaCategoria,
  atualizarAnuncio,
  atualizarPreco,
  criarRascunho,
  detalheProduto,
  enviarImagem,
  listarCategorias,
  listarDepositos,
  recomendarCategoria,
  tiktokAbertoPara,
  type CategoriaSugerida,
} from "./tiktokShopApi";
import { obterAcessoTiktok, type AcessoTiktok } from "./tiktokShopAcesso.server";
import { anunciosDoProduto } from "../../supabase/functions/_shared/tiktokShop.ts";
import {
  LIMITES_TIKTOK,
  atributosSemResposta,
  chaveDoEnvio,
  corpoDoRascunho,
  descricaoHtml,
  filtrarCategorias,
  problemasDoRascunho,
  type AtributoCategoria,
  type ItemRascunho,
  type Pacote,
} from "./tiktokShopPublicar";
import { eanOficial } from "@/lib/codigosProduto";
import { preencherFicha, type RespostaComum } from "./fichaAnuncio";
import { categoriaGuardada, dadosParaPreencher, guardarRespostas } from "./fichaAnuncio.server";

// "Anunciar no TikTok" (Fase 7, direção B, VND-09): um produto da Pólia vira
// rascunho na loja dela. Toda leitura e escrita aqui é filtrada pelo user_id da
// sessão; o que vem da tela é revalidado antes de ir para o TikTok.

const CANAL = "tiktok_shop";
const BUCKET = "produtos-fotos";

async function liberar(
  userId: string,
): Promise<{ acesso: AcessoTiktok | null; error: string | null }> {
  if (!(await temPro(userId)))
    return { acesso: null, error: "A integração com o TikTok Shop é do plano Pro." };
  if (!tiktokAbertoPara(userId))
    return { acesso: null, error: "O envio para o TikTok Shop ainda não está liberado." };
  return obterAcessoTiktok(userId);
}

export type ProdutoParaAnunciar = {
  id: string;
  nome: string;
  fotos: number;
  /** Já tem anúncio do TikTok ligado: não anuncia de novo por aqui. */
  ligado: boolean;
  /** Foi enviado, mas o anúncio não está ligado: o pedido não baixaria o estoque. */
  semLigacao: boolean;
};

type Enviado = { id: string; tiktok_produto_id: string; controla_estoque: boolean | null };

/** Produtos já enviados ao TikTok (têm o id do anúncio guardado). */
async function produtosEnviados(userId: string): Promise<Enviado[]> {
  const { data } = await supabaseAdmin
    .from("produtos")
    .select("id, tiktok_produto_id, controla_estoque")
    .eq("user_id", userId)
    .eq("arquivado", false)
    .not("tiktok_produto_id" as never, "is", null);
  return (data as unknown as Enviado[] | null) ?? [];
}

/** Produtos com alguma variação ligada a um anúncio do TikTok. */
async function produtosVinculados(userId: string): Promise<Set<string>> {
  const { data } = await supabaseAdmin
    .from("anuncio_vinculos" as never)
    .select("sku_id")
    .eq("user_id", userId)
    .eq("canal", "tiktok_shop");
  const ids = ((data as unknown as { sku_id: string }[]) ?? []).map((v) => v.sku_id);
  if (!ids.length) return new Set();
  const { data: skus } = await supabaseAdmin
    .from("produto_skus")
    .select("produto_id")
    .eq("user_id", userId)
    .in("id", ids);
  return new Set(((skus as { produto_id: string }[]) ?? []).map((s) => s.produto_id));
}

/** Enviados ou ligados: esses não são anunciados de novo. */
async function produtosLigados(userId: string): Promise<Set<string>> {
  const [enviados, vinculados] = await Promise.all([
    produtosEnviados(userId),
    produtosVinculados(userId),
  ]);
  return new Set([...enviados.map((p) => p.id), ...vinculados]);
}

export const listarProdutosParaAnunciar = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(
    async ({
      context,
    }): Promise<{ ok: false; error: string } | { ok: true; produtos: ProdutoParaAnunciar[] }> => {
      const { acesso, error } = await liberar(context.userId);
      if (!acesso) return { ok: false, error: error ?? "O TikTok Shop não está conectado." };
      const [{ data: produtos, error: erro }, { data: fotos }, enviados, vinculados] =
        await Promise.all([
          supabaseAdmin
            .from("produtos")
            .select("id, nome, tipo, foto_url")
            .eq("user_id", context.userId)
            .eq("arquivado", false)
            .order("nome"),
          supabaseAdmin
            .from("produto_fotos" as never)
            .select("produto_id")
            .eq("user_id", context.userId),
          produtosEnviados(context.userId),
          produtosVinculados(context.userId),
        ]);
      const foiEnviado = new Set(enviados.map((p) => p.id));
      if (erro) return { ok: false, error: "A Pólia One não conseguiu ler os produtos agora." };
      const quantas = new Map<string, number>();
      for (const f of (fotos as unknown as { produto_id: string }[] | null) ?? [])
        quantas.set(f.produto_id, (quantas.get(f.produto_id) ?? 0) + 1);
      return {
        ok: true,
        produtos: (
          (produtos as
            | { id: string; nome: string; tipo: string; foto_url: string | null }[]
            | null) ?? []
        )
          .filter((p) => p.tipo === "fisico")
          .map((p) => ({
            id: p.id,
            nome: p.nome,
            fotos: quantas.get(p.id) ?? (caminhoDaFoto(p.foto_url, context.userId) ? 1 : 0),
            ligado: foiEnviado.has(p.id) || vinculados.has(p.id),
            semLigacao: foiEnviado.has(p.id) && !vinculados.has(p.id),
          })),
      };
    },
  );

/** Caminho no Storage de uma foto_url antiga, só se for do bucket e da pasta dela. */
function caminhoDaFoto(url: string | null, userId: string): string | null {
  const marca = `/storage/v1/object/public/${BUCKET}/${userId}/`;
  const i = url?.indexOf(marca) ?? -1;
  if (!url || i < 0) return null;
  const nome = url.slice(i + marca.length).split("?")[0];
  return nome && !nome.includes("..") ? `${userId}/${nome}` : null;
}

type ProdutoCarregado = {
  nome: string;
  descricao: string;
  pacote: Partial<Pacote>;
  fotos: string[];
  itens: ItemRascunho[];
  nomeDoEixo: string;
  fiscal: DadosFiscais;
};

async function carregarProduto(
  userId: string,
  produtoId: string,
): Promise<{ produto: ProdutoCarregado | null; error: string | null }> {
  const falha = (error: string) => ({ produto: null, error });
  const { data } = await supabaseAdmin
    .from("produtos")
    .select(
      "nome, tipo, descricao, foto_url, preco_venda, peso_kg, altura_cm, largura_cm, comprimento_cm, eixos_variacao, fiscal, sku, ean",
    )
    .eq("user_id", userId)
    .eq("id", produtoId)
    .eq("arquivado", false)
    .maybeSingle();
  const p = data as unknown as {
    nome: string;
    tipo: string;
    descricao: string | null;
    foto_url: string | null;
    preco_venda: number | null;
    peso_kg: number | null;
    altura_cm: number | null;
    largura_cm: number | null;
    comprimento_cm: number | null;
    eixos_variacao: unknown;
    fiscal: unknown;
    sku: string | null;
    ean: string | null;
  } | null;
  if (!p || p.tipo !== "fisico") return falha("Esse produto não pode ser anunciado.");

  const eixos = Array.isArray(p.eixos_variacao) ? p.eixos_variacao : [];
  if (eixos.length > 1)
    return falha(
      "Produto com duas variações combinadas ainda não sai da Pólia. Crie o anúncio direto no TikTok e ligue depois.",
    );
  const eixo = eixos[0] as { nome?: unknown } | string | undefined;
  const nomeDoEixo =
    (typeof eixo === "string" ? eixo : typeof eixo?.nome === "string" ? eixo.nome : "") || "Modelo";

  const [{ data: skusBanco }, { data: fotosBanco }, { data: custos }] = await Promise.all([
    supabaseAdmin
      .from("produto_skus")
      .select("id, variacao, sku, ean, preco_venda")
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
  const skus =
    (skusBanco as unknown as
      | {
          id: string;
          variacao: string | null;
          sku: string | null;
          ean: string | null;
          preco_venda: number | null;
        }[]
      | null) ?? [];
  const { data: saldos } = skus.length
    ? await supabaseAdmin
        .from("estoque_saldos" as never)
        .select("sku_id, saldo")
        .in(
          "sku_id",
          skus.map((s) => s.id),
        )
    : { data: [] };
  const saldoDe = new Map(
    ((saldos as unknown as { sku_id: string; saldo: number }[]) ?? []).map((s) => [
      s.sku_id,
      Number(s.saldo),
    ]),
  );
  const acrescimo = Number(
    (custos as unknown as { acrescimo_canais?: Record<string, number> } | null)?.acrescimo_canais
      ?.tiktok_shop ?? 0,
  );
  const preco = (v: number | null) => precoNoCanal(Number(v ?? p.preco_venda ?? 0), acrescimo);

  const itens: ItemRascunho[] = skus.length
    ? skus.map((s) => ({
        skuId: s.id,
        codigo: s.sku?.trim() || (skus.length === 1 && p.sku?.trim()) || null,
        ean: eanOficial(s.ean || (skus.length === 1 ? p.ean : null)),
        variacao: s.variacao?.trim() || null,
        preco: preco(s.preco_venda),
        quantidade: Math.max(0, Math.floor(saldoDe.get(s.id) ?? 0)),
      }))
    : [
        {
          skuId: null,
          codigo: p.sku,
          ean: eanOficial(p.ean),
          variacao: null,
          preco: preco(null),
          quantidade: 0,
        },
      ];

  let fotos = ((fotosBanco as unknown as { path: string }[] | null) ?? []).map((f) => f.path);
  if (!fotos.length) {
    const antiga = caminhoDaFoto(p.foto_url, userId);
    if (antiga) fotos = [antiga];
  }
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
      fotos: fotos.slice(0, LIMITES_TIKTOK.fotosMax),
      itens,
      nomeDoEixo,
      fiscal: lerFiscal(p.fiscal),
    },
    error: null,
  };
}

export type RascunhoPreparado = {
  titulo: string;
  descricao: string;
  pacote: Partial<Pacote>;
  fotos: string[];
  itens: ItemRascunho[];
  categoria: CategoriaSugerida | null;
  atributos: AtributoCategoria[];
  /** O que o cadastro e os envios anteriores já respondem. */
  sugeridas: RespostaComum[];
  /** A API do TikTok não recebe: a tela mostra pra colar na Central do Vendedor. */
  fiscal: DadosFiscais;
};

const prepararInput = z.object({
  produtoId: z.string().uuid(),
  titulo: z.string().trim().max(LIMITES_TIKTOK.tituloMax).optional(),
  descricao: z.string().trim().max(LIMITES_TIKTOK.descricaoMax).optional(),
});

/** Com lista, a tela do TikTok só deixa escolher: texto escrito não apareceria. */
async function sugeridasPara(
  userId: string,
  produtoId: string,
  categoriaId: string,
  atributos: AtributoCategoria[],
): Promise<RespostaComum[]> {
  const dados = await dadosParaPreencher({ userId, canal: CANAL, produtoId, categoriaId });
  return preencherFicha(
    atributos.map((a) => ({ ...a, texto: !a.opcoes.length, unidades: [] })),
    dados,
  );
}

/** Monta a tela de revisão: dados do produto e a categoria que o TikTok sugere. Não grava nada. */
export const prepararRascunhoTiktok = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => prepararInput.parse(input))
  .handler(
    async ({
      data,
      context,
    }): Promise<{ ok: false; error: string } | { ok: true; rascunho: RascunhoPreparado }> => {
      const { acesso, error } = await liberar(context.userId);
      if (!acesso) return { ok: false, error: error ?? "O TikTok Shop não está conectado." };
      const { produto, error: erroProduto } = await carregarProduto(context.userId, data.produtoId);
      if (!produto)
        return { ok: false, error: erroProduto ?? "Esse produto não pode ser anunciado." };

      const titulo = (data.titulo || produto.nome).slice(0, LIMITES_TIKTOK.tituloMax);
      const descricao = data.descricao ?? produto.descricao;
      // Na abertura vale a categoria do último envio; "Sugerir de novo" pergunta ao TikTok.
      let categoria =
        data.titulo === undefined
          ? await categoriaGuardada(context.userId, CANAL, data.produtoId)
          : null;
      let r = categoria
        ? await atributosDaCategoria({ ...acesso, categoriaId: categoria.id })
        : null;
      if (!r || r.error) {
        ({ categoria } = await recomendarCategoria({
          ...acesso,
          titulo,
          descricaoHtml: descricaoHtml(descricao),
        }));
        r = categoria ? await atributosDaCategoria({ ...acesso, categoriaId: categoria.id }) : null;
      }
      if (r?.error)
        return { ok: false, error: "O TikTok não devolveu a ficha da categoria. Tenta de novo." };
      const atributos = r?.atributos ?? [];
      return {
        ok: true,
        rascunho: {
          titulo,
          descricao,
          pacote: produto.pacote,
          fotos: produto.fotos.map(
            (f) => supabaseAdmin.storage.from(BUCKET).getPublicUrl(f).data.publicUrl,
          ),
          itens: produto.itens,
          categoria,
          atributos,
          sugeridas: categoria
            ? await sugeridasPara(context.userId, data.produtoId, categoria.id, atributos)
            : [],
          fiscal: produto.fiscal,
        },
      };
    },
  );

/** Busca manual, para quando a sugestão do TikTok não vem ou vem errada. */
export const buscarCategoriasTiktok = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ termo: z.string().trim().min(2).max(60) }).parse(input),
  )
  .handler(
    async ({
      data,
      context,
    }): Promise<{ ok: false; error: string } | { ok: true; categorias: CategoriaSugerida[] }> => {
      const { acesso, error } = await liberar(context.userId);
      if (!acesso) return { ok: false, error: error ?? "O TikTok Shop não está conectado." };
      const r = await listarCategorias(acesso);
      if (r.error)
        return {
          ok: false,
          error: `O TikTok não devolveu as categorias: ${r.error.slice(0, 200)}`,
        };
      return { ok: true, categorias: filtrarCategorias(r.arvore, data.termo) };
    },
  );

/** Campos obrigatórios da categoria que ela escolheu. */
export const fichaDaCategoriaTiktok = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({ categoriaId: z.string().regex(/^\d{1,30}$/), produtoId: z.string().uuid() })
      .parse(input),
  )
  .handler(
    async ({
      data,
      context,
    }): Promise<
      | { ok: false; error: string }
      | { ok: true; atributos: AtributoCategoria[]; sugeridas: RespostaComum[] }
    > => {
      const { acesso, error } = await liberar(context.userId);
      if (!acesso) return { ok: false, error: error ?? "O TikTok Shop não está conectado." };
      const r = await atributosDaCategoria({ ...acesso, categoriaId: data.categoriaId });
      if (r.error)
        return { ok: false, error: "O TikTok não devolveu a ficha da categoria. Tenta de novo." };
      return {
        ok: true,
        atributos: r.atributos,
        sugeridas: await sugeridasPara(
          context.userId,
          data.produtoId,
          data.categoriaId,
          r.atributos,
        ),
      };
    },
  );

const enviarInput = z.object({
  produtoId: z.string().uuid(),
  titulo: z.string().trim().min(1).max(LIMITES_TIKTOK.tituloMax),
  descricao: z.string().trim().min(1).max(LIMITES_TIKTOK.descricaoMax),
  categoriaId: z.string().regex(/^\d{1,30}$/),
  categoriaNome: z.string().max(300).optional(),
  pacote: z.object({
    pesoKg: z.number().positive().max(LIMITES_TIKTOK.pesoKgMax),
    alturaCm: z.number().positive().max(LIMITES_TIKTOK.medidaCmMax),
    larguraCm: z.number().positive().max(LIMITES_TIKTOK.medidaCmMax),
    comprimentoCm: z.number().positive().max(LIMITES_TIKTOK.medidaCmMax),
  }),
  itens: z
    .array(
      z.object({
        skuId: z.string().uuid().nullable(),
        preco: z.number().positive().max(LIMITES_TIKTOK.precoMax),
        quantidade: z.number().int().min(0).max(LIMITES_TIKTOK.quantidadeMax),
      }),
    )
    .min(1)
    .max(100),
  atributos: z
    .array(
      z.object({
        id: z.string().regex(/^\d{1,30}$/),
        valorId: z.string().max(30).nullable().optional(),
        texto: z.string().trim().max(200).nullable().optional(),
      }),
    )
    .max(60),
  /** Gerada pela tela: repetir o envio não cria anúncio duplicado. */
  chave: z.string().uuid(),
});

export type ResultadoEnvio =
  | { ok: false; error: string }
  | { ok: true; produtoExternoId: string; ligado: boolean };

export const enviarRascunhoTiktok = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => enviarInput.parse(input))
  .handler(async ({ data, context }): Promise<ResultadoEnvio> => {
    const falha = (error: string): ResultadoEnvio => ({ ok: false, error });
    const { acesso, error } = await liberar(context.userId);
    if (!acesso) return falha(error ?? "O TikTok Shop não está conectado.");
    const { produto, error: erroProduto } = await carregarProduto(context.userId, data.produtoId);
    if (!produto) return falha(erroProduto ?? "Esse produto não pode ser anunciado.");
    if ((await produtosLigados(context.userId)).has(data.produtoId))
      return falha("Esse produto já tem anúncio ligado no TikTok.");

    // Variação, código e nome vêm do banco; da tela só preço e quantidade.
    const daTela = new Map(data.itens.map((i) => [i.skuId ?? "", i]));
    if (
      daTela.size !== produto.itens.length ||
      produto.itens.some((i) => !daTela.has(i.skuId ?? ""))
    )
      return falha("As variações do produto mudaram. Recarregue a tela e confira de novo.");
    const itens = produto.itens.map((i) => ({
      ...i,
      preco: daTela.get(i.skuId ?? "")!.preco,
      quantidade: daTela.get(i.skuId ?? "")!.quantidade,
    }));

    const faltas = problemasDoRascunho({
      titulo: data.titulo,
      descricao: data.descricao,
      categoriaId: data.categoriaId,
      fotos: produto.fotos.length,
      pacote: data.pacote,
      itens,
    });
    if (faltas.length) return falha(faltas[0]);

    const ficha = await atributosDaCategoria({ ...acesso, categoriaId: data.categoriaId });
    if (ficha.error) return falha("O TikTok não devolveu a ficha da categoria. Tenta de novo.");
    const semResposta = atributosSemResposta(ficha.atributos, data.atributos);
    if (semResposta.length) return falha(`Preencha na ficha: ${semResposta.join(", ")}.`);

    const deposito = await listarDepositos(acesso);
    if (!deposito.depositoId)
      return falha(
        "A loja no TikTok não tem um depósito de envio ativo. Cadastre o endereço de envio na Central do Vendedor.",
      );

    const { imagens, error: erroFoto } = await subirFotos(acesso, produto.fotos);
    if (erroFoto) return falha(erroFoto);

    const criado = await criarRascunho({
      ...acesso,
      corpo: corpoDoRascunho({
        titulo: data.titulo,
        descricao: data.descricao,
        categoriaId: data.categoriaId,
        imagens,
        pacote: data.pacote,
        itens,
        nomeDoEixo: produto.nomeDoEixo,
        depositoId: deposito.depositoId,
        atributos: ficha.atributos,
        respostas: data.atributos,
        chave: await chaveDoEnvio(data),
      }),
    });
    if (!criado.produtoId)
      return falha(`O TikTok recusou o rascunho: ${(criado.error ?? "sem motivo").slice(0, 300)}`);

    // O peso e as medidas ficam no produto, para o próximo envio e para o frete.
    await context.supabase
      .from("produtos")
      .update({
        peso_kg: data.pacote.pesoKg,
        altura_cm: data.pacote.alturaCm,
        largura_cm: data.pacote.larguraCm,
        comprimento_cm: data.pacote.comprimentoCm,
      } as never)
      .eq("user_id", context.userId)
      .eq("id", data.produtoId);

    if (!produto.descricao.trim())
      await context.supabase
        .from("produtos")
        .update({ descricao: data.descricao } as never)
        .eq("user_id", context.userId)
        .eq("id", data.produtoId);

    await context.supabase
      .from("produtos")
      .update({ tiktok_produto_id: criado.produtoId } as never)
      .eq("user_id", context.userId)
      .eq("id", data.produtoId);

    await guardarRespostas({
      userId: context.userId,
      canal: CANAL,
      produtoId: data.produtoId,
      categoria: { id: data.categoriaId, nome: data.categoriaNome },
      respostas: data.atributos,
    }).catch(() => null);

    const ligado = itens.some((i) => !i.skuId)
      ? (
          await ligarSemVariacao(context, acesso, [
            { id: data.produtoId, externoId: criado.produtoId, quantidade: itens[0].quantidade },
          ])
        ).ligados === 1
      : await ligarRascunho(context.userId, acesso, criado.produtoId, itens);
    return { ok: true, produtoExternoId: criado.produtoId, ligado };
  });

type ParaLigar = {
  id: string;
  externoId: string;
  /** Quantidade que foi para o anúncio. Sem ela, vale a que está no TikTok. */
  quantidade?: number;
};

/**
 * Produto sem variação (ou com uma só) ligado ao SKU único do anúncio. Quem não
 * tem linha de estoque na Pólia ganha uma aqui. Peça sem controle de estoque é
 * ligada sem passar a controlar (mesma regra do Mercado Livre, VND-46).
 */
async function ligarSemVariacao(
  context: { userId: string; supabase: Parameters<typeof salvarVinculos>[0]["supabase"] },
  acesso: AcessoTiktok,
  produtos: ParaLigar[],
): Promise<{ ligados: number }> {
  if (!produtos.length) return { ligados: 0 };
  const ids = produtos.map((p) => p.id);
  const [{ data: donos }, { data: skus }] = await Promise.all([
    supabaseAdmin
      .from("produtos")
      .select("id, controla_estoque")
      .eq("user_id", context.userId)
      .in("id", ids),
    supabaseAdmin
      .from("produto_skus")
      .select("id, produto_id")
      .eq("user_id", context.userId)
      .eq("arquivado", false)
      .in("produto_id", ids),
  ]);
  const controla = new Map(
    ((donos as { id: string; controla_estoque: boolean | null }[] | null) ?? []).map((p) => [
      p.id,
      !!p.controla_estoque,
    ]),
  );
  const meus = (skus as { id: string; produto_id: string }[] | null) ?? [];
  const comEstoque: Parameters<typeof salvarVinculos>[0]["itens"] = [];
  const semEstoque: Parameters<typeof salvarVinculos>[0]["itens"] = [];
  for (const p of produtos) {
    const daPolia = meus.filter((s) => s.produto_id === p.id);
    if (!controla.has(p.id) || daPolia.length > 1) continue;
    const { produto } = await detalheProduto({ ...acesso, produtoId: p.externoId });
    const linhas = produto ? anunciosDoProduto(produto) : [];
    if (linhas.length !== 1 || linhas[0].status === "DELETED") continue;
    (controla.get(p.id) ? comEstoque : semEstoque).push({
      produtoExternoId: p.externoId,
      skuExternoId: linhas[0].skuExternoId,
      destino: daPolia.length ? `sku:${daPolia[0].id}` : `produto:${p.id}`,
      quantidade: p.quantidade ?? linhas[0].quantidade,
    });
  }
  let ligados = 0;
  for (const [itens, semControle] of [
    [comEstoque, false],
    [semEstoque, true],
  ] as const) {
    if (!itens.length) continue;
    const r = await salvarVinculos({
      userId: context.userId,
      supabase: context.supabase,
      canal: "tiktok_shop",
      nomeCanal: "TikTok Shop",
      semEstoque: semControle,
      itens,
    });
    ligados += r.ligados;
  }
  return { ligados };
}

/**
 * O Worker tem teto de chamadas externas por pedido (50), e cada anúncio gasta
 * algumas: a tela chama em lotes até acabar.
 */
const LOTE_LIGACAO = 4;

const pendentesInput = z.object({
  /** Quantos pendentes já foram tentados sem ligar: o próximo lote começa depois. */
  pular: z.number().int().min(0).max(10_000),
});

/** Liga um lote dos anúncios já enviados que ficaram sem ligação. */
export const ligarPendentesTiktok = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => pendentesInput.parse(input))
  .handler(
    async ({
      data,
      context,
    }): Promise<
      { ok: false; error: string } | { ok: true; tentados: number; ligados: number; restam: number }
    > => {
      const { acesso, error } = await liberar(context.userId);
      if (!acesso) return { ok: false, error: error ?? "O TikTok Shop não está conectado." };
      const [enviados, vinculados] = await Promise.all([
        produtosEnviados(context.userId),
        produtosVinculados(context.userId),
      ]);
      const pendentes = enviados
        .filter((p) => !vinculados.has(p.id))
        .sort((a, b) => a.id.localeCompare(b.id));
      const lote = pendentes.slice(data.pular, data.pular + LOTE_LIGACAO);
      const { ligados } = await ligarSemVariacao(
        context,
        acesso,
        lote.map((p) => ({ id: p.id, externoId: p.tiktok_produto_id })),
      );
      return {
        ok: true,
        tentados: lote.length,
        ligados,
        restam: Math.max(0, pendentes.length - data.pular - lote.length),
      };
    },
  );

/** Liga cada SKU do rascunho ao da Pólia, para o pedido baixar o estoque certo. */
async function ligarRascunho(
  userId: string,
  acesso: AcessoTiktok,
  produtoExternoId: string,
  itens: ItemRascunho[],
): Promise<boolean> {
  if (itens.some((i) => !i.skuId)) return false;
  // O detalhe traz o nome de cada variação; a resposta da criação, não.
  const { produto } = await detalheProduto({ ...acesso, produtoId: produtoExternoId });
  const skus = produto?.skus ?? [];
  const linhas = itens.flatMap((i) => {
    const sku =
      itens.length === 1 && skus.length === 1
        ? skus[0]
        : skus.find(
            (s) =>
              (!!i.codigo && s.seller_sku === i.codigo) ||
              s.sales_attributes?.some((a) => a.value_name === i.variacao),
          );
    return sku?.id
      ? [
          {
            user_id: userId,
            canal: "tiktok_shop",
            produto_externo_id: produtoExternoId,
            sku_externo_id: sku.id,
            sku_id: i.skuId!,
          },
        ]
      : [];
  });
  if (linhas.length !== itens.length) return false;
  const { error } = await supabaseAdmin
    .from("anuncio_vinculos" as never)
    .upsert(linhas as never, { onConflict: "user_id,canal,sku_externo_id" });
  return !error;
}

/** Fotos: uma por vez, na ordem do cadastro (a primeira é a capa). */
async function subirFotos(
  acesso: AcessoTiktok,
  caminhos: string[],
): Promise<{ imagens: string[]; error: string | null }> {
  const imagens: string[] = [];
  for (const [n, caminho] of caminhos.entries()) {
    const { data: arquivo } = await supabaseAdmin.storage.from(BUCKET).download(caminho);
    if (!arquivo || arquivo.size > LIMITES_TIKTOK.fotoBytesMax)
      return { imagens, error: `A foto ${n + 1} não abriu ou passa de 10 MB.` };
    const r = await enviarImagem({
      accessToken: acesso.accessToken,
      arquivo,
      nome: caminho.split("/").pop() ?? `foto-${n + 1}.jpg`,
    });
    if (!r.uri)
      return { imagens, error: `O TikTok recusou a foto ${n + 1}: ${r.error ?? "sem motivo"}` };
    imagens.push(r.uri);
  }
  return { imagens, error: null };
}

// ── Situação de cada anúncio ─────────────────────────────────────────────

const MAX_CONSULTAS = 40;

/** produto da Pólia → anúncio no TikTok (o enviado por aqui ou o ligado à mão). */
async function anunciosDosProdutos(userId: string): Promise<Map<string, string>> {
  const [{ data: enviados }, { data: vinculos }, { data: skus }] = await Promise.all([
    supabaseAdmin
      .from("produtos")
      .select("id, tiktok_produto_id")
      .eq("user_id", userId)
      .eq("arquivado", false)
      .not("tiktok_produto_id" as never, "is", null),
    supabaseAdmin
      .from("anuncio_vinculos" as never)
      .select("produto_externo_id, sku_id")
      .eq("user_id", userId)
      .eq("canal", "tiktok_shop"),
    supabaseAdmin.from("produto_skus").select("id, produto_id").eq("user_id", userId),
  ]);
  const produtoDoSku = new Map(
    ((skus as { id: string; produto_id: string }[] | null) ?? []).map((s) => [s.id, s.produto_id]),
  );
  const mapa = new Map<string, string>();
  for (const v of (vinculos as unknown as
    | { produto_externo_id: string; sku_id: string }[]
    | null) ?? []) {
    const produtoId = produtoDoSku.get(v.sku_id);
    if (produtoId) mapa.set(produtoId, v.produto_externo_id);
  }
  // O enviado pela Pólia vale mais que o ligado à mão.
  for (const p of (enviados as unknown as { id: string; tiktok_produto_id: string }[] | null) ?? [])
    mapa.set(p.id, p.tiktok_produto_id);
  return mapa;
}

/** À parte da lista: a tela abre sem esperar o TikTok. Falha vira lista sem situação. */
export const situacaoDosAnunciosTiktok = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<Record<string, Situacao>> => {
    const { acesso } = await liberar(context.userId);
    if (!acesso) return {};
    const anuncios = [...(await anunciosDosProdutos(context.userId))].slice(0, MAX_CONSULTAS);
    const situacoes: Record<string, Situacao> = {};
    for (let i = 0; i < anuncios.length; i += 5)
      await Promise.all(
        anuncios.slice(i, i + 5).map(async ([produtoId, externoId]) => {
          const r = await detalheProduto({ ...acesso, produtoId: externoId });
          const situacao = r.produto ? situacaoDoAnuncio(r.produto as ProdutoNoTiktok) : null;
          if (situacao) situacoes[produtoId] = situacao;
        }),
      );
    return situacoes;
  });

// ── Atualizar um anúncio já enviado ──────────────────────────────────────

const RECUSA_STATUS: Record<string, string> = {
  PENDING: "O anúncio está em análise no TikTok. Dá para atualizar depois que a análise terminar.",
  FAILED: "O TikTok reprovou o anúncio. Corrija na Central do Vendedor e envie de novo por lá.",
  SELLER_DEACTIVATED: "O anúncio está desativado na loja. Ative no TikTok para atualizar.",
  PLATFORM_DEACTIVATED: "O TikTok desativou este anúncio. Confira o motivo na Central do Vendedor.",
  FREEZE: "O TikTok congelou este anúncio. Confira o motivo na Central do Vendedor.",
  DELETED: "Este anúncio foi apagado no TikTok. Use Desligar anúncio para enviar de novo.",
};

/** O anúncio do produto, lido no TikTok, com o par de cada variação. */
async function carregarAnuncio(userId: string, acesso: AcessoTiktok, produtoId: string) {
  const falha = (error: string, sumiu = false) => ({ anuncio: null, error, sumiu });
  const { produto, error } = await carregarProduto(userId, produtoId);
  if (!produto) return falha(error ?? "Esse produto não pode ser anunciado.");
  const [{ data: linha }, { data: skus }, { data: vinculos }] = await Promise.all([
    supabaseAdmin
      .from("produtos")
      .select("tiktok_produto_id")
      .eq("user_id", userId)
      .eq("id", produtoId)
      .maybeSingle(),
    supabaseAdmin
      .from("produto_skus")
      .select("id")
      .eq("user_id", userId)
      .eq("produto_id", produtoId),
    supabaseAdmin
      .from("anuncio_vinculos" as never)
      .select("produto_externo_id, sku_externo_id, sku_id")
      .eq("user_id", userId)
      .eq("canal", "tiktok_shop"),
  ]);
  const meus = new Set(((skus as { id: string }[] | null) ?? []).map((s) => s.id));
  const ligados = (
    (vinculos as unknown as
      | { produto_externo_id: string; sku_externo_id: string; sku_id: string }[]
      | null) ?? []
  ).filter((v) => meus.has(v.sku_id));
  const gravado = (linha as unknown as { tiktok_produto_id: string | null } | null)
    ?.tiktok_produto_id;
  const anuncios = new Set(ligados.map((v) => v.produto_externo_id));
  if (!gravado && anuncios.size > 1)
    return falha(
      "Este produto está ligado a mais de um anúncio. Atualize pela Central do Vendedor.",
    );
  const externoId = gravado ?? ligados[0]?.produto_externo_id;
  if (!externoId) return falha("Este produto ainda não tem anúncio enviado pela Pólia.");
  const detalhe = await detalheProduto({ ...acesso, produtoId: externoId });
  const noTiktok = detalhe.produto as ProdutoNoTiktok | null | undefined;
  if (!noTiktok)
    return falha(
      `O TikTok não devolveu o anúncio: ${(detalhe.error ?? "sem motivo").slice(0, 200)}`,
      true,
    );
  if (noTiktok.status === "DELETED") return falha(RECUSA_STATUS.DELETED, true);
  // Todos os vínculos da loja: variação ligada a outro produto trava o preço.
  const casados = casarSkus(
    noTiktok.skus ?? [],
    produto.itens,
    new Map(
      ((vinculos as unknown as { sku_externo_id: string; sku_id: string }[] | null) ?? []).map(
        (v) => [v.sku_externo_id, v.sku_id],
      ),
    ),
  );
  const pares = noTiktok.status === "DRAFT" && !podeReenviar(noTiktok.skus ?? []) ? null : casados;
  return { anuncio: { produto, externoId, noTiktok, pares }, error: null, sumiu: false };
}

export type AtualizacaoPreparada = {
  modo: ModoDeSalvar;
  tituloNoTiktok: string;
  titulo: string;
  descricao: string;
  fotos: string[];
  pacote: Partial<Pacote>;
  /** null: as variações não batem, e a Pólia não mexe no preço. */
  precos:
    | { skuExternoId: string; variacao: string | null; atual: number | null; novo: number }[]
    | null;
};

const produtoInput = z.object({ produtoId: z.string().uuid() });

export const prepararAtualizacaoTiktok = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => produtoInput.parse(input))
  .handler(
    async ({
      data,
      context,
    }): Promise<
      | { ok: false; error: string; sumiu?: boolean }
      | { ok: true; atualizacao: AtualizacaoPreparada }
    > => {
      const { acesso, error } = await liberar(context.userId);
      if (!acesso) return { ok: false, error: error ?? "O TikTok Shop não está conectado." };
      const r = await carregarAnuncio(context.userId, acesso, data.produtoId);
      if (!r.anuncio) return { ok: false, error: r.error, sumiu: r.sumiu };
      const { produto, noTiktok, pares } = r.anuncio;
      const modo = modoDeSalvar(noTiktok.status);
      if (!modo)
        return {
          ok: false,
          error: RECUSA_STATUS[noTiktok.status ?? ""] ?? "O anúncio não pode ser atualizado agora.",
        };
      return {
        ok: true,
        atualizacao: {
          modo,
          tituloNoTiktok: noTiktok.title ?? "",
          titulo: produto.nome.slice(0, LIMITES_TIKTOK.tituloMax),
          descricao: produto.descricao,
          fotos: produto.fotos.map(
            (f) => supabaseAdmin.storage.from(BUCKET).getPublicUrl(f).data.publicUrl,
          ),
          pacote: produto.pacote,
          precos: pares
            ? (noTiktok.skus ?? []).map((s) => ({
                skuExternoId: s.id!,
                variacao: pares.get(s.id!)!.variacao,
                atual: precoAtual(s),
                novo: pares.get(s.id!)!.preco,
              }))
            : null,
        },
      };
    },
  );

const atualizarInput = z.object({
  produtoId: z.string().uuid(),
  titulo: z.string().trim().max(LIMITES_TIKTOK.tituloMax),
  descricao: z.string().trim().max(LIMITES_TIKTOK.descricaoMax),
  partes: z.object({
    preco: z.boolean(),
    texto: z.boolean(),
    fotos: z.boolean(),
    pacote: z.boolean(),
  }),
  precos: z
    .array(
      z.object({
        skuExternoId: z.string().regex(/^\d{1,30}$/),
        preco: z.number().positive().max(LIMITES_TIKTOK.precoMax),
      }),
    )
    .max(100),
});

export const atualizarAnuncioTiktok = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => atualizarInput.parse(input))
  .handler(async ({ data, context }): Promise<{ ok: false; error: string } | { ok: true }> => {
    const falha = (error: string) => ({ ok: false as const, error });
    const { acesso, error } = await liberar(context.userId);
    if (!acesso) return falha(error ?? "O TikTok Shop não está conectado.");
    const r = await carregarAnuncio(context.userId, acesso, data.produtoId);
    if (!r.anuncio) return falha(r.error);
    const { produto, externoId, noTiktok, pares } = r.anuncio;
    const modo = modoDeSalvar(noTiktok.status);
    if (!modo)
      return falha(
        RECUSA_STATUS[noTiktok.status ?? ""] ?? "O anúncio não pode ser atualizado agora.",
      );
    const skus = noTiktok.skus ?? [];
    const precos = new Map(data.precos.map((p) => [p.skuExternoId, p.preco]));
    if (data.partes.preco && (!pares || skus.some((s) => !precos.has(s.id ?? ""))))
      return falha("As variações mudaram. Recarregue a tela e confira de novo.");
    const faltas = problemasDaAtualizacao({
      partes: data.partes,
      titulo: data.titulo,
      descricao: data.descricao,
      fotos: produto.fotos.length,
      pacote: produto.pacote,
      precos: [...precos.values()],
    });
    if (faltas.length) return falha(faltas[0]);

    let imagens: string[] = [];
    if (data.partes.fotos) {
      const fotos = await subirFotos(acesso, produto.fotos);
      if (fotos.error) return falha(fotos.error);
      imagens = fotos.imagens;
    }
    const precoAParte = data.partes.preco && modo === "LISTING";
    const temResto =
      data.partes.texto ||
      data.partes.fotos ||
      data.partes.pacote ||
      (data.partes.preco && !precoAParte);
    if (temResto) {
      const enviado = await atualizarAnuncio({
        ...acesso,
        produtoId: externoId,
        corpo: corpoDaAtualizacao({
          modo,
          partes: data.partes,
          titulo: data.titulo,
          descricao: data.descricao,
          imagens,
          pacote: produto.pacote,
          skus,
          precos,
        }),
      });
      if (enviado.error)
        return falha(`O TikTok recusou a atualização: ${enviado.error.slice(0, 300)}`);
    }
    if (precoAParte) {
      const preco = await atualizarPreco({
        ...acesso,
        produtoId: externoId,
        corpo: corpoDoPreco(precos),
      });
      if (preco.error)
        return falha(
          `${temResto ? "O restante foi enviado, mas o" : "O"} TikTok recusou o preço: ${preco.error.slice(0, 300)}`,
        );
    }
    return { ok: true };
  });

/** Para anúncio apagado no TikTok: a Pólia esquece e o produto pode ser enviado de novo. */
export const desligarAnuncioTiktok = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => produtoInput.parse(input))
  .handler(async ({ data, context }): Promise<{ ok: boolean }> => {
    const { data: skus } = await supabaseAdmin
      .from("produto_skus")
      .select("id")
      .eq("user_id", context.userId)
      .eq("produto_id", data.produtoId);
    const ids = ((skus as { id: string }[] | null) ?? []).map((s) => s.id);
    const { error: erroVinculo } = ids.length
      ? await supabaseAdmin
          .from("anuncio_vinculos" as never)
          .delete()
          .eq("user_id", context.userId)
          .eq("canal", "tiktok_shop")
          .in("sku_id", ids)
      : { error: null };
    const { error } = await context.supabase
      .from("produtos")
      .update({ tiktok_produto_id: null } as never)
      .eq("user_id", context.userId)
      .eq("id", data.produtoId);
    return { ok: !error && !erroVinculo };
  });
