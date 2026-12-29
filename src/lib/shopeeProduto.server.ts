import { eanOficial } from "@/lib/codigosProduto";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { precoNoCanal } from "@/lib/custosMarca";
import { lerFiscal, type DadosFiscais } from "./dadosFiscais";
import {
  opcoesDoProduto,
  semFiscalShopee,
  TETOS,
  type ItemShopee,
  type Pacote,
} from "./shopeePublicar";

// O produto da Pólia do jeito que o anúncio da Shopee precisa (VND-47). Toda
// leitura é filtrada pelo user_id da sessão.

const BUCKET = "produtos-fotos";
export const CANAL = "shopee";

/** Caminho no Storage de uma foto_url antiga, só se for do bucket e da pasta dela. */
function caminhoDaFoto(url: string | null, userId: string): string | null {
  const marca = `/storage/v1/object/public/${BUCKET}/${userId}/`;
  const i = url?.indexOf(marca) ?? -1;
  if (!url || i < 0) return null;
  const nome = url.slice(i + marca.length).split("?")[0];
  return nome && !nome.includes("..") ? `${userId}/${nome}` : null;
}

/**
 * A Shopee só aceita JPG e PNG. A pasta é conferida aqui porque a leitura usa a chave
 * do servidor: um caminho com ".." sairia da pasta dela, e até do bucket.
 */
const aceita = (caminho: string | null, userId: string): caminho is string =>
  !!caminho &&
  caminho.startsWith(`${userId}/`) &&
  /^[\w-]+(\/[\w-][\w.-]*)+$/.test(caminho) &&
  !caminho.includes("..") &&
  /\.(jpe?g|png)$/i.test(caminho);

export const urlDaFoto = (caminho: string) =>
  supabaseAdmin.storage.from(BUCKET).getPublicUrl(caminho).data.publicUrl;

export const baixarDoCadastro = async (caminho: string) =>
  (await supabaseAdmin.storage.from(BUCKET).download(caminho)).data;

export type ProdutoParaShopee = { id: string; nome: string; fotos: number; ligado: boolean };

export async function produtosParaShopee(userId: string): Promise<ProdutoParaShopee[] | null> {
  const [
    { data: produtos, error },
    { data: fotos, error: erroFotos },
    { data: vinculos, error: erroVinculos },
  ] = await Promise.all([
    supabaseAdmin
      .from("produtos")
      .select("id, nome, foto_url")
      .eq("user_id", userId)
      .eq("arquivado", false)
      .eq("tipo", "fisico")
      .order("nome"),
    supabaseAdmin
      .from("produto_fotos" as never)
      .select("produto_id, path")
      .eq("user_id", userId),
    supabaseAdmin
      .from("anuncio_vinculos" as never)
      .select("produto_skus!inner(produto_id)")
      .eq("user_id", userId)
      .eq("canal", CANAL),
  ]);
  if (error || erroFotos || erroVinculos) return null;
  const quantas = new Map<string, number>();
  for (const f of (fotos as unknown as { produto_id: string; path: string }[] | null) ?? [])
    quantas.set(f.produto_id, (quantas.get(f.produto_id) ?? 0) + (aceita(f.path, userId) ? 1 : 0));
  const ligados = new Set(
    ((vinculos as unknown as { produto_skus: { produto_id: string } }[] | null) ?? []).map(
      (v) => v.produto_skus.produto_id,
    ),
  );
  return ((produtos as { id: string; nome: string; foto_url: string | null }[] | null) ?? []).map(
    (p) => ({
      id: p.id,
      nome: p.nome,
      fotos: quantas.get(p.id) ?? (aceita(caminhoDaFoto(p.foto_url, userId), userId) ? 1 : 0),
      ligado: ligados.has(p.id),
    }),
  );
}

export type ProdutoShopee = {
  nome: string;
  descricao: string;
  pacote: Partial<Pacote>;
  /** Caminhos no Storage. */
  fotos: string[];
  eixos: string[];
  itens: ItemShopee[];
  prazoDias: number;
  fiscal: DadosFiscais;
};

type Lido = { produto: ProdutoShopee; error: null } | { produto: null; error: string };

type SkuBanco = {
  id: string;
  variacao: string | null;
  sku: string | null;
  ean: string | null;
  preco_venda: number | null;
  opcoes: unknown;
};

/** Saldo de cada variação e quais já tiveram movimento. null se o banco não respondeu. */
async function estoqueDosSkus(userId: string, ids: string[]) {
  if (!ids.length) return { saldos: new Map<string, number>(), comMovimento: new Set<string>() };
  const [saldos, ...historicos] = await Promise.all([
    supabaseAdmin
      .from("estoque_saldos" as never)
      .select("sku_id, saldo")
      .in("sku_id", ids),
    // Uma consulta curta por variação: a lista de movimentos inteira pararia em 1.000 linhas.
    ...ids.map((id) =>
      supabaseAdmin
        .from("estoque_movimentos")
        .select("sku_id")
        .eq("user_id", userId)
        .eq("sku_id", id)
        .limit(1),
    ),
  ]);
  if (saldos.error || historicos.some((h) => h.error)) return null;
  return {
    saldos: new Map(
      ((saldos.data as unknown as { sku_id: string; saldo: number }[] | null) ?? []).map((s) => [
        s.sku_id,
        Math.max(0, Math.floor(Number(s.saldo) || 0)),
      ]),
    ),
    comMovimento: new Set(ids.filter((_, n) => !!historicos[n].data?.length)),
  };
}

