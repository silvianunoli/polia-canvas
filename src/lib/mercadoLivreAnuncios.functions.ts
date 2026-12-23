import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  anunciosDoItem,
  type AnuncioApiMl,
} from "../../supabase/functions/_shared/mercadoLivre.ts";
import {
  FORMATOS_FOTO,
  FOTO_BYTES_MAX,
  fotosDoAnuncio,
  medidasDoAnuncio,
} from "./mercadoLivreImportar";
import {
  anuncioCompleto,
  buscarIdsAnuncios,
  descricaoDoAnuncio,
  detalhesAnuncios,
} from "./mercadoLivreApi";
import { obterAcessoMercadoLivre } from "./mercadoLivreAcesso.server";
import {
  montarPrevia,
  salvarVinculos,
  salvarVinculosInput,
  temPro,
  type LinhaPrevia,
  type OpcaoSku,
} from "./canalVinculos.server";

// Ligar anúncios do Mercado Livre a produtos da Pólia (Fase 3c, etapa 3c.2,
// VND-30). Aqui só a busca no Mercado Livre; sugestão, prévia e gravação moram
// em canalVinculos.server.ts, as mesmas do TikTok Shop.

const CANAL = "mercado_livre";
const POR_PAGINA = 100;
const MAX_ANUNCIOS = 500;
const POR_MULTIGET = 20;

export type { LinhaPrevia, OpcaoSku };

export const listarAnunciosMercadoLivre = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(
    async ({
      context,
    }): Promise<
      | { ok: false; error: string }
      | {
          ok: true;
          linhas: LinhaPrevia[];
          skus: OpcaoSku[];
          produtosSemEstoque: { produtoId: string; nome: string }[];
          incompleto: boolean;
        }
    > => {
      if (!(await temPro(context.userId)))
        return { ok: false, error: "A integração com o Mercado Livre é do plano Pro." };
      const { acesso, error } = await obterAcessoMercadoLivre(context.userId);
      if (!acesso) return { ok: false, error: error ?? "O Mercado Livre não está conectado." };
      const falhou = {
        ok: false as const,
        error: "O Mercado Livre não devolveu os anúncios agora. Tenta de novo.",
      };

      // Ids dos anúncios ativos e pausados (o que a Pólia pausou ao zerar o estoque
      // também precisa aparecer), página por página, até 500 no total.
      const ids: string[] = [];
      let total = 0;
      for (const status of ["active", "paused"] as const) {
        let lidos = 0;
        for (let offset = 0; ids.length < MAX_ANUNCIOS; offset += POR_PAGINA) {
          const r = await buscarIdsAnuncios({
            accessToken: acesso.accessToken,
            vendedoraId: acesso.vendedoraId,
            status,
            offset,
            limite: Math.min(POR_PAGINA, MAX_ANUNCIOS - ids.length),
          });
          if (r.error) return falhou;
          ids.push(...r.ids);
          lidos += r.ids.length;
          if (offset === 0) total += r.total;
          if (r.ids.length < POR_PAGINA || lidos >= r.total) break;
        }
      }

      // Detalhe com as variações, 20 por chamada, 5 chamadas por vez.
      const lotes: string[][] = [];
      for (let i = 0; i < ids.length; i += POR_MULTIGET) lotes.push(ids.slice(i, i + POR_MULTIGET));
      const anuncios: AnuncioApiMl[] = [];
      for (let i = 0; i < lotes.length; i += 5) {
        const respostas = await Promise.all(
          lotes
            .slice(i, i + 5)
            .map((lote) => detalhesAnuncios({ accessToken: acesso.accessToken, ids: lote })),
        );
        if (respostas.some((r) => r.error)) return falhou;
        for (const r of respostas) anuncios.push(...r.anuncios);
      }

      return {
        ok: true,
        ...(await montarPrevia(context.userId, CANAL, anuncios.flatMap(anunciosDoItem))),
        incompleto: total > ids.length,
      };
    },
  );

export const salvarVinculosMercadoLivre = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => salvarVinculosInput.parse(input))
  .handler(async ({ data, context }) =>
    salvarVinculos({
      userId: context.userId,
      supabase: context.supabase,
      canal: CANAL,
      nomeCanal: "Mercado Livre",
      itens: data.itens,
    }),
  );

