import { createClient } from "npm:@supabase/supabase-js@2";
import {
  custoEnvioDaVendedora,
  entregueNoMercadoLivre,
  dataDoPedido,
  itensDoPedido,
  observacaoDoPedido,
  statusVendaDoPedido,
  tarifaDoPedido,
  marcaDoEnvio,
  pedidoDaVendedora,
  alvoDoEstoque,
  anuncioNoFull,
  quantidadeParaCanal,
  type PedidoApiMl,
} from "../_shared/mercadoLivre.ts";
import { MSG_RECONECTAR_ML, tokenComTrava, type RpcBanco } from "../_shared/mercadoLivreAcesso.ts";
import {
  custosEnvioMl,
  pedidoMl,
  pedidosAlteradosMl,
  pedirTokenMl,
  atualizarEstoqueMl,
  estadoAnuncioMl,
  type CredenciaisMl,
} from "../_shared/mercadoLivreCliente.ts";

// Sincronização do Mercado Livre (Fase 3c, etapa 3c.3, VND-30). Chamada só pelo
// pg_cron (disparar_ml_sync(), migração 20261025100000) a cada minuto, e só
// quando há trabalho. verify_jwt desligado: o segredo do cron mora no Vault e é
// conferido por RPC, igual ao tiktok-sync.
//
// 1. Varredura: conta sem sincronizar há 15 minutos busca os pedidos alterados
//    desde a última vez e põe na fila (cobre aviso perdido).
// 2. Fila: busca cada pedido e registra a venda (pago) com a tarifa real e o
//    frete que a vendedora pagou, ou cancela (cancelado ou fraude).
//    Entregue lá, o cartão vai para "Entregue" no quadro de Pedidos (VND-54).
// Token: _shared/mercadoLivreAcesso.ts, com a trava por conexão (o de renovação
// é de uso único; o Worker renova pela mesma trava).
// 3. Estoque (etapa 3c.4): variação ligada que mexeu na Pólia, com "A Pólia cuida
//    do estoque" ligado, manda o saldo para o anúncio (canal_fila_estoque). Roda
//    depois dos pedidos: a baixa da venda que acabou de entrar já vai junto.
//    Anúncio no Full fica de fora: o estoque é do galpão do Mercado Livre.
//    A quantidade enviada SUBSTITUI a de lá, que já caiu com a venda. Por isso os
//    pedidos são lidos antes de cada envio, sem esperar aviso nem os 15 minutos
//    (VND-52). Pedido sem pagamento não entra na conta: o Mercado Livre só
//    desconta a peça quando o pedido é confirmado ou pago.

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const CLIENT_ID = Deno.env.get("MERCADO_LIVRE_CLIENT_ID") ?? "";
const CLIENT_SECRET = Deno.env.get("MERCADO_LIVRE_CLIENT_SECRET") ?? "";
const CANAL = "mercado_livre";
const MAX_EVENTOS = 100;
const MAX_TENTATIVAS = 5;
const HORA_MS = 60 * 60 * 1000;

const supabaseAdmin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
const cred: CredenciaisMl = { clientId: CLIENT_ID, clientSecret: CLIENT_SECRET };
const rpc: RpcBanco = (nome, args) => supabaseAdmin.rpc(nome, args);

type Conexao = {
  id: string;
  user_id: string;
  shop_id: string;
  ultimo_sync: string | null;
  varredura_tentada_em: string | null;
  cuida_estoque: boolean;
};
type Acesso = { accessToken: string; vendedoraId: string };

async function autenticado(req: Request): Promise<boolean> {
  const recebido = req.headers.get("x-ml-sync-secret") ?? "";
  if (!recebido) return false;
  const { data, error } = await supabaseAdmin.rpc("conferir_segredo_ml_sync", {
    p_segredo: recebido,
  });
  if (error) console.error("[ml-sync] Falha ao conferir o segredo:", error.message);
  return data === true;
}

async function marcarErroConexao(conexaoId: string, motivo: string) {
  console.warn("[ml-sync] Conexão em erro:", conexaoId, motivo);
  await supabaseAdmin
    .from("canal_conexoes")
    .update({
      status: "erro",
      ultimo_erro: MSG_RECONECTAR_ML,
      updated_at: new Date().toISOString(),
    })
    .eq("id", conexaoId);
}

