import { createClient } from "npm:@supabase/supabase-js@2";
import {
  corpoAtualizarEstoque,
  dataDoPedido,
  depositosDoProduto,
  entregueNoTiktok,
  itensDoPedido,
  statusVendaDoPedido,
  type PedidoApiTiktok,
} from "../_shared/tiktokShop.ts";
import { taxaTiktokDaVenda, taxaTiktokPelaRegraDela } from "../_shared/taxaTiktokShop.ts";
import {
  taxaDoExtrato,
  taxasPrevistas,
  type TaxaInformada,
  type TransacaoPrevistaTiktok,
} from "../_shared/taxaInformadaTiktok.ts";
import {
  atualizarEstoqueTiktok,
  buscarPedidosAlterados,
  detalhePedidos,
  detalheProdutoTiktok,
  extratoDoPedido,
  pedidosPorStatusTiktok,
  pedirTokenTiktok,
  transacoesPrevistas,
  type CredenciaisTiktok,
} from "../_shared/tiktokShopCliente.ts";

// Sincronização do TikTok Shop (Fase 3a, etapa 3a.3, VND-05). Chamada só pelo
// pg_cron (disparar_tiktok_sync(), migração 20261024140000) a cada minuto, e só
// quando há trabalho. verify_jwt desligado: o segredo do cron mora no Vault e é
// conferido por RPC, igual ao lembretes-conta.
//
// 1. Varredura: loja sem sincronizar há 15 minutos busca os pedidos alterados
//    desde a última vez e põe na fila (cobre webhook perdido).
// 2. Fila: busca cada pedido completo e registra a venda (pago) ou cancela
//    (cancelado). Não pago não entra; quando pagar, o TikTok avisa de novo.
//    Entregue lá, o cartão vai para "Entregue" no quadro de Pedidos (VND-54).
// 3. Estoque (etapa 3a.4): variação ligada que mexeu na Pólia, com "A Pólia cuida
//    do estoque" ligado, manda o saldo para o TikTok (canal_fila_estoque,
//    migração 20261024180000). Roda depois dos pedidos: a baixa da venda que
//    acabou de entrar já vai junto. A quantidade enviada SUBSTITUI a disponível
//    lá, que já não conta as peças de pedido aberto. Por isso os pedidos são lidos
//    antes de cada envio, sem esperar aviso nem os 15 minutos, e a peça em pedido
//    ainda não pago é descontada (VND-52).
// 4. Taxa (VND-50): a venda entra com a taxa estimada; aqui ela vira a que o
//    TikTok informa, primeiro a previsão e depois o extrato do repasse. Cada
//    venda é conferida no máximo uma vez por hora.
// Token renovado aqui quando falta menos de 5 minutos para vencer.

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const APP_KEY = Deno.env.get("TIKTOK_SHOP_APP_KEY") ?? "";
const APP_SECRET = Deno.env.get("TIKTOK_SHOP_APP_SECRET") ?? "";
const CANAL = "tiktok_shop";
const MAX_EVENTOS = 100;
const MAX_TENTATIVAS = 5;
/** Vendas conferidas por loja a cada rodada; o resto fica para a próxima. */
const MAX_TAXAS = 100;
/** O extrato é uma chamada por pedido, então o teto por rodada é menor. */
const MAX_EXTRATOS = 20;
const HORA_MS = 60 * 60 * 1000;
const DIA_MS = 24 * HORA_MS;
const MARGEM_TOKEN_MS = 5 * 60 * 1000;
const MSG_RECONECTAR = "A autorização do TikTok Shop venceu. Conecta de novo.";

const supabaseAdmin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
const cred: CredenciaisTiktok = { appKey: APP_KEY, appSecret: APP_SECRET };

type Conexao = {
  id: string;
  user_id: string;
  shop_id: string;
  shop_cipher: string | null;
  ultimo_sync: string | null;
  varredura_tentada_em: string | null;
  cuida_estoque: boolean;
};
type Acesso = { accessToken: string; shopCipher: string };

