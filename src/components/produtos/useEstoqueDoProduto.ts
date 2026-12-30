// Estado e gravação da seção Estoque do modal de produto (VND-03). Separado do
// componente pra o Fast Refresh do Vite funcionar (arquivo de componente só
// exporta componente).

import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { salvarEstoqueDoProduto } from "@/components/vendas/dados";
import { numeroDigitado } from "@/lib/numeroDigitado";

export interface VariacaoEditavel {
  chave: string;
  /** Presente quando a variação já existe no banco. */
  id?: string;
  variacao: string;
  sku: string;
  ean: string;
  minimo: string;
  /** Preço próprio da variação. Vazio segue o preço do produto. */
  preco: string;
  /** Só pra variação nova: vira um movimento de entrada. */
  inicial: string;
  saldo?: number;
}

export interface EstadoEstoque {
  controla: boolean;
  temVariacoes: boolean;
  padrao: VariacaoEditavel;
  variacoes: VariacaoEditavel[];
}

type SkuBanco = {
  id: string;
  variacao: string | null;
  sku: string | null;
  ean: string | null;
  estoque_minimo: number;
  saldo: number;
  preco_venda: number | null;
};

let contador = 0;
const novaChave = () => `nova-${++contador}`;
export const vazia = (): VariacaoEditavel => ({
  chave: novaChave(),
  variacao: "",
  sku: "",
  ean: "",
  minimo: "",
  preco: "",
  inicial: "",
});

const inteiro = (s: string) => {
  const v = Number(s);
  return Number.isInteger(v) && v >= 0 ? v : 0;
};

function estadoDoBanco(controla: boolean, skus: SkuBanco[]): EstadoEstoque {
  const doBanco = (s: SkuBanco): VariacaoEditavel => ({
    chave: s.id,
    id: s.id,
    variacao: s.variacao ?? "",
    sku: s.sku ?? "",
    ean: s.ean ?? "",
    minimo: String(s.estoque_minimo ?? 0),
    preco: s.preco_venda == null ? "" : String(s.preco_venda).replace(".", ","),
    inicial: "",
    saldo: Number(s.saldo ?? 0),
  });
  const padrao = skus.find((s) => s.variacao == null);
  const nomeadas = skus.filter((s) => s.variacao != null);
  return {
    controla,
    temVariacoes: nomeadas.length > 0,
    padrao: padrao ? doBanco(padrao) : vazia(),
    variacoes: nomeadas.length > 0 ? nomeadas.map(doBanco) : [vazia()],
  };
}

/** Estado da seção + o que gravar depois de o produto ser salvo. */
export function useEstoqueDoProduto(produtoId: string | null, controlaInicial: boolean) {
  const skusQuery = useQuery({
    queryKey: ["produto-skus", produtoId],
    enabled: !!produtoId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("estoque_saldos")
        .select("sku_id, variacao, sku, ean, estoque_minimo, saldo, preco_venda")
        .eq("produto_id", produtoId!);
      if (error) throw error;
      return (data ?? []).map((s) => ({
        id: s.sku_id!,
        variacao: s.variacao,
        sku: s.sku,
        ean: s.ean,
        estoque_minimo: Number(s.estoque_minimo ?? 0),
        saldo: Number(s.saldo ?? 0),
        preco_venda: s.preco_venda == null ? null : Number(s.preco_venda),
      }));
    },
  });

  const [estado, setEstado] = useState<EstadoEstoque>(() => estadoDoBanco(controlaInicial, []));
  const [pronto, setPronto] = useState(!produtoId);

  useEffect(() => {
    if (pronto || !skusQuery.data) return;
    setEstado(estadoDoBanco(controlaInicial, skusQuery.data));
    setPronto(true);
  }, [pronto, skusQuery.data, controlaInicial]);

  /**
   * Grava o estoque numa transação só (RPC salvar_estoque_produto), depois de
   * o produto existir. Variação removida vira arquivada no banco. Sem variação,
   * o SKU é o do produto (bloco Códigos).
   */
  const salvar = async (idDoProduto: string, skuDoProduto: string): Promise<string | null> => {
    const alvo = estado.temVariacoes
      ? estado.variacoes.filter((v) => v.id || v.variacao.trim())
      : [{ ...estado.padrao, variacao: "", sku: skuDoProduto }];

    if (estado.temVariacoes) {
      const nomes = alvo.map((v) => v.variacao.trim().toLocaleLowerCase("pt-BR"));
      if (nomes.length === 0) return "Cadastre pelo menos uma variação.";
      if (nomes.some((nome) => !nome)) return "Dê um nome pra cada variação.";
      if (new Set(nomes).size !== nomes.length) return "Tem duas variações com o mesmo nome.";
      if (alvo.some((v) => v.preco.trim() && !(numeroDigitado(v.preco) > 0)))
        return "Confira o preço das variações: só números, ou deixe vazio.";
    }

    // Sem estoque e sem variação, só desliga. Variação tirada também vai, pra sair.
    const grava = estado.controla || estado.temVariacoes || estado.variacoes.some((v) => v.id);
    const { error } = await salvarEstoqueDoProduto(
      idDoProduto,
      estado.controla,
      grava
        ? alvo.map((v) => ({
            id: v.id ?? null,
            variacao: estado.temVariacoes ? v.variacao.trim() : null,
            sku: v.sku.trim() || null,
            minimo: inteiro(v.minimo),
            inicial: v.id ? 0 : inteiro(v.inicial),
            ...(estado.temVariacoes
              ? { preco: v.preco.trim() ? numeroDigitado(v.preco) : null }
              : {}),
          }))
        : [],
    );
    if (error) {
      console.error("estoque_salvar", error);
      return mensagemDeErro(error);
    }
    return null;
  };

  return { estado, setEstado, carregando: !!produtoId && !pronto, salvar };
}

function mensagemDeErro(error: { code?: string } | null) {
  if (error?.code === "23505") return "Esse nome de variação ou código já está em uso.";
  return "A Pólia One não conseguiu salvar o estoque. Tenta de novo.";
}
