import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  anunciosDoItemShopee,
  type ItemApiShopee,
} from "../../supabase/functions/_shared/shopee.ts";
import type { AnuncioLinha } from "../../supabase/functions/_shared/canais.ts";
import { buscarIdsAnuncios, detalhesAnuncios, variacoesAnuncio } from "./shopeeApi";
import { obterAcessoShopee } from "./shopeeAcesso.server";
import {
  montarPrevia,
  salvarVinculos,
  salvarVinculosInput,
  temPro,
  type Previa,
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

export const salvarVinculosShopee = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => salvarVinculosInput.parse(input))
  .handler(async ({ data, context }) =>
    salvarVinculos({
      userId: context.userId,
      supabase: context.supabase,
      canal: CANAL,
      nomeCanal: "Shopee",
      artigo: "a",
      itens: data.itens,
    }),
  );