async function autenticado(req: Request): Promise<boolean> {
  const recebido = req.headers.get("x-tiktok-sync-secret") ?? "";
  if (!recebido) return false;
  const { data, error } = await supabaseAdmin.rpc("conferir_segredo_tiktok_sync", {
    p_segredo: recebido,
  });
  if (error) console.error("[tiktok-sync] Falha ao conferir o segredo:", error.message);
  return data === true;
}

async function obterAcesso(c: Conexao): Promise<Acesso | null> {
  if (!c.shop_cipher) return null;
  const { data } = await supabaseAdmin.rpc("canal_token_ler", { p_conexao_id: c.id });
  const t = (
    data as
      | {
          access_token: string | null;
          refresh_token: string | null;
          access_expira_em: string | null;
        }[]
      | null
  )?.[0];
  if (!t?.access_token || !t.refresh_token) return null;
  const venceEm = t.access_expira_em ? Date.parse(t.access_expira_em) : 0;
  if (venceEm - Date.now() > MARGEM_TOKEN_MS)
    return { accessToken: t.access_token, shopCipher: c.shop_cipher };

  const { tokens } = await pedirTokenTiktok(cred, "refresh_token", t.refresh_token);
  if (!tokens) {
    await supabaseAdmin
      .from("canal_conexoes")
      .update({ status: "erro", ultimo_erro: MSG_RECONECTAR, updated_at: new Date().toISOString() })
      .eq("id", c.id);
    return null;
  }
  const { error } = await supabaseAdmin.rpc("canal_token_salvar", {
    p_conexao_id: c.id,
    p_access: tokens.accessToken,
    p_refresh: tokens.refreshToken,
    p_access_expira: tokens.accessExpiraEm,
    p_refresh_expira: tokens.refreshExpiraEm,
  });
  if (error) return null;
  return { accessToken: tokens.accessToken, shopCipher: c.shop_cipher };
}

async function temPro(userId: string): Promise<boolean> {
  const { data } = await supabaseAdmin
    .from("profiles")
    .select("plano")
    .eq("id", userId)
    .maybeSingle();
  const plano = (data as { plano?: string } | null)?.plano;
  return plano === "projete" || plano === "beta";
}

async function marcarEventos(ids: number[], erro: string | null) {
  if (!ids.length) return;
  if (!erro) {
    await supabaseAdmin
      .from("canal_eventos")
      .update({ processado_em: new Date().toISOString(), erro: null })
      .in("id", ids);
    return;
  }
  // Erro: conta a tentativa; na quinta, desiste (processado com o erro guardado).
  const { data } = await supabaseAdmin.from("canal_eventos").select("id, tentativas").in("id", ids);
  for (const e of (data as { id: number; tentativas: number }[]) ?? []) {
    const tentativas = e.tentativas + 1;
    await supabaseAdmin
      .from("canal_eventos")
      .update({
        tentativas,
        erro: erro.slice(0, 500),
        processado_em: tentativas >= MAX_TENTATIVAS ? new Date().toISOString() : null,
      })
      .eq("id", e.id);
  }
}

/**
 * Varre desde a última vez, do mais antigo para o mais novo. A data só avança até
 * onde leu tudo; emDia = todos os pedidos de até agora estão na fila.
 */
