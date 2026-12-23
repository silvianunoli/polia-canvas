import { createClient } from "npm:@supabase/supabase-js@2";
import { avisoAutenticoShopee, pedidoDoAvisoShopee } from "../_shared/shopee.ts";

// Aviso de pedido da Shopee (Fase 3b, etapa 3b.4, VND-17). URL cadastrada no
// Console do app, em Push Mechanism, aviso order_status_push (code 3). Aqui só
// confere a assinatura e põe o pedido na fila canal_eventos; quem busca o pedido e
// registra a venda é o shopee-sync, chamado pelo pg_cron. verify_jwt desligado:
// quem chama é a Shopee. Ela espera 2xx com corpo vazio, e desliga o aviso de quem
// falha muito: aviso autêntico que não serve recebe 200 mesmo assim.

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
// O Console pode dar uma chave só para os avisos; sem ela, vale a do app.
const CHAVE = (Deno.env.get("SHOPEE_PUSH_KEY") || Deno.env.get("SHOPEE_PARTNER_KEY") || "").trim();
// Tem que ser igual ao que está cadastrado no Console: entra na assinatura.
const ENDERECO = `${SUPABASE_URL}/functions/v1/shopee-webhook`;

const supabaseAdmin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return new Response(null, { status: 405 });
  if (!CHAVE) {
    console.error("[shopee-webhook] Sem SHOPEE_PARTNER_KEY no ambiente.");
    return new Response(null, { status: 500 });
  }

  const corpoCru = await req.text();
  if (corpoCru.length > 100_000) return new Response(null, { status: 413 });
  const autentico = await avisoAutenticoShopee({
    chave: CHAVE,
    url: ENDERECO,
    corpoCru,
    assinatura: req.headers.get("authorization"),
  });
  if (!autentico) return new Response(null, { status: 401 });

  let corpo: unknown;
  try {
    corpo = JSON.parse(corpoCru);
  } catch {
    return new Response(null, { status: 400 });
  }
  const pedido = pedidoDoAvisoShopee(corpo);
  if (!pedido) return new Response(null, { status: 200 });

  const { data: conexao, error: erroConexao } = await supabaseAdmin
    .from("canal_conexoes")
    .select("id")
    .eq("canal", "shopee")
    .eq("shop_id", pedido.shopId)
    .eq("status", "conectada")
    .maybeSingle();
  // 500 faz a Shopee tentar de novo; a varredura de 15 minutos também cobre.
  if (erroConexao) return new Response(null, { status: 500 });
  if (!conexao) return new Response(null, { status: 200 });

  const { error } = await supabaseAdmin.rpc("enfileirar_evento_canal", {
    p_canal: "shopee",
    p_shop_id: pedido.shopId,
    p_id_externo: pedido.pedidoId,
  });
  if (error) {
    console.error("[shopee-webhook] Falha ao enfileirar:", error.message);
    return new Response(null, { status: 500 });
  }
  return new Response(null, { status: 200 });
});