/** Baixa uma foto do anúncio, só se for imagem que o cadastro aceita. */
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
 * Descrição, medidas e fotos do anúncio ligado a um produto da Pólia (VND-46).
 * Só preenche o que está vazio no cadastro: o que ela escreveu não é trocado. O
 * anúncio sai da ligação gravada no banco, nunca da tela. Um produto por chamada.
 */
export const trazerDetalhesMercadoLivre = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ produtoId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }): Promise<{ ok: boolean; error: string | null }> => {
    const falha = (error: string) => ({ ok: false, error });
    const { userId, supabase } = context;
    if (!(await temPro(userId))) return falha("A integração com o Mercado Livre é do plano Pro.");

    const { data: linha } = await supabaseAdmin
      .from("produtos")
      .select("descricao, foto_url, peso_kg, altura_cm, largura_cm, comprimento_cm")
      .eq("user_id", userId)
      .eq("id", data.produtoId)
      .maybeSingle();
    const produto = linha as unknown as Record<string, string | number | null> | null;
    if (!produto) return falha("Esse produto não foi encontrado.");
    const { data: skus } = await supabaseAdmin
      .from("produto_skus")
      .select("id")
      .eq("user_id", userId)
      .eq("produto_id", data.produtoId);
    const idsSku = ((skus as { id: string }[] | null) ?? []).map((s) => s.id);
    if (!idsSku.length) return falha("Esse produto não tem anúncio ligado.");
    const { data: vinculo } = await supabaseAdmin
      .from("anuncio_vinculos" as never)
      .select("produto_externo_id")
      .eq("user_id", userId)
      .eq("canal", CANAL)
      .in("sku_id", idsSku)
      .limit(1)
      .maybeSingle();
    const itemId = (vinculo as unknown as { produto_externo_id: string } | null)
      ?.produto_externo_id;
    if (!itemId) return falha("Esse produto não tem anúncio ligado.");

    const { acesso, error } = await obterAcessoMercadoLivre(userId);
    if (!acesso) return falha(error ?? "O Mercado Livre não está conectado.");
    const [{ anuncio }, { texto }, { count: fotosAtuais, error: erroFotos }] = await Promise.all([
      anuncioCompleto({ accessToken: acesso.accessToken, itemId }),
      descricaoDoAnuncio({ accessToken: acesso.accessToken, itemId }),
      supabaseAdmin
        .from("produto_fotos" as never)
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId)
        .eq("produto_id", data.produtoId),
    ]);
    if (!anuncio) return falha("O Mercado Livre não devolveu o anúncio agora.");

    const novo: Record<string, string | number> = {};
    if (!String(produto.descricao ?? "").trim() && texto) novo.descricao = texto;
    for (const [campo, valor] of Object.entries(medidasDoAnuncio(anuncio)))
      if (valor != null && produto[campo] == null) novo[campo] = valor;

    let faltouFoto = !!erroFotos;
    if (!erroFotos && !fotosAtuais && !produto.foto_url) {
      let ordem = 0;
      for (const url of fotosDoAnuncio(anuncio)) {
        const foto = await baixarFoto(url);
        if (!foto) {
          faltouFoto = true;
          continue;
        }
        const path = `${userId}/${data.produtoId}-ml-${crypto.randomUUID()}.${FORMATOS_FOTO[foto.tipo]}`;
        const bucket = supabase.storage.from("produtos-fotos");
        const { error: erroSubir } = await bucket.upload(path, foto.bytes, {
          contentType: foto.tipo,
          upsert: false,
        });
        if (erroSubir) {
          faltouFoto = true;
          continue;
        }
        const { error: erroLinha } = await supabase
          .from("produto_fotos" as never)
          .insert({ user_id: userId, produto_id: data.produtoId, path, ordem } as never);
        if (erroLinha) {
          await bucket.remove([path]);
          faltouFoto = true;
          continue;
        }
        if (ordem === 0) novo.foto_url = bucket.getPublicUrl(path).data.publicUrl;
        ordem++;
      }
    }

    if (Object.keys(novo).length) {
      const { error: erroSalvar } = await supabase
        .from("produtos")
        .update(novo as never)
        .eq("user_id", userId)
        .eq("id", data.produtoId);
      if (erroSalvar) return falha("A Pólia One não conseguiu guardar os dados do anúncio.");
    }
    return faltouFoto ? falha("Alguma foto do anúncio não veio.") : { ok: true, error: null };
  });