async function varrer(c: Conexao, acesso: Acesso): Promise<{ total: number; emDia: boolean }> {
  const agora = Date.now();
  const ultimo = c.ultimo_sync ? Date.parse(c.ultimo_sync) : agora - DIA_MS;
  const desdeSegundos = Math.floor(ultimo / 1000) - 5 * 60;
  let pagina: string | undefined;
  let total = 0;
  let lidoAte = 0;
  let emDia = false;
  for (let i = 0; i < 20 && !emDia; i++) {
    const r = await buscarPedidosAlterados(cred, { ...acesso, desdeSegundos, pageToken: pagina });
    if (r.error) return { total, emDia: false };
    const linhas = r.pedidos
      .filter((p) => p.id)
      .map((p) => ({
        canal: CANAL,
        shop_id: c.shop_id,
        id_externo: String(p.id),
        recebido_em: new Date().toISOString(),
        processado_em: null,
        tentativas: 0,
        erro: null,
      }));
    if (linhas.length) {
      const { error } = await supabaseAdmin
        .from("canal_eventos")
        .upsert(linhas, { onConflict: "canal,shop_id,id_externo" });
      if (error) return { total, emDia: false };
    }
    total += linhas.length;
    lidoAte = Math.max(lidoAte, (r.pedidos.at(-1)?.update_time ?? 0) * 1000);
    if (r.proximaPagina) pagina = r.proximaPagina;
    else emDia = true;
  }
  if (!emDia) console.error("[tiktok-sync] Varredura incompleta:", c.id);
  // Não coube tudo: a próxima varredura continua do último pedido lido.
  const ate = emDia ? agora : Math.min(lidoAte, agora);
  if (ate > ultimo)
    await supabaseAdmin
      .from("canal_conexoes")
      .update({ ultimo_sync: new Date(ate).toISOString() })
      .eq("id", c.id);
  return { total, emDia };
}

/** Linha do TikTok Shop em taxas_recebimento: regra dela (se preencheu) e o Frete Grátis. */
interface TaxaDaConexao {
  freteGratis: boolean;
  regra: { percentual: number; fixo: number } | null;
}