async function obterAcesso(c: Conexao): Promise<Acesso | null> {
  const { accessToken } = await tokenComTrava(c.id, {
    rpc,
    renovar: (refreshToken) => pedirTokenMl(cred, { grant: "refresh_token", refreshToken }),
    marcarErro: marcarErroConexao,
  });
  return accessToken ? { accessToken, vendedoraId: c.shop_id } : null;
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

/** Evento que não deve ser tentado de novo: fecha com o motivo guardado. */
async function descartarEvento(id: number, motivo: string) {
  await supabaseAdmin
    .from("canal_eventos")
    .update({
      processado_em: new Date().toISOString(),
      tentativas: MAX_TENTATIVAS,
      erro: motivo.slice(0, 500),
    })
    .eq("id", id);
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
 * Põe na fila os pedidos alterados no intervalo (sem fim = até agora).
 * "demais" = não coube nas 20 páginas.
 */
async function enfileirarAlterados(
  c: Conexao,
  acesso: Acesso,
  desdeIso: string,
  ateIso?: string,
): Promise<{ fim: "ok" | "erro" | "demais"; total: number }> {
  let total = 0;
  for (let pagina = 0; pagina < 20; pagina++) {
    const r = await pedidosAlteradosMl({ ...acesso, desdeIso, ateIso, offset: pagina * 50 });
    if (r.error) return { fim: "erro", total };
    if (r.ids.length) {
      const { error } = await supabaseAdmin.from("canal_eventos").upsert(
        r.ids.map((id) => ({
          canal: CANAL,
          shop_id: c.shop_id,
          id_externo: id,
          recebido_em: new Date().toISOString(),
          processado_em: null,
          tentativas: 0,
          erro: null,
        })),
        { onConflict: "canal,shop_id,id_externo" },
      );
      if (error) return { fim: "erro", total };
    }
    total += r.ids.length;
    if (r.ids.length < 50) return { fim: "ok", total };
  }
  return { fim: "demais", total };
}

/** Varre desde a última vez. A data só avança até onde leu tudo; emDia = leu até agora. */
async function varrer(c: Conexao, acesso: Acesso): Promise<{ total: number; emDia: boolean }> {
  const agora = Date.now();
  const de = (c.ultimo_sync ? Date.parse(c.ultimo_sync) : agora - 24 * HORA_MS) - 5 * 60 * 1000;
  const desdeIso = new Date(de).toISOString();
  let ate = agora;
  let r = await enfileirarAlterados(c, acesso, desdeIso);
  for (let i = 0; r.fim === "demais" && i < 3; i++) {
    // Pedaço menor. O filtro do Mercado Livre ignora os minutos: o fim é hora cheia.
    const hora = Math.floor((de + (ate - de) / 4) / HORA_MS) * HORA_MS;
    if (hora <= de) break;
    ate = hora;
    r = await enfileirarAlterados(c, acesso, desdeIso, new Date(ate).toISOString());
  }
  if (r.fim !== "ok") {
    console.error("[ml-sync] Varredura incompleta:", c.id, r.fim);
    return { total: r.total, emDia: false };
  }
  await supabaseAdmin
    .from("canal_conexoes")
    .update({ ultimo_sync: new Date(ate).toISOString() })
    .eq("id", c.id);
  return { total: r.total, emDia: ate === agora };
}

/**
 * Frete que a vendedora pagou (valor null quando o Mercado Livre não respondeu).
 * Pedidos do mesmo carrinho podem dividir um envio: se outra venda já levou esse
 * envio, este pedido entra sem frete, para não contar duas vezes.
 */
async function freteDaVendedora(
  c: Conexao,
  acesso: Acesso,
  pedido: PedidoApiMl,
): Promise<{ valor: number | null; envioId: string | null }> {
  const bruto = pedido.shipping?.id;
  if (bruto == null || bruto === "") return { valor: 0, envioId: null }; // retirada, a combinar
  const envioId = String(bruto);
  // Só número entra no filtro; a marca vem seguida de " ·" ou no fim do texto, para
  // "envio 12" não casar com "envio 123".
  if (!/^\d{1,20}$/.test(envioId)) return { valor: null, envioId: null };
  const marca = marcaDoEnvio(envioId);
  for (const padrao of [`%${marca} ·%`, `%${marca}`]) {
    const { data: jaContado } = await supabaseAdmin
      .from("vendas")
      .select("id")
      .eq("user_id", c.user_id)
      .eq("canal", CANAL)
      .neq("id_externo", String(pedido.id))
      .like("observacao", padrao)
      .limit(1);
    if ((jaContado as unknown[] | null)?.length) return { valor: 0, envioId };
  }
  const { custos, error } = await custosEnvioMl({ ...acesso, envioId });
  if (error) return { valor: null, envioId };
  return { valor: custoEnvioDaVendedora(custos, acesso.vendedoraId), envioId };
}

/** Pedido que não é da vendedora conectada: descarta sem tentar de novo. */
const OUTRA_VENDEDORA = "pedido de outra vendedora, ignorado";

async function processarPedido(
  c: Conexao,
  acesso: Acesso,
  pedido: PedidoApiMl,
  vinculos: Map<string, string>,
): Promise<string | null> {
  const pedidoId = String(pedido.id);
  // O aviso não é assinado: alguém pode pôr na fila um pedido em que ela é a
  // compradora. Só pedido em que ela é a vendedora vira venda (revisão 3c.5).
  if (!pedidoDaVendedora(pedido, acesso.vendedoraId)) return OUTRA_VENDEDORA;
  const status = statusVendaDoPedido(pedido);
  if (status === null) return null; // pagamento pendente: quando pagar, o Mercado Livre avisa de novo
  if (status === "cancelada") {
    const { error } = await supabaseAdmin.rpc("cancelar_venda_canal", {
      p_user_id: c.user_id,
      p_canal: CANAL,
      p_id_externo: pedidoId,
    });
    return error ? error.message : null;
  }
  const itens = itensDoPedido(pedido, vinculos);
  if (!itens.length) return "pedido sem itens";
  // Frete não lido não segura a venda: entra com zero e a observação avisa.
  const frete = await freteDaVendedora(c, acesso, pedido);
  const { error } = await supabaseAdmin.rpc("registrar_venda_canal", {
    p_user_id: c.user_id,
    p_canal: CANAL,
    p_id_externo: pedidoId,
    p_data: dataDoPedido(pedido),
    p_itens: itens,
    p_taxa_canal: tarifaDoPedido(pedido),
    p_observacao: observacaoDoPedido(pedidoId, itens, {
      naoLido: frete.valor === null,
      envioId: frete.envioId,
    }),
    p_custo_envio: frete.valor ?? 0,
  });
  return error ? error.message : null;
}

Deno.serve(async (req: Request) => {
  if (!(await autenticado(req))) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401 });
  }
  if (!CLIENT_ID || !CLIENT_SECRET) {
    return new Response(JSON.stringify({ ok: false, motivo: "sem_credenciais" }), { status: 500 });
  }
  // O cron dispara todo minuto e uma rodada pode passar disso. A trava vence
  // sozinha em 5 minutos e tem dono: só esta rodada solta a própria. (A renovação
  // de token tem trava própria por conexão.)
  const { data: dono } = await supabaseAdmin.rpc("pegar_trava_com_dono", {
    p_chave: CANAL,
    p_segundos: 300,
  });
  if (typeof dono !== "string" || !dono) {
    return new Response(JSON.stringify({ ok: true, motivo: "em_andamento" }), {
      headers: { "Content-Type": "application/json" },
    });
  }
  try {
    return new Response(JSON.stringify({ ok: true, ...(await sincronizar()) }), {
      headers: { "Content-Type": "application/json" },
    });
  } finally {
    await supabaseAdmin.rpc("soltar_trava_com_dono", { p_chave: CANAL, p_dono: dono });
  }
});

