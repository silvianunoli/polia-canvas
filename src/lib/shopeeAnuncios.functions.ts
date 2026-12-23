import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  anunciosDoItemShopee,
  type ItemApiShopee,
} from "../../supabase/functions/_shared/shopee.ts";
import type { AnuncioLinha } from "../../supabase/functions/_shared/canais.ts";
import { buscarIdsAnuncios, detalhesAnuncios, variacoesAnuncio } from "./shopeeApi";
import {
  FORMATOS_FOTO,
  FOTO_BYTES_MAX,
  descricaoDoItem,
  fotosDoItem,
  medidasDoItem,
} from "./shopeeImportar";
import { precoSemAcrescimo } from "./custosMarca";
import { obterAcessoShopee } from "./shopeeAcesso.server";
import {
  montarPrevia,
  salvarVinculos,
  salvarVinculosInput,
  temPro,
  type Previa,
  type ResultadoSalvar,
} from "./canalVinculos.server";

// Ligar anúncios da Shopee a produtos da Pólia (Fase 3b, etapa 3b.3, VND-17).
// Aqui só a busca na Shopee; sugestão, prévia e gravação moram em
// canalVinculos.server.ts, as mesmas dos outros canais.

const CANAL = "shopee";
const POR_PAGINA = 100;
const MAX_ANUNCIOS = 500;
const POR_DETALHE = 50;
const SIMULTANEAS = 5;

export const listarAnunciosShopee = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(
    async ({
      context,
    }): Promise<{ ok: false; error: string } | ({ ok: true; incompleto: boolean } & Previa)> => {
      if (!(await temPro(context.userId)))
        return { ok: false, error: "A integração com a Shopee é do plano Pro." };
      const { acesso, error } = await obterAcessoShopee(context.userId);
      if (!acesso) return { ok: false, error: error ?? "A Shopee não está conectada." };
      const loja = { accessToken: acesso.accessToken, shopId: acesso.shopId };
      const falhou = {
        ok: false as const,
        error: "A Shopee não devolveu os anúncios agora. Tenta de novo.",
      };

      // Ativos e pausados, até 500 no total.
      const ids: string[] = [];
      let incompleto = false;
      for (const status of ["NORMAL", "UNLIST"] as const) {
        let offset: number | null = 0;
        while (offset !== null) {
          if (ids.length >= MAX_ANUNCIOS) {
            incompleto = true;
            break;
          }
          const r: Awaited<ReturnType<typeof buscarIdsAnuncios>> = await buscarIdsAnuncios({
            ...loja,
            status,
            offset,
            limite: Math.min(POR_PAGINA, MAX_ANUNCIOS - ids.length),
          });
          if (r.error) return falhou;
          ids.push(...r.ids);
          offset = r.proximo;
        }
      }

      const itens: ItemApiShopee[] = [];
      for (let i = 0; i < ids.length; i += POR_DETALHE) {
        const r = await detalhesAnuncios({ ...loja, ids: ids.slice(i, i + POR_DETALHE) });
        if (r.error) return falhou;
        itens.push(...r.itens);
      }

      // As variações vêm numa chamada por anúncio: algumas por vez.
      const linhas: AnuncioLinha[] = [];
      for (let i = 0; i < itens.length; i += SIMULTANEAS) {
        const respostas = await Promise.all(
          itens.slice(i, i + SIMULTANEAS).map(async (item) => {
            if (!item.has_model || item.item_id == null) return anunciosDoItemShopee(item, null);
            const r = await variacoesAnuncio({ ...loja, itemId: String(item.item_id) });
            // Sem as variações, o anúncio viraria uma linha só e ligaria o estoque errado.
            return r.error || !r.variacoes?.model?.length
              ? null
              : anunciosDoItemShopee(item, r.variacoes);
          }),
        );
        for (const r of respostas) {
          if (!r) return falhou;
          linhas.push(...r);
        }
      }

      return { ok: true, ...(await montarPrevia(context.userId, CANAL, linhas)), incompleto };
    },
  );