async function processarPedido(
  c: Conexao,
  pedido: PedidoApiTiktok,
  vinculos: Map<string, string>,
  taxa: TaxaDaConexao,
): Promise<string | null> {
  const status = statusVendaDoPedido(pedido.status);
  if (status === null) return null; // ainda não pago: quando pagar, o TikTok avisa de novo
  if (status === "cancelada") {
    const { error } = await supabaseAdmin.rpc("cancelar_venda_canal", {
      p_user_id: c.user_id,
      p_canal: CANAL,
      p_id_externo: String(pedido.id),
    });
    return error ? error.message : null;
  }
  const itens = itensDoPedido(pedido, vinculos);
  if (!itens.length) return "pedido sem itens";
  const semVinculo = itens.filter((i) => !i.sku_id).map((i) => i.nome);
  const observacao = [
    `Pedido ${pedido.id} do TikTok Shop`,
    semVinculo.length ? `sem produto ligado: ${[...new Set(semVinculo)].join(", ")}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
  const { error } = await supabaseAdmin.rpc("registrar_venda_canal", {
    p_user_id: c.user_id,
    p_canal: CANAL,
    p_id_externo: String(pedido.id),
    p_data: dataDoPedido(pedido.paid_time ?? pedido.create_time),
    p_itens: itens,
    // A taxa que ela preencheu no modal de taxas; em branco, a tabela oficial do
    // TikTok, por item e por faixa de preço (_shared/taxaTiktokShop.ts).
    p_taxa_canal:
      taxaTiktokPelaRegraDela(itens, taxa.regra) ??
      taxaTiktokDaVenda(itens, { freteGratis: taxa.freteGratis }),
    p_observacao: observacao,
  });
  return error ? error.message : null;
}

/** Entregue no canal: o cartão vai para "Entregue" no quadro. O dinheiro segue a receber (VND-54). */
async function marcarEntregue(c: Conexao, pedidoId: string): Promise<string | null> {
  const { error } = await supabaseAdmin.rpc("entregar_venda_canal", {
    p_user_id: c.user_id,
    p_canal: CANAL,
    p_id_externo: pedidoId,
  });
  return error ? `entrega: ${error.message}` : null;
}

/**
 * Fecha a linha da fila só se ela não foi pedida de novo depois da leitura: uma
 * venda que entrou no meio do envio marca pedido_em mais novo, e o saldo dela
 * sobe na próxima rodada em vez de se perder (revisão 3c.5, mesmo caso do ML).
 */
async function concluirFilaEstoque(skuIds: string[], pedidoEmDe: Map<string, string>) {
  for (const skuId of skuIds)
    await supabaseAdmin
      .from("canal_fila_estoque")
      .update({ pendente: false, enviado_em: new Date().toISOString(), erro: null })
      .eq("canal", CANAL)
      .eq("sku_id", skuId)
      .lte("pedido_em", pedidoEmDe.get(skuId)!);
}

async function marcarFilaEstoque(skuIds: string[], erro: string) {
  if (!skuIds.length) return;
  const { data } = await supabaseAdmin
    .from("canal_fila_estoque")
    .select("sku_id, tentativas")
    .eq("canal", CANAL)
    .in("sku_id", skuIds);
  for (const f of (data as { sku_id: string; tentativas: number }[]) ?? []) {
    const tentativas = f.tentativas + 1;
    await supabaseAdmin
      .from("canal_fila_estoque")
      .update({ tentativas, erro: erro.slice(0, 500), pendente: tentativas < MAX_TENTATIVAS })
      .eq("canal", CANAL)
      .eq("sku_id", f.sku_id);
  }
}

/**
 * Unidades, por variação da Pólia, em pedidos não pagos do TikTok ainda sem venda
 * aqui. O TikTok já tirou essas peças do disponível (committed_quantity), e a
 * quantidade enviada substitui o disponível.
 */
async function reservadasNoTiktok(
  c: Conexao,
  acesso: Acesso,
  vinculos: Map<string, string>,
): Promise<{ porSku: Map<string, number>; error: string | null }> {
  const porSku = new Map<string, number>();
  const falha = (error: string) => ({ porSku, error });
  const abertos = await pedidosPorStatusTiktok(cred, { ...acesso, status: "UNPAID" });
  if (abertos.error) return falha(abertos.error);
  for (let i = 0; i < abertos.ids.length; i += 50) {
    const lote = abertos.ids.slice(i, i + 50);
    const [detalhe, vendas] = await Promise.all([
      detalhePedidos(cred, { ...acesso, ids: lote }),
      supabaseAdmin
        .from("vendas")
        .select("id_externo")
        .eq("user_id", c.user_id)
        .eq("canal", CANAL)
        .in("id_externo", lote),
    ]);
    if (detalhe.error) return falha(detalhe.error);
    if (vendas.error) return falha(vendas.error.message);
    const porId = new Map(detalhe.pedidos.map((p) => [String(p.id), p]));
    const registrados = new Set((vendas.data as { id_externo: string }[]).map((v) => v.id_externo));
    for (const id of lote) {
      if (registrados.has(id)) continue; // pagou agora: o saldo da Pólia já baixou
      const pedido = porId.get(id);
      if (!pedido) return falha(`pedido ${id} sem detalhe`);
      if (pedido.status === "CANCELLED") continue;
      for (const item of itensDoPedido(pedido, vinculos))
        if (item.sku_id) porSku.set(item.sku_id, (porSku.get(item.sku_id) ?? 0) + item.quantidade);
    }
  }
  return { porSku, error: null };
}

/** Falha passageira: volta para o fim da fila sem gastar tentativa. */
async function adiarFilaEstoque(skuIds: string[], erro: string, pedidoEmDe: Map<string, string>) {
  for (const id of skuIds)
    await supabaseAdmin
      .from("canal_fila_estoque")
      .update({ erro: erro.slice(0, 500), pedido_em: new Date().toISOString() })
      .eq("canal", CANAL)
      .eq("sku_id", id)
      .eq("pedido_em", pedidoEmDe.get(id)!);
}

/** Manda o saldo da Pólia de cada variação da fila; devolve quantas foram enviadas. */
async function enviarEstoque(
  conexoes: Conexao[],
  acessoDe: (c: Conexao) => Promise<Acesso | null>,
  varridas: Map<string, boolean>,
): Promise<number> {
  const { data: filaData } = await supabaseAdmin
    .from("canal_fila_estoque")
    .select("user_id, sku_id, pedido_em")
    .eq("canal", CANAL)
    .eq("pendente", true)
    .lt("tentativas", MAX_TENTATIVAS)
    .order("pedido_em")
    .limit(200);
  const fila = (filaData as { user_id: string; sku_id: string; pedido_em: string }[] | null) ?? [];
  const pedidoEmDe = new Map(fila.map((f) => [f.sku_id, f.pedido_em]));
  const porDona = new Map<string, string[]>();
  for (const f of fila) porDona.set(f.user_id, [...(porDona.get(f.user_id) ?? []), f.sku_id]);

  let enviados = 0;
  for (const [userId, skuIds] of porDona) {
    const c = conexoes.find((x) => x.user_id === userId);
    const acesso = c?.cuida_estoque ? await acessoDe(c) : null;
    if (!c || !acesso) {
      await marcarFilaEstoque(
        skuIds,
        "sem acesso à loja (plano, autorização ou estoque desligado)",
      );
      continue;
    }
    // Entrou na fila durante esta rodada: a próxima lê os pedidos e manda.
    const emDia = varridas.get(c.id);
    if (emDia === undefined) continue;
    if (!emDia) {
      await adiarFilaEstoque(skuIds, "estoque: pedidos novos não lidos", pedidoEmDe);
      continue;
    }
    // Pedido ainda na fila não baixou o estoque aqui, mas já baixou no TikTok:
    // mandar o saldo agora devolveria a peça vendida. O cron volta em um minuto.
    const { data: abertos, error: erroAbertos } = await supabaseAdmin
      .from("canal_eventos")
      .select("id")
      .eq("canal", CANAL)
      .eq("shop_id", c.shop_id)
      .is("processado_em", null)
      .lt("tentativas", MAX_TENTATIVAS)
      .limit(1);
    if (erroAbertos || abertos?.length) continue;

    const [{ data: vinc, error: erroVinc }, { data: saldos, error: erroSaldos }] =
      await Promise.all([
        supabaseAdmin
          .from("anuncio_vinculos")
          .select("sku_id, produto_externo_id, sku_externo_id, sincroniza_estoque")
          .eq("user_id", userId)
          .eq("canal", CANAL)
          .in("sku_id", skuIds),
        supabaseAdmin.from("estoque_saldos").select("sku_id, saldo").in("sku_id", skuIds),
      ]);
    // Leitura que falha não pode virar quantidade zero (revisão 3c.5).
    const erroLeitura = erroVinc ?? erroSaldos;
    if (erroLeitura) {
      await marcarFilaEstoque(skuIds, `estoque: leitura da Pólia falhou (${erroLeitura.message})`);
      continue;
    }
    const ligacoes =
      (vinc as {
        sku_id: string;
        produto_externo_id: string;
        sku_externo_id: string;
        sincroniza_estoque: boolean;
      }[]) ?? [];
    // Anúncio que não sincroniza também segura peça: a reserva conta todas as ligações.
    const reserva = ligacoes.some((v) => v.sincroniza_estoque)
      ? await reservadasNoTiktok(
          c,
          acesso,
          new Map(ligacoes.map((v) => [v.sku_externo_id, v.sku_id])),
        )
      : null;
    if (reserva?.error) {
      await adiarFilaEstoque(skuIds, `estoque: pedidos abertos: ${reserva.error}`, pedidoEmDe);
      continue;
    }
    const saldoDe = new Map(
      ((saldos as { sku_id: string; saldo: number }[]) ?? []).map((s) => [
        s.sku_id,
        Number(s.saldo) - (reserva?.porSku.get(s.sku_id) ?? 0),
      ]),
    );
    // Variação sem saldo na Pólia (arquivada) não manda nada, nunca zero.
    const vinculos = ligacoes.filter((v) => v.sincroniza_estoque && saldoDe.has(v.sku_id));
    const porProduto = new Map<string, typeof vinculos>();
    for (const v of vinculos)
      porProduto.set(v.produto_externo_id, [...(porProduto.get(v.produto_externo_id) ?? []), v]);

    const semVinculo = skuIds.filter((id) => !vinculos.some((v) => v.sku_id === id));
    await concluirFilaEstoque(semVinculo, pedidoEmDe); // sem vínculo ou sem saldo: nada a mandar

    for (const [produtoId, lista] of porProduto) {
      const { produto } = await detalheProdutoTiktok(cred, { ...acesso, produtoId });
      const corpo = corpoAtualizarEstoque(
        lista.map((v) => ({ skuExternoId: v.sku_externo_id, saldo: saldoDe.get(v.sku_id)! })),
        produto ? depositosDoProduto(produto) : new Map(),
      );
      const { error } = await atualizarEstoqueTiktok(cred, { ...acesso, produtoId, corpo });
      const ids = [...new Set(lista.map((v) => v.sku_id))];
      if (error) {
        await marcarFilaEstoque(ids, `estoque: ${error}`);
        continue;
      }
      await concluirFilaEstoque(ids, pedidoEmDe);
      enviados += ids.length;
    }
  }
  return enviados;
}

/** Troca a taxa estimada pela que o TikTok informa. Devolve quantas vendas mudaram. */
async function conferirTaxas(c: Conexao, acesso: Acesso): Promise<number> {
  const { data, error: erroVendas } = await supabaseAdmin
    .from("vendas")
    .select("id, id_externo, created_at")
    .eq("user_id", c.user_id)
    .eq("canal", CANAL)
    .not("id_externo", "is", null)
    .neq("status", "cancelada")
    .or("taxa_origem.is.null,taxa_origem.eq.prevista")
    .or(
      `taxa_conferida_em.is.null,taxa_conferida_em.lt.${new Date(Date.now() - HORA_MS).toISOString()}`,
    )
    .gte("created_at", new Date(Date.now() - 180 * DIA_MS).toISOString())
    .order("taxa_conferida_em", { ascending: true, nullsFirst: true })
    .limit(MAX_TAXAS);
  if (erroVendas) {
    console.error("[tiktok-sync] taxas: leitura das vendas falhou:", erroVendas.message);
    return 0;
  }
  const vendas = (data as { id: string; id_externo: string; created_at: string }[] | null) ?? [];
  if (!vendas.length) return 0;

  // A venda entra quando é paga; a folga cobre pedido criado dias antes.
  const maisAntiga = Math.min(...vendas.map((v) => Date.parse(v.created_at))) - 7 * DIA_MS;
  const transacoes: TransacaoPrevistaTiktok[] = [];
  let pagina: string | undefined;
  let falhou = false;
  for (let i = 0; i < 5; i++) {
    const r = await transacoesPrevistas(cred, {
      ...acesso,
      desdeSegundos: Math.floor(maisAntiga / 1000),
      pageToken: pagina,
    });
    if (r.error) {
      falhou = true;
      break;
    }
    transacoes.push(...r.transacoes);
    if (!r.proximaPagina) break;
    pagina = r.proximaPagina;
  }
  const previstas = taxasPrevistas(transacoes);
  const naPrevisao = new Set(transacoes.map((t) => t.order_id));

  const conferidas: string[] = [];
  let extratos = 0;
  let mudaram = 0;
  for (const v of vendas) {
    let informada: TaxaInformada | null = previstas.get(v.id_externo) ?? null;
    let origem = "prevista";
    if (!informada && !falhou && !naPrevisao.has(v.id_externo)) {
      // Fora da previsão: ou o repasse já fechou, ou o TikTok ainda não calculou.
      if (extratos >= MAX_EXTRATOS) continue;
      extratos++;
      const { extrato } = await extratoDoPedido(cred, { ...acesso, pedidoId: v.id_externo });
      informada = taxaDoExtrato(extrato);
      origem = "real";
    }
    conferidas.push(v.id);
    if (!informada) continue;
    const { data: ajustou, error } = await supabaseAdmin.rpc("ajustar_taxa_venda_canal", {
      p_user_id: c.user_id,
      p_canal: CANAL,
      p_id_externo: v.id_externo,
      p_receita: informada.receita,
      p_taxa: informada.taxa,
      p_custo_envio: informada.custoEnvio,
      p_origem: origem,
    });
    if (error) console.error("[tiktok-sync] taxas: ajuste falhou:", error.message);
    else if (ajustou === true) mudaram++;
  }
  // Marca também quem não teve resposta: a próxima tentativa espera uma hora.
  if (conferidas.length)
    await supabaseAdmin
      .from("vendas")
      .update({ taxa_conferida_em: new Date().toISOString() })
      .in("id", conferidas);
  return mudaram;
}

Deno.serve(async (req: Request) => {
  if (!(await autenticado(req))) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401 });
  }
  if (!APP_KEY || !APP_SECRET) {
    return new Response(JSON.stringify({ ok: false, motivo: "sem_credenciais" }), { status: 500 });
  }
  // O cron dispara todo minuto e uma rodada pode passar disso: duas ao mesmo
  // tempo renovariam o mesmo refresh_token. A trava vence sozinha em 2 minutos.
  const { data: pegou } = await supabaseAdmin.rpc("pegar_trava_sync", {
    p_canal: CANAL,
    p_segundos: 120,
  });
  if (pegou !== true) {
    return new Response(JSON.stringify({ ok: true, motivo: "em_andamento" }), {
      headers: { "Content-Type": "application/json" },
    });
  }
  try {
    return new Response(JSON.stringify({ ok: true, ...(await sincronizar()) }), {
      headers: { "Content-Type": "application/json" },
    });
  } finally {
    await supabaseAdmin.rpc("soltar_trava_sync", { p_canal: CANAL });
  }
});

async function sincronizar() {
  const { data: conexoesData } = await supabaseAdmin
    .from("canal_conexoes")
    .select("id, user_id, shop_id, shop_cipher, ultimo_sync, varredura_tentada_em, cuida_estoque")
    .eq("canal", CANAL)
    .eq("status", "conectada");
  const conexoes = (conexoesData as Conexao[] | null) ?? [];
  const porLoja = new Map(conexoes.map((c) => [c.shop_id, c]));
  const acessos = new Map<string, Acesso | null>();
  const acessoDe = async (c: Conexao) => {
    if (!acessos.has(c.id))
      acessos.set(c.id, (await temPro(c.user_id)) ? await obterAcesso(c) : null);
    return acessos.get(c.id) ?? null;
  };

  const { data: donasData } = await supabaseAdmin
    .from("canal_fila_estoque")
    .select("user_id")
    .eq("canal", CANAL)
    .eq("pendente", true)
    .lt("tentativas", MAX_TENTATIVAS);
  const comEstoque = new Set(
    ((donasData as { user_id: string }[] | null) ?? []).map((f) => f.user_id),
  );
  /** Contas varridas nesta rodada: true = todos os pedidos de até agora estão na fila. */
  const varridas = new Map<string, boolean>();

  // 1. Varredura de quem está há 15 minutos sem sincronizar ou tem estoque para mandar.
  let varridos = 0;
  const limite = Date.now() - 15 * 60 * 1000;
  for (const c of conexoes) {
    const ultimaTentativa = Math.max(
      c.ultimo_sync ? Date.parse(c.ultimo_sync) : 0,
      c.varredura_tentada_em ? Date.parse(c.varredura_tentada_em) : 0,
    );
    // Com estoque para mandar, os pedidos são lidos antes, sem esperar os 15 minutos.
    if (ultimaTentativa > limite && !(c.cuida_estoque && comEstoque.has(c.user_id))) continue;
    // Marca a tentativa antes: sem Pro ou com erro do TikTok, a próxima espera
    // 15 minutos (o ultimo_sync, que é o "desde" da varredura, só anda se der certo).
    await supabaseAdmin
      .from("canal_conexoes")
      .update({ varredura_tentada_em: new Date().toISOString() })
      .eq("id", c.id);
    const acesso = await acessoDe(c);
    if (!acesso) continue;
    const leitura = await varrer(c, acesso);
    varridos += leitura.total;
    varridas.set(c.id, leitura.emDia);
  }

  // 2. Fila de pedidos.
  const { data: eventosData } = await supabaseAdmin
    .from("canal_eventos")
    .select("id, shop_id, id_externo")
    .eq("canal", CANAL)
    .is("processado_em", null)
    .lt("tentativas", MAX_TENTATIVAS)
    .order("recebido_em")
    .limit(MAX_EVENTOS);
  const eventos =
    (eventosData as { id: number; shop_id: string; id_externo: string }[] | null) ?? [];
  const grupos = new Map<string, typeof eventos>();
  for (const e of eventos) grupos.set(e.shop_id, [...(grupos.get(e.shop_id) ?? []), e]);

  let vendas = 0;
  for (const [shopId, lista] of grupos) {
    const c = porLoja.get(shopId);
    if (!c) {
      await marcarEventos(
        lista.map((e) => e.id),
        "loja não conectada na Pólia",
      );
      continue;
    }
    const acesso = await acessoDe(c);
    if (!acesso) {
      await marcarEventos(
        lista.map((e) => e.id),
        "sem acesso à loja (plano ou autorização)",
      );
      continue;
    }
    const [{ data: vinc, error: erroVinc }, { data: taxa, error: erroTaxa }] = await Promise.all([
      supabaseAdmin
        .from("anuncio_vinculos")
        .select("sku_externo_id, sku_id")
        .eq("user_id", c.user_id)
        .eq("canal", CANAL),
      supabaseAdmin
        .from("taxas_recebimento")
        .select("frete_gratis, percentual, fixo")
        .eq("user_id", c.user_id)
        .eq("chave", CANAL)
        .maybeSingle(),
    ]);
    // Sem as ligações a venda entraria sem baixar o estoque: melhor tentar de novo.
    const erroLeitura = erroVinc ?? erroTaxa;
    if (erroLeitura) {
      await marcarEventos(
        lista.map((e) => e.id),
        `leitura da Pólia: ${erroLeitura.message}`,
      );
      continue;
    }
    const vinculos = new Map(
      ((vinc as { sku_externo_id: string; sku_id: string }[]) ?? []).map((v) => [
        v.sku_externo_id,
        v.sku_id,
      ]),
    );
    const linhaTaxa = taxa as { frete_gratis: boolean; percentual: number; fixo: number } | null;
    const taxaConexao: TaxaDaConexao = {
      freteGratis: linhaTaxa?.frete_gratis === true,
      regra: linhaTaxa
        ? { percentual: Number(linhaTaxa.percentual), fixo: Number(linhaTaxa.fixo) }
        : null,
    };

    for (let i = 0; i < lista.length; i += 50) {
      const lote = lista.slice(i, i + 50);
      const { pedidos, error } = await detalhePedidos(cred, {
        ...acesso,
        ids: lote.map((e) => e.id_externo),
      });
      if (error) {
        await marcarEventos(
          lote.map((e) => e.id),
          `detalhe do pedido: ${error}`,
        );
        continue;
      }
      const porId = new Map(pedidos.map((p) => [String(p.id), p]));
      for (const e of lote) {
        const pedido = porId.get(e.id_externo);
        if (!pedido) {
          await marcarEventos([e.id], "pedido não veio no detalhe");
          continue;
        }
        let erro = await processarPedido(c, pedido, vinculos, taxaConexao);
        if (!erro && entregueNoTiktok(pedido.status)) erro = await marcarEntregue(c, e.id_externo);
        if (!erro && statusVendaDoPedido(pedido.status) === "a_receber") vendas++;
        await marcarEventos([e.id], erro);
      }
    }
  }

  // 3. Estoque Pólia → TikTok.
  const estoque = await enviarEstoque(conexoes, acessoDe, varridas);

  // 4. Taxa que o TikTok informa. Por último: se falhar, pedido e estoque já foram.
  let taxas = 0;
  for (const c of conexoes) {
    const acesso = await acessoDe(c);
    if (acesso) taxas += await conferirTaxas(c, acesso);
  }

  return { varridos, eventos: eventos.length, vendas, estoque, taxas };
}
