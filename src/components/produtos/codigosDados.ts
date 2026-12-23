// Leitura e gravação de SKU e EAN. As regras (gerar, conferir) ficam em lib/codigosProduto.

import { supabase } from "@/integrations/supabase/client";
import {
  chaveDoSku,
  codigosParaSalvar,
  completarCodigos,
  type Codigos,
  type CodigosEmUso,
} from "@/lib/codigosProduto";

/** Produtos por gravação: cada lote entra inteiro ou não entra. */
const LOTE = 100;

export interface VariacaoComCodigos extends Codigos {
  chave: string;
  nome: string;
}

/** Códigos que a conta já tem, de produto ativo ou inativo e de variação. */
export async function lerCodigosEmUso(userId: string): Promise<CodigosEmUso | null> {
  const [produtos, variacoes] = await Promise.all([
    supabase
      .from("produtos")
      .select("sku, ean")
      .eq("user_id", userId)
      .or("sku.not.is.null,ean.not.is.null"),
    supabase
      .from("produto_skus")
      .select("sku, ean")
      .eq("user_id", userId)
      .or("sku.not.is.null,ean.not.is.null"),
  ]);
  if (produtos.error || variacoes.error) {
    console.error("codigos_em_uso", produtos.error ?? variacoes.error);
    return null;
  }
  const linhas = [...(produtos.data ?? []), ...(variacoes.data ?? [])];
  return {
    skus: new Set(linhas.flatMap((l) => (l.sku ? [chaveDoSku(l.sku)] : []))),
    eans: new Set(linhas.flatMap((l) => (l.ean ? [l.ean] : []))),
  };
}

/** Grava os códigos das variações de um produto já salvo. Devolve o motivo quando não dá. */
export async function salvarCodigosDasVariacoes(
  produtoId: string,
  variacoes: VariacaoComCodigos[],
): Promise<string | null> {
  if (variacoes.length === 0) return null;
  const { error } = await supabase.rpc(
    "salvar_codigos_variacoes" as never,
    {
      p_produto_id: produtoId,
      p_itens: variacoes.map((v) => ({ variacao: v.nome.trim(), ...codigosParaSalvar(v) })),
    } as never,
  );
  if (!error) return null;
  console.error("codigos_variacoes", error);
  return error.code === "23505"
    ? "O código (SKU) de uma variação já está em uso em outro produto."
    : "A Pólia One não conseguiu salvar os códigos das variações. Tenta de novo.";
}

/** Gera SKU e EAN só para o que está vazio nos produtos e nas variações deles. */
export async function gerarCodigosEmMassa(
  userId: string,
  produtos: Array<{ id: string; nome: string }>,
): Promise<{ error: string | null }> {
  const uso = await lerCodigosEmUso(userId);
  if (!uso) return { error: "leitura" };
  for (let i = 0; i < produtos.length; i += LOTE) {
    const ids = produtos.slice(i, i + LOTE).map((p) => p.id);
    // Relê na hora: a lista da tela pode estar atrás de outra aba.
    const [atuais, variacoes] = await Promise.all([
      supabase.from("produtos").select("id, nome, sku, ean").eq("user_id", userId).in("id", ids),
      supabase
        .from("produto_skus")
        .select("id, produto_id, variacao, sku, ean")
        .eq("user_id", userId)
        .eq("arquivado", false)
        .not("variacao", "is", null)
        .in("produto_id", ids),
    ]);
    if (atuais.error || variacoes.error) {
      console.error("codigos_em_massa_ler", atuais.error ?? variacoes.error);
      return { error: "leitura" };
    }
    const prontos = (atuais.data ?? []).map((p) => ({
      id: p.id,
      ...completarCodigos(
        { nome: p.nome, sku: p.sku ?? "", ean: p.ean ?? "" },
        (variacoes.data ?? [])
          .filter((v) => v.produto_id === p.id)
          .map((v) => ({ id: v.id, nome: v.variacao ?? "", sku: v.sku ?? "", ean: v.ean ?? "" })),
        uso,
      ),
    }));
    const { error } = await supabase.rpc(
      "preencher_codigos" as never,
      {
        p_produtos: prontos.map((p) => ({ id: p.id, ...p.produto })),
        p_variacoes: prontos.flatMap((p) =>
          p.variacoes.map((v) => ({ id: v.id, sku: v.sku, ean: v.ean })),
        ),
      } as never,
    );
    if (error) {
      console.error("codigos_em_massa", error);
      return { error: error.message };
    }
  }
  return { error: null };
}