/** O acréscimo que ela configurou para a Shopee, em %. null se o banco não respondeu. */
async function acrescimoDaShopee(userId: string): Promise<number | null> {
  const { data, error } = await supabaseAdmin
    .from("custos_marca" as never)
    .select("acrescimo_canais")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) return null;
  const canais = (data as unknown as { acrescimo_canais?: Record<string, number> } | null)
    ?.acrescimo_canais;
  return Number(canais?.shopee ?? 0);
}

export const salvarVinculosShopee = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => salvarVinculosInput.parse(input))
  .handler(async ({ data, context }): Promise<ResultadoSalvar> => {
    // O preço só serve ao produto novo, e o do anúncio já tem o acréscimo do canal:
    // guardado inteiro, "Atualizar anúncio" somaria o acréscimo de novo.
    const comPreco = data.itens.some((i) => i.destino === "novo" && i.preco);
    const acrescimo = comPreco ? await acrescimoDaShopee(context.userId) : 0;
    if (acrescimo === null)
      return {
        ok: false,
        error: "A Pólia One não conseguiu ler o acréscimo da Shopee. Tenta de novo.",
        ligados: 0,
        criados: 0,
        avisos: [],
        produtosCriados: [],
      };
    return salvarVinculos({
      userId: context.userId,
      supabase: context.supabase,
      canal: CANAL,
      nomeCanal: "Shopee",
      artigo: "a",
      itens: data.itens.map((i) =>
        i.preco ? { ...i, preco: precoSemAcrescimo(i.preco, acrescimo) } : i,
      ),
    });
  });

/**
 * Baixa uma foto do anúncio, só se for imagem que o cadastro aceita. Redirecionamento
 * não é seguido ("manual"; o Worker não conhece "error"): cai no !res.ok.
 */
async function baixarFoto(url: string): Promise<{ bytes: ArrayBuffer; tipo: string } | null> {
  try {
    const res = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(10_000) });
    const tipo = (res.headers.get("content-type") ?? "").split(";")[0].trim();
    if (!res.ok || !FORMATOS_FOTO[tipo]) return null;
    if (Number(res.headers.get("content-length") ?? 0) > FOTO_BYTES_MAX) return null;
    const bytes = await res.arrayBuffer();
    return bytes.byteLength > 0 && bytes.byteLength <= FOTO_BYTES_MAX ? { bytes, tipo } : null;
  } catch {
    return null;
  }
}

/**
 * Descrição, medidas, fotos e preço por variação do anúncio ligado a um produto
 * (VND-47). Só preenche o que está vazio no cadastro. O anúncio sai da ligação
 * gravada no banco, nunca da tela. Um produto por chamada.
 */
