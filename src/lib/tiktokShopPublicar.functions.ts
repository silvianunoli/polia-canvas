import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { lerFiscal, type DadosFiscais } from "./dadosFiscais";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { precoNoCanal } from "@/lib/custosMarca";
import { temPro } from "./canalVinculos.server";
import {
  atributosDaCategoria,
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

// "Anunciar no TikTok" (Fase 7, direção B, VND-09): um produto da Pólia vira
// rascunho na loja dela. Toda leitura e escrita aqui é filtrada pelo user_id da
// sessão; o que vem da tela é revalidado antes de ir para o TikTok.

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
};

async function produtosLigados(userId: string): Promise<Set<string>> {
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

export const listarProdutosParaAnunciar = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(
    async ({
      context,
    }): Promise<{ ok: false; error: string } | { ok: true; produtos: ProdutoParaAnunciar[] }> => {
      const { acesso, error } = await liberar(context.userId);
      if (!acesso) return { ok: false, error: error ?? "O TikTok Shop não está conectado." };
      const [{ data: produtos, error: erro }, { data: fotos }, ligados] = await Promise.all([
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
        produtosLigados(context.userId),
      ]);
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
            ligado: ligados.has(p.id),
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
      "nome, tipo, descricao, foto_url, preco_venda, peso_kg, altura_cm, largura_cm, comprimento_cm, eixos_variacao, fiscal",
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
      .select("id, variacao, sku, preco_venda")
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
      | { id: string; variacao: string | null; sku: string | null; preco_venda: number | null }[]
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
        codigo: s.sku?.trim() || null,
        variacao: s.variacao?.trim() || null,
        preco: preco(s.preco_venda),
        quantidade: Math.max(0, Math.floor(saldoDe.get(s.id) ?? 0)),
      }))
    : [{ skuId: null, codigo: null, variacao: null, preco: preco(null), quantidade: 0 }];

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
  /** A API do TikTok não recebe: a tela mostra pra colar na Central do Vendedor. */
  fiscal: DadosFiscais;
};

const prepararInput = z.object({
  produtoId: z.string().uuid(),
  titulo: z.string().trim().max(LIMITES_TIKTOK.tituloMax).optional(),
  descricao: z.string().trim().max(LIMITES_TIKTOK.descricaoMax).optional(),
});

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
      const sugestao = await recomendarCategoria({
        ...acesso,
        titulo,
        descricaoHtml: descricaoHtml(descricao),
      });
      let atributos: AtributoCategoria[] = [];
      if (sugestao.categoria) {
        const r = await atributosDaCategoria({ ...acesso, categoriaId: sugestao.categoria.id });
        if (r.error)
          return { ok: false, error: "O TikTok não devolveu a ficha da categoria. Tenta de novo." };
        atributos = r.atributos;
      }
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
          categoria: sugestao.categoria,
          atributos,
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
    z.object({ categoriaId: z.string().regex(/^\d{1,30}$/) }).parse(input),
  )
  .handler(
    async ({
      data,
      context,
    }): Promise<{ ok: false; error: string } | { ok: true; atributos: AtributoCategoria[] }> => {
      const { acesso, error } = await liberar(context.userId);
      if (!acesso) return { ok: false, error: error ?? "O TikTok Shop não está conectado." };
      const r = await atributosDaCategoria({ ...acesso, categoriaId: data.categoriaId });
      if (r.error)
        return { ok: false, error: "O TikTok não devolveu a ficha da categoria. Tenta de novo." };
      return { ok: true, atributos: r.atributos };
    },
  );

const enviarInput = z.object({
  produtoId: z.string().uuid(),
  titulo: z.string().trim().min(1).max(LIMITES_TIKTOK.tituloMax),
  descricao: z.string().trim().min(1).max(LIMITES_TIKTOK.descricaoMax),
  categoriaId: z.string().regex(/^\d{1,30}$/),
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

    // Fotos: uma por vez, na ordem do cadastro (a primeira é a capa).
    const imagens: string[] = [];
    for (const [n, caminho] of produto.fotos.entries()) {
      const { data: arquivo } = await supabaseAdmin.storage.from(BUCKET).download(caminho);
      if (!arquivo || arquivo.size > LIMITES_TIKTOK.fotoBytesMax)
        return falha(`A foto ${n + 1} não abriu ou passa de 10 MB.`);
      const r = await enviarImagem({
        accessToken: acesso.accessToken,
        arquivo,
        nome: caminho.split("/").pop() ?? `foto-${n + 1}.jpg`,
      });
      if (!r.uri) return falha(`O TikTok recusou a foto ${n + 1}: ${r.error ?? "sem motivo"}`);
      imagens.push(r.uri);
    }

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

    const ligado = await ligarRascunho(context.userId, acesso, criado.produtoId, itens);
    return { ok: true, produtoExternoId: criado.produtoId, ligado };
  });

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
