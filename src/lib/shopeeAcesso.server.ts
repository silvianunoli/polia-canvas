import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { registrarEventoSistema } from "@/lib/founder-eventos.server";
import {
  tokenComTrava,
  type CanalComTrava,
  type RpcBanco,
} from "../../supabase/functions/_shared/mercadoLivreAcesso.ts";
import { renovarTokens } from "./shopeeApi";

// Acesso à loja conectada da Shopee no Worker (Fase 3b, VND-17). O token vale 4
// horas e a renovação troca o par inteiro: usa a mesma trava do Mercado Livre
// (ADR-003), com chave própria.

export const CANAL_SHOPEE: CanalComTrava = {
  chave: (conexaoId) => `shopee_token:${conexaoId}`,
  reconectar: "A autorização da Shopee venceu. Conecta de novo.",
  ocupado: "A Shopee está renovando o acesso. Tenta de novo em instantes.",
  semResposta: "A Pólia One não conseguiu falar com a Shopee agora.",
};

export type AcessoShopee = { conexaoId: string; accessToken: string; shopId: string };

const rpc: RpcBanco = (nome, args) => supabaseAdmin.rpc(nome as never, args as never);

async function marcarErro(conexaoId: string, motivo: string) {
  await supabaseAdmin
    .from("canal_conexoes" as never)
    .update({
      status: "erro",
      ultimo_erro: CANAL_SHOPEE.reconectar,
      updated_at: new Date().toISOString(),
    } as never)
    .eq("id", conexaoId);
  registrarEventoSistema({
    tipo: "integration_failure",
    origem: "shopeeAcesso.server",
    servico: "shopee",
    detalhes: { motivo },
  });
}

export async function obterAcessoShopee(
  userId: string,
  opcoes: { agora?: () => number; esperar?: (ms: number) => Promise<void> } = {},
): Promise<{ acesso: AcessoShopee | null; error: string | null }> {
  const { data } = await supabaseAdmin
    .from("canal_conexoes" as never)
    .select("id, status, shop_id")
    .eq("user_id", userId)
    .eq("canal", "shopee")
    .maybeSingle();
  const c = data as unknown as { id: string; status: string; shop_id: string | null } | null;
  if (!c || c.status !== "conectada" || !c.shop_id)
    return { acesso: null, error: "A Shopee não está conectada." };
  const shopId = c.shop_id;

  const { accessToken, error } = await tokenComTrava(c.id, {
    rpc,
    renovar: (refreshToken) => renovarTokens({ refreshToken, shopId }),
    marcarErro,
    canal: CANAL_SHOPEE,
    ...opcoes,
  });
  if (!accessToken) return { acesso: null, error };
  return { acesso: { conexaoId: c.id, accessToken, shopId }, error: null };
}