async function sincronizar() {
  const { data: conexoesData } = await supabaseAdmin
    .from("canal_conexoes")
    .select("id, user_id, shop_id, ultimo_sync, varredura_tentada_em, cuida_estoque")
    .eq("canal", CANAL)
    .eq("status", "conectada");
  const conexoes = ((conexoesData as Conexao[] | null) ?? []).filter((c) => !!c.shop_id);
  const porVendedora = new Map(conexoes.map((c) => [c.shop_id, c]));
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
    // Marca a tentativa antes: sem Pro ou com erro do Mercado Livre, a próxima
    // espera 15 minutos (o ultimo_sync, "desde" da varredura, só anda se der certo).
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
  for (const [vendedoraId, lista] of grupos) {
    const c = porVendedora.get(vendedoraId);
    if (!c) {
      await marcarEventos(
        lista.map((e) => e.id),
        "conta do Mercado Livre não conectada na Pólia",
      );
      continue;
    }
    const acesso = await acessoDe(c);
    if (!acesso) {
      await marcarEventos(
        lista.map((e) => e.id),
        "sem acesso à conta (plano ou autorização)",
      );
      continue;
    }
    const { data: vinc, error: erroVinc } = await supabaseAdmin
      .from("anuncio_vinculos")
      .select("sku_externo_id, sku_id")
      .eq("user_id", c.user_id)
      .eq("canal", CANAL);
    // Sem as ligações a venda entraria sem baixar o estoque: melhor tentar de novo.
    if (erroVinc) {
      await marcarEventos(
        lista.map((e) => e.id),
        `leitura da Pólia: ${erroVinc.message}`,
      );
      continue;
    }
    const vinculos = new Map(
      ((vinc as { sku_externo_id: string; sku_id: string }[]) ?? []).map((v) => [
        v.sku_externo_id,
        v.sku_id,
      ]),
    );

    for (const e of lista) {
      const { pedido, status, error } = await pedidoMl({ ...acesso, pedidoId: e.id_externo });
      if (!pedido) {
        await marcarEventos([e.id], `pedido: ${error ?? `HTTP ${status}`}`);
        continue;
      }
      let erro = await processarPedido(c, acesso, pedido, vinculos);
      if (erro === OUTRA_VENDEDORA) {
        await descartarEvento(e.id, erro);
        continue;
      }
      if (!erro && entregueNoMercadoLivre(pedido)) erro = await marcarEntregue(c, e.id_externo);
      if (!erro && statusVendaDoPedido(pedido) === "a_receber") vendas++;
      await marcarEventos([e.id], erro);
    }
  }

  // 3. Estoque Pólia → Mercado Livre.
  const estoque = await enviarEstoque(conexoes, acessoDe, varridas);

  return { varridos, eventos: eventos.length, vendas, estoque };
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
 * sobe na próxima rodada em vez de se perder (revisão 3c.5).
 */
async function concluirFilaEstoque(skuId: string, pedidoEm: string) {
  await supabaseAdmin
    .from("canal_fila_estoque")
    .update({ pendente: false, enviado_em: new Date().toISOString(), erro: null })
    .eq("canal", CANAL)
    .eq("sku_id", skuId)
    .lte("pedido_em", pedidoEm);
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
        "sem acesso à conta (plano, autorização ou estoque desligado)",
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
    // Pedido ainda na fila não baixou o estoque aqui, mas já baixou no Mercado Livre:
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
          .select("sku_id, sku_externo_id")
          .eq("user_id", userId)
          .eq("canal", CANAL)
          .eq("sincroniza_estoque", true)
          .in("sku_id", skuIds),
        supabaseAdmin.from("estoque_saldos").select("sku_id, saldo").in("sku_id", skuIds),
      ]);
    // Leitura que falha não pode virar quantidade zero: zero pausa o anúncio.
    const erroLeitura = erroVinc ?? erroSaldos;
    if (erroLeitura) {
      await marcarFilaEstoque(skuIds, `estoque: leitura da Pólia falhou (${erroLeitura.message})`);
      continue;
    }
    const saldoDe = new Map(
      ((saldos as { sku_id: string; saldo: number }[]) ?? []).map((s) => [
        s.sku_id,
        Number(s.saldo),
      ]),
    );
    const vinculos = (vinc as { sku_id: string; sku_externo_id: string }[]) ?? [];
    const semVinculo = skuIds.filter((id) => !vinculos.some((v) => v.sku_id === id));
    // Desligou ou apagou o vínculo: nada a mandar.
    for (const id of semVinculo) await concluirFilaEstoque(id, pedidoEmDe.get(id)!);

    // Uma consulta por anúncio para saber se está no Full (cache na rodada).
    const noFull = new Map<string, boolean | null>();
    const estaNoFull = async (itemId: string) => {
      if (!noFull.has(itemId)) {
        const { anuncio } = await estadoAnuncioMl({ ...acesso, itemId });
        noFull.set(itemId, anuncio ? anuncioNoFull(anuncio) : null);
      }
      return noFull.get(itemId) ?? null;
    };

    // A mesma variação da Pólia pode estar ligada a mais de um anúncio: todos recebem.
    const porSku = new Map<string, string[]>();
    for (const v of vinculos)
      porSku.set(v.sku_id, [...(porSku.get(v.sku_id) ?? []), v.sku_externo_id]);
    for (const [skuId, externos] of porSku) {
      // Sem saldo na Pólia (variação arquivada): não manda nada, nunca zero.
      if (!saldoDe.has(skuId)) {
        await concluirFilaEstoque(skuId, pedidoEmDe.get(skuId)!);
        continue;
      }
      const quantidade = quantidadeParaCanal(saldoDe.get(skuId)!);
      let erro: string | null = null;
      for (const externo of externos) {
        const alvo = alvoDoEstoque(externo);
        if (!alvo) continue; // vínculo fora do formato: nada a mandar
        const full = await estaNoFull(alvo.itemId);
        if (full === null) {
          erro = "estoque: anúncio não encontrado no Mercado Livre";
          continue;
        }
        if (full) continue;
        const { error } = await atualizarEstoqueMl({ ...acesso, ...alvo, quantidade });
        if (error) erro = `estoque: ${error}`;
      }
      if (erro) {
        await marcarFilaEstoque([skuId], erro);
        continue;
      }
      await concluirFilaEstoque(skuId, pedidoEmDe.get(skuId)!);
      enviados++;
    }
  }
  return enviados;
}