export const trazerDetalhesShopee = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ produtoId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }): Promise<{ ok: boolean; error: string | null }> => {
    const falha = (error: string) => ({ ok: false, error });
    const { userId, supabase } = context;
    if (!(await temPro(userId))) return falha("A integração com a Shopee é do plano Pro.");

    const [{ data: linha }, { data: skusBanco }] = await Promise.all([
      supabaseAdmin
        .from("produtos")
        .select("descricao, foto_url, preco_venda, peso_kg, altura_cm, largura_cm, comprimento_cm")
        .eq("user_id", userId)
        .eq("id", data.produtoId)
        .maybeSingle(),
      supabaseAdmin
        .from("produto_skus")
        .select("id, preco_venda")
        .eq("user_id", userId)
        .eq("produto_id", data.produtoId)
        .eq("arquivado", false),
    ]);
    const produto = linha as unknown as Record<string, string | number | null> | null;
    if (!produto) return falha("Esse produto não foi encontrado.");
    const skus = (skusBanco as { id: string; preco_venda: number | null }[] | null) ?? [];
    if (!skus.length) return falha("Esse produto não tem anúncio ligado.");
    const { data: ligacoes } = await supabaseAdmin
      .from("anuncio_vinculos" as never)
      .select("produto_externo_id, sku_externo_id, sku_id")
      .eq("user_id", userId)
      .eq("canal", CANAL)
      .in(
        "sku_id",
        skus.map((s) => s.id),
      );
    const vinculos =
      (ligacoes as unknown as
        | { produto_externo_id: string; sku_externo_id: string; sku_id: string }[]
        | null) ?? [];
    const itemId = vinculos[0]?.produto_externo_id;
    if (!itemId) return falha("Esse produto não tem anúncio ligado.");

    const { acesso, error } = await obterAcessoShopee(userId);
    if (!acesso) return falha(error ?? "A Shopee não está conectada.");
    const loja = { accessToken: acesso.accessToken, shopId: acesso.shopId };
    const [{ itens }, { count: fotosAtuais, error: erroFotos }] = await Promise.all([
      detalhesAnuncios({ ...loja, ids: [itemId] }),
      supabaseAdmin
        .from("produto_fotos" as never)
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId)
        .eq("produto_id", data.produtoId),
    ]);
    const item = itens[0];
    if (!item) return falha("A Shopee não devolveu o anúncio agora.");

    let faltou = false;
    const acrescimo = await acrescimoDaShopee(userId);
    if (acrescimo === null) return falha("A Pólia One não conseguiu ler o acréscimo da Shopee.");
    // Variação com preço diferente do produto. O cadastro não deixa a sessão dela
    // gravar direto em produto_skus, então vai pelo servidor, filtrado pela dona.
    if (item.has_model) {
      const { variacoes, error: erroVariacoes } = await variacoesAnuncio({ ...loja, itemId });
      if (erroVariacoes || !variacoes) faltou = true;
      else
        for (const a of anunciosDoItemShopee(item, variacoes)) {
          const v = vinculos.find((x) => x.sku_externo_id === a.skuExternoId);
          const sku = skus.find((s) => s.id === v?.sku_id);
          if (!sku || sku.preco_venda != null || !a.preco) continue;
          const preco = precoSemAcrescimo(a.preco, acrescimo);
          if (preco === Number(produto.preco_venda)) continue;
          const { error: erroPreco } = await supabaseAdmin
            .from("produto_skus")
            .update({ preco_venda: preco } as never)
            .eq("user_id", userId)
            .eq("id", sku.id);
          if (erroPreco) faltou = true;
        }
    }

    const novo: Record<string, string | number> = {};
    const descricao = descricaoDoItem(item);
    if (!String(produto.descricao ?? "").trim() && descricao) novo.descricao = descricao;
    for (const [campo, valor] of Object.entries(medidasDoItem(item)))
      if (valor != null && produto[campo] == null) novo[campo] = valor;

    if (erroFotos) faltou = true;
    else if (!fotosAtuais && !produto.foto_url) {
      const bucket = supabase.storage.from("produtos-fotos");
      let ordem = 0;
      for (const url of fotosDoItem(item)) {
        const foto = await baixarFoto(url);
        const path = `${userId}/${data.produtoId}-shopee-${crypto.randomUUID()}.${FORMATOS_FOTO[foto?.tipo ?? ""]}`;
        const subiu =
          !!foto &&
          !(await bucket.upload(path, foto.bytes, { contentType: foto.tipo, upsert: false })).error;
        if (!subiu) {
          faltou = true;
          continue;
        }
        const { error: erroLinha } = await supabase
          .from("produto_fotos" as never)
          .insert({ user_id: userId, produto_id: data.produtoId, path, ordem } as never);
        if (erroLinha) {
          await bucket.remove([path]);
          faltou = true;
          continue;
        }
        if (ordem === 0) novo.foto_url = bucket.getPublicUrl(path).data.publicUrl;
        ordem++;
      }
      if (!ordem) faltou = true;
    }

    if (Object.keys(novo).length) {
      const { error: erroSalvar } = await supabase
        .from("produtos")
        .update(novo as never)
        .eq("user_id", userId)
        .eq("id", data.produtoId);
      if (erroSalvar) return falha("A Pólia One não conseguiu guardar os dados do anúncio.");
    }
    return faltou ? falha("Alguma foto ou preço do anúncio não veio.") : { ok: true, error: null };
  });
