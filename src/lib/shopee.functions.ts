import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { registrarEventoSistema } from "@/lib/founder-eventos.server";
import { temProjete } from "@/lib/planos";
import {
  lerLoja,
  montarUrlAutorizacao,
  shopeeAbertaPara,
  shopeeConfigurada,
  trocarCodigoPorTokens,
} from "./shopeeApi";

// Conexão com a Shopee (Fase 3b, VND-17). Mesmo desenho do Mercado Livre: state
// guardado e conferido na volta, token no Supabase Vault. A autorização sempre
// começa na Pólia: volta sem state, ou com state que não bate, é recusada.

const CANAL = "shopee";
const SO_PRO = "A integração com a Shopee é do plano Pro.";
const FECHADA = "A Pólia One ainda não abriu a conexão com a Shopee.";
const NAO_SALVOU = "A Pólia One conectou com a Shopee, mas não conseguiu salvar. Tenta de novo.";

interface ConexaoRow {
  id: string;
  status: "pendente" | "aguardando_confirmacao" | "conectada" | "erro";
  state_pendente: string | null;
  shop_id: string | null;
  loja_nome: string | null;
  ultimo_sync: string | null;
  ultimo_erro: string | null;
  cuida_estoque: boolean;
}

async function lerConexao(userId: string): Promise<ConexaoRow | null> {
  const { data } = await supabaseAdmin
    .from("canal_conexoes" as never)
    .select(
      "id, status, state_pendente, shop_id, loja_nome, ultimo_sync, ultimo_erro, cuida_estoque",
    )
    .eq("user_id", userId)
    .eq("canal", CANAL)
    .maybeSingle();
  return (data as unknown as ConexaoRow) ?? null;
}

async function temPro(userId: string): Promise<boolean> {
  const { data } = await supabaseAdmin
    .from("profiles")
    .select("plano")
    .eq("id", userId)
    .maybeSingle();
  return temProjete(data?.plano as string | null | undefined);
}

export const statusConexaoShopee = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    if (!shopeeConfigurada()) return { configurado: false as const };
    const [conexao, pro, vinculos] = await Promise.all([
      lerConexao(context.userId),
      temPro(context.userId),
      supabaseAdmin
        .from("anuncio_vinculos" as never)
        .select("id", { count: "exact", head: true })
        .eq("user_id", context.userId)
        .eq("canal", CANAL),
    ]);
    const conectada = conexao?.status === "conectada";
    // Fechada para as clientes até o teste com loja real. Quem já tem loja ligada
    // continua vendo, para poder desconectar.
    if (!conectada && !shopeeAbertaPara(context.userId)) return { configurado: false as const };
    return {
      configurado: true as const,
      liberado: pro,
      conectada,
      lojaNome: conectada ? conexao.loja_nome : null,
      ultimoSync: conectada ? conexao.ultimo_sync : null,
      erro: conexao?.status === "erro" ? conexao.ultimo_erro : null,
      anunciosLigados: vinculos.count ?? 0,
      cuidaEstoque: conexao?.cuida_estoque ?? false,
    };
  });

export const iniciarConexaoShopee = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    if (!shopeeAbertaPara(context.userId)) return { url: null, error: FECHADA };
    if (!(await temPro(context.userId))) return { url: null, error: SO_PRO };
    const atual = await lerConexao(context.userId);
    if (atual?.status === "conectada")
      return {
        url: null,
        error: "A Shopee já está conectada. Desconecta antes de trocar de loja.",
      };

    const state = crypto.randomUUID();
    const { error } = await supabaseAdmin.from("canal_conexoes" as never).upsert(
      {
        user_id: context.userId,
        canal: CANAL,
        status: "pendente",
        state_pendente: state,
        updated_at: new Date().toISOString(),
      } as never,
      { onConflict: "user_id,canal" },
    );
    if (error)
      return { url: null, error: "A Pólia One não conseguiu iniciar a conexão. Tenta de novo." };
    return montarUrlAutorizacao(state);
  });

const finalizarInput = z.object({
  code: z.string().min(1).max(500),
  state: z.string().min(1).max(100),
  shopId: z.string().regex(/^\d{1,15}$/),
});