/**
 * O que costuma ser igual na marca inteira, do último produto preenchido, para ela
 * não digitar tudo de novo. O NCM e o CEST são de cada produto e nunca vêm de outro.
 */
export async function fiscalDaMarca(
  userId: string,
  f: DadosFiscais,
): Promise<{ fiscal: DadosFiscais; fiscalSugerido: boolean }> {
  if (!semFiscalShopee(f)) return { fiscal: f, fiscalSugerido: false };
  const { data } = await supabaseAdmin
    .from("produtos")
    .select("fiscal")
    .eq("user_id", userId)
    .not("fiscal->>cfopInterno", "is", null)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!data) return { fiscal: f, fiscalSugerido: false };
  const { cfopInterno, cfopExterno, csosn, origem, unidade } = lerFiscal(
    (data as { fiscal?: unknown }).fiscal,
  );
  return {
    fiscal: { ...f, cfopInterno, cfopExterno, csosn, origem, unidade },
    fiscalSugerido: true,
  };
}

export async function carregarProdutoShopee(userId: string, produtoId: string): Promise<Lido> {
  const falha = (error: string): Lido => ({ produto: null, error });
  const [
    { data },
    { data: skusBanco, error: erroSkus },
    { data: fotosBanco, error: erroFotos },
    { data: custos, error: erroCustos },
  ] = await Promise.all([
    supabaseAdmin
      .from("produtos")
      .select(
        "nome, descricao, foto_url, preco_venda, peso_kg, altura_cm, largura_cm, comprimento_cm, eixos_variacao, prazo_dias_uteis, pronta_entrega, fiscal, sku, ean",
      )
      .eq("user_id", userId)
      .eq("id", produtoId)
      .eq("arquivado", false)
      .eq("tipo", "fisico")
      .maybeSingle(),
    supabaseAdmin
      .from("produto_skus")
      .select("id, variacao, sku, ean, preco_venda, opcoes")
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
    eixos_variacao: unknown;
    prazo_dias_uteis: number | null;
    pronta_entrega: boolean | null;
    fiscal: unknown;
    sku: string | null;
    ean: string | null;
  } | null;
  if (!p || erroSkus) return falha("Esse produto não pode ser anunciado.");
  // Foto ou acréscimo que não veio trocaria as fotos do anúncio, ou o preço.
  if (erroFotos || erroCustos)
    return falha("A Pólia One não conseguiu ler o produto agora. Tenta de novo.");
  let skus = (skusBanco as unknown as SkuBanco[] | null) ?? [];
  // A linha padrão, sem nome, fica guardada quando ainda tem saldo antigo: não é variação.
  if (skus.some((s) => s.variacao)) skus = skus.filter((s) => s.variacao);
  if (skus.length > TETOS.variacoes)
    return falha(`A Shopee aceita até ${TETOS.variacoes} variações por anúncio.`);
  const opcoes = opcoesDoProduto(p.eixos_variacao, skus);
  if (!opcoes)
    return falha(
      "A Shopee aceita até duas opções por anúncio, como Cor e Tamanho, e este produto tem três.",
    );

  const estoque = await estoqueDosSkus(
    userId,
    skus.map((s) => s.id),
  );
  if (!estoque) return falha("A Pólia One não conseguiu ler o estoque agora. Tenta de novo.");
  const acrescimo = Number(
    (custos as unknown as { acrescimo_canais?: Record<string, number> } | null)?.acrescimo_canais
      ?.shopee ?? 0,
  );
  const preco = (v: number | null) => precoNoCanal(Number(v ?? p.preco_venda ?? 0), acrescimo);
  const itens: ItemShopee[] = skus.length
    ? skus.map((s, n) => ({
        skuId: s.id,
        codigo: s.sku?.trim() || (skus.length === 1 && p.sku?.trim()) || null,
        ean: eanOficial(s.ean || (skus.length === 1 ? p.ean : null)),
        variacao: s.variacao?.trim() || null,
        opcoes: opcoes.valores[n],
        preco: preco(s.preco_venda),
        quantidade: estoque.saldos.get(s.id) ?? 0,
        temMovimento: estoque.comMovimento.has(s.id),
      }))
    : [
        {
          skuId: null,
          codigo: p.sku?.trim() || null,
          ean: eanOficial(p.ean),
          variacao: null,
          opcoes: [],
          preco: preco(null),
          quantidade: 0,
          temMovimento: false,
        },
      ];

  let fotos = ((fotosBanco as unknown as { path: string }[] | null) ?? []).map((f) => f.path);
  if (!fotos.length) fotos = [caminhoDaFoto(p.foto_url, userId)].filter((f) => f !== null);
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
      fotos: fotos.filter((f) => aceita(f, userId)),
      eixos: opcoes.eixos,
      itens,
      prazoDias: p.pronta_entrega ? 0 : (p.prazo_dias_uteis ?? 0),
      fiscal: lerFiscal(p.fiscal),
    },
    error: null,
  };
}