export const finalizarConexaoShopee = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => finalizarInput.parse(input))
  .handler(
    async ({
      data,
      context,
    }): Promise<{ ok: boolean; error: string | null; lojaNome?: string }> => {
      if (!shopeeAbertaPara(context.userId)) return { ok: false, error: FECHADA };
      const conexao = await lerConexao(context.userId);
      if (!conexao || conexao.state_pendente !== data.state)
        return { ok: false, error: "Essa conexão expirou ou não é sua. Tenta conectar de novo." };
      if (!(await temPro(context.userId))) return { ok: false, error: SO_PRO };

      // O state vale uma vez: zera antes de trocar o code.
      await supabaseAdmin
        .from("canal_conexoes" as never)
        .update({ state_pendente: null } as never)
        .eq("id", conexao.id);

      // O shop_id vem pela URL, mas a troca só passa se o code for dessa loja.
      const { tokens, error } = await trocarCodigoPorTokens({
        code: data.code,
        shopId: data.shopId,
      });
      if (error || !tokens)
        return { ok: false, error: error ?? "A Shopee não confirmou a autorização." };

      // Mesma loja em outra conta da Pólia: o aviso de pedido não saberia de quem é a venda.
      const { data: outra } = await supabaseAdmin
        .from("canal_conexoes" as never)
        .select("id")
        .eq("canal", CANAL)
        .eq("shop_id", data.shopId)
        .neq("user_id", context.userId)
        .maybeSingle();
      if (outra)
        return {
          ok: false,
          error: "Essa loja da Shopee já está conectada em outra conta da Pólia One.",
        };

      // Sem o nome a conexão vale do mesmo jeito: o cartão usa um nome genérico.
      const { loja, error: erroLoja } = await lerLoja({
        accessToken: tokens.accessToken,
        shopId: data.shopId,
      });
      if (!loja)
        registrarEventoSistema({
          tipo: "integration_failure",
          origem: "shopee.functions",
          servico: "shopee",
          detalhes: { motivo: "get_shop_info", erro: erroLoja },
        });

      const { error: erroTokens } = await supabaseAdmin.rpc(
        "canal_token_salvar" as never,
        {
          p_conexao_id: conexao.id,
          p_access: tokens.accessToken,
          p_refresh: tokens.refreshToken,
          p_access_expira: tokens.accessExpiraEm,
          p_refresh_expira: tokens.refreshExpiraEm,
        } as never,
      );
      if (erroTokens) return { ok: false, error: NAO_SALVOU };

      // Reconectou com OUTRA loja (a antiga tinha caído em erro): as ligações
      // eram de anúncios da loja antiga e não valem mais.
      if (conexao.shop_id && conexao.shop_id !== data.shopId)
        await supabaseAdmin
          .from("anuncio_vinculos" as never)
          .delete()
          .eq("user_id", context.userId)
          .eq("canal", CANAL);

      const lojaNome = loja?.nome ?? "Loja da Shopee";
      const { error: erroSalvar } = await supabaseAdmin
        .from("canal_conexoes" as never)
        .update({
          status: "conectada",
          shop_id: data.shopId,
          loja_nome: lojaNome,
          // Outra loja começa do zero: a varredura não herda a data da antiga.
          ...(conexao.shop_id !== data.shopId ? { ultimo_sync: null } : {}),
          regiao: loja?.regiao ?? null,
          ultimo_erro: null,
          updated_at: new Date().toISOString(),
        } as never)
        .eq("id", conexao.id);
      if (erroSalvar) return { ok: false, error: NAO_SALVOU };
      return { ok: true, error: null, lojaNome };
    },
  );

export const desconectarShopee = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    // Apaga a conexão (o gatilho leva os tokens do Vault) e os vínculos. Tirar a
    // autorização do lado da Shopee exige o login da vendedora lá. Vendas ficam.
    const { error } = await supabaseAdmin
      .from("canal_conexoes" as never)
      .delete()
      .eq("user_id", context.userId)
      .eq("canal", CANAL);
    if (error)
      return { ok: false, error: "A Pólia One não conseguiu desconectar agora. Tenta de novo." };
    await supabaseAdmin
      .from("anuncio_vinculos" as never)
      .delete()
      .eq("user_id", context.userId)
      .eq("canal", CANAL);
    return { ok: true, error: null };
  });

const cuidaEstoqueInput = z.object({ ligar: z.boolean() });

/**
 * Liga "A Pólia cuida do estoque" da Shopee. Ao ligar, o saldo de tudo que está
 * ligado a anúncio entra na fila e o shopee-sync manda em até 1 minuto.
 */
export const alternarCuidaEstoqueShopee = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => cuidaEstoqueInput.parse(input))
  .handler(async ({ data, context }) => {
    if (data.ligar && !(await temPro(context.userId))) return { ok: false, error: SO_PRO };
    const conexao = await lerConexao(context.userId);
    if (conexao?.status !== "conectada")
      return { ok: false, error: "A Shopee não está conectada." };
    const naoSalvou = {
      ok: false,
      error: "A Pólia One não conseguiu salvar agora. Tenta de novo.",
    };
    const gravar = async (ligada: boolean) => {
      const { error } = await supabaseAdmin
        .from("canal_conexoes" as never)
        .update({ cuida_estoque: ligada, updated_at: new Date().toISOString() } as never)
        .eq("id", conexao.id);
      return !error;
    };
    if (!data.ligar) return (await gravar(false)) ? { ok: true, error: null } : naoSalvou;

    const { data: vinculos, error: erroVinculos } = await supabaseAdmin
      .from("anuncio_vinculos" as never)
      .select("sku_id")
      .eq("user_id", context.userId)
      .eq("canal", CANAL);
    if (erroVinculos || !(await gravar(true))) return naoSalvou;
    const skuIds = [
      ...new Set(((vinculos as unknown as { sku_id: string }[]) ?? []).map((v) => v.sku_id)),
    ];
    if (skuIds.length) {
      // A função só enfileira loja com a chave ligada, por isso vem depois de gravar.
      const { error: erroFila } = await supabaseAdmin.rpc(
        "enfileirar_estoque_canal" as never,
        { p_sku_ids: skuIds } as never,
      );
      if (erroFila) {
        await gravar(false);
        return naoSalvou;
      }
    }
    return { ok: true, error: null };
  });
