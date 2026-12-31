// Estado e gravação da seção "Na loja" da janela de produto (ONE-181). Só liga
// em conta com loja de marca (linha em lojas_marca); nas outras, a janela segue
// com a seção Estoque de sempre.

import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { problemaDaFoto } from "@/components/catalogo/dados";
import { lerMedida } from "@/lib/envioLoja";
import {
  detalhesParaSalvar,
  lerDetalhes,
  problemaDosDetalhes,
  type DetalheDoProduto,
} from "@/lib/lojaDaMarca";
import { supabase } from "@/integrations/supabase/client";
import {
  atualizarCombinacoes,
  corpoParaSalvar,
  estadoDoBanco,
  novoEixo,
  problemaDasCombinacoes,
  slugDaCategoria,
  type CombinacaoEditavel,
  type EixoEditavel,
  type SkuDoBanco,
} from "@/lib/lojaCombinacoes";

const BUCKET = "produtos-fotos";
export const urlDaFotoVariacao = (path: string) =>
  supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;

/** Categoria é o tipo do produto (menu da loja); coleção é o tema (22/11/2026). */
export type TipoDaCategoria = "categoria" | "colecao";

export interface CategoriaDaLoja {
  id: string;
  nome: string;
  tipo: TipoDaCategoria;
}

interface DadosDoProduto {
  categoria_id: string | null;
  prazo_dias_uteis: number | null;
  eixos_variacao: unknown;
  peso_kg: number | null;
  altura_cm: number | null;
  largura_cm: number | null;
  comprimento_cm: number | null;
  detalhes_loja: unknown;
  na_loja_marca: boolean;
}

/** Pacote para o frete (ONE-189): em texto, como a dona digita. */
export interface PacoteDoProduto {
  pesoKg: string;
  alturaCm: string;
  larguraCm: string;
  comprimentoCm: string;
}
const LIMITES_PACOTE: Record<keyof PacoteDoProduto, number> = {
  pesoKg: 100,
  alturaCm: 200,
  larguraCm: 200,
  comprimentoCm: 200,
};
const pacoteEmTexto = (n: number | null) => (n == null ? "" : String(n).replace(".", ","));

/** Um produto pode estar em várias coleções (produto_colecoes). Grava só o que mudou. */
async function gravarColecoes(userId: string, produtoId: string, ids: string[]): Promise<string | null> {
  const falhou = "A Pólia One não conseguiu salvar as coleções. Tenta de novo.";
  const tabela = () => supabase.from("produto_colecoes" as never);
  const { data, error } = await tabela().select("colecao_id").eq("produto_id" as never, produtoId as never);
  if (error) {
    console.error("colecoes_ler", error);
    return falhou;
  }
  const antes = ((data ?? []) as unknown as Array<{ colecao_id: string }>).map((c) => c.colecao_id);
  const sair = antes.filter((id) => !ids.includes(id));
  if (ids.length) {
    const linhas = ids.map((colecao_id, ordem) => ({ produto_id: produtoId, colecao_id, user_id: userId, ordem }));
    const { error: e } = await tabela().upsert(linhas as never, { onConflict: "produto_id,colecao_id" });
    if (e) {
      console.error("colecoes_salvar", e);
      return falhou;
    }
  }
  if (sair.length) {
    const { error: e } = await tabela()
      .delete()
      .eq("produto_id" as never, produtoId as never)
      .in("colecao_id" as never, sair as never);
    if (e) {
      console.error("colecoes_tirar", e);
      return falhou;
    }
  }
  return null;
}

export function useLojaDoProduto(
  userId: string,
  produtoId: string | null,
  controlaInicial: boolean,
) {
  const qc = useQueryClient();

  // Sem a tabela ou sem a linha, é conta sem loja: a seção não aparece.
  const lojaQuery = useQuery({
    queryKey: ["loja-marca-existe", userId],
    queryFn: async (): Promise<boolean> => {
      const { data, error } = await supabase
        .from("lojas_marca" as never)
        .select("user_id")
        .eq("user_id", userId)
        .maybeSingle();
      return !error && (data as unknown) != null;
    },
  });
  const temLoja = lojaQuery.data === true;

  const categoriasQuery = useQuery({
    queryKey: ["produto-categorias", userId],
    enabled: temLoja,
    queryFn: async (): Promise<CategoriaDaLoja[]> => {
      const { data, error } = await supabase
        .from("produto_categorias" as never)
        .select("id, nome, tipo")
        .eq("user_id", userId)
        .order("ordem")
        .order("nome");
      if (error) throw error;
      return (data ?? []) as unknown as CategoriaDaLoja[];
    },
  });

  const dadosQuery = useQuery({
    queryKey: ["produto-na-loja", produtoId],
    enabled: temLoja && !!produtoId,
    queryFn: async () => {
      const [{ data: produto, error: e1 }, { data: skus, error: e2 }, { data: saldos, error: e3 }, { data: cols, error: e4 }] =
        await Promise.all([
          supabase
            .from("produtos")
            .select(
              "categoria_id, prazo_dias_uteis, eixos_variacao, peso_kg, altura_cm, largura_cm, comprimento_cm, detalhes_loja, na_loja_marca",
            )
            .eq("id", produtoId!)
            .single(),
          supabase
            .from("produto_skus")
            .select("id, variacao, opcoes, preco_venda, foto_path, sku, ean")
            .eq("produto_id", produtoId!)
            .eq("arquivado", false)
            .not("variacao", "is", null)
            .order("created_at"),
          supabase
            .from("estoque_saldos")
            .select("sku_id, variacao, saldo")
            .eq("produto_id", produtoId!),
          supabase
            .from("produto_colecoes" as never)
            .select("colecao_id")
            .eq("produto_id" as never, produtoId! as never)
            .order("ordem" as never)
            .order("created_at" as never),
        ]);
      if (e1 || e2 || e3 || e4) throw e1 ?? e2 ?? e3 ?? e4;
      const saldoPor = new Map((saldos ?? []).map((s) => [s.sku_id, Number(s.saldo ?? 0)]));
      return {
        produto: produto as unknown as DadosDoProduto,
        skus: ((skus ?? []) as unknown as Array<Omit<SkuDoBanco, "saldo">>).map((s) => ({
          ...s,
          saldo: saldoPor.get(s.id) ?? 0,
        })),
        colecoesDoProduto: ((cols ?? []) as unknown as Array<{ colecao_id: string }>).map((c) => c.colecao_id),
        saldoPadrao: (saldos ?? []).find((s) => s.variacao == null)?.saldo ?? null,
      };
    },
  });

  const [controla, setControla] = useState(controlaInicial);
  const [naLoja, setNaLoja] = useState(false);
  const [categoriaId, setCategoriaId] = useState("");
  const [colecaoIds, setColecaoIds] = useState<string[]>([]);
  const [detalhes, setDetalhes] = useState<DetalheDoProduto[]>([]);
  const [prazo, setPrazo] = useState("");
  const [eixos, setEixos] = useState<EixoEditavel[]>([]);
  const [combinacoes, setCombinacoes] = useState<CombinacaoEditavel[]>([]);
  const [inicialPadrao, setInicialPadrao] = useState("");
  const [originais, setOriginais] = useState<CombinacaoEditavel[]>([]);
  const [pacote, setPacote] = useState<PacoteDoProduto>({
    pesoKg: "",
    alturaCm: "",
    larguraCm: "",
    comprimentoCm: "",
  });
  const [pronto, setPronto] = useState(!produtoId);

  useEffect(() => {
    if (pronto || !dadosQuery.data) return;
    const { produto, skus, colecoesDoProduto } = dadosQuery.data;
    const inicial = estadoDoBanco(produto.eixos_variacao, skus);
    setNaLoja(!!produto.na_loja_marca);
    setCategoriaId(produto.categoria_id ?? "");
    setColecaoIds(colecoesDoProduto);
    setDetalhes(lerDetalhes(produto.detalhes_loja));
    setPrazo(produto.prazo_dias_uteis == null ? "" : String(produto.prazo_dias_uteis));
    setPacote({
      pesoKg: pacoteEmTexto(produto.peso_kg),
      alturaCm: pacoteEmTexto(produto.altura_cm),
      larguraCm: pacoteEmTexto(produto.largura_cm),
      comprimentoCm: pacoteEmTexto(produto.comprimento_cm),
    });
    setEixos(inicial.eixos);
    setCombinacoes(inicial.combinacoes);
    setOriginais(inicial.combinacoes);
    setPronto(true);
  }, [pronto, dadosQuery.data]);

  // Renomear um valor cria outra combinação: a antiga sai, e com ela o saldo.
  const saemComEstoque = originais
    .filter((o) => (o.saldo ?? 0) > 0 && !combinacoes.some((c) => c.id === o.id))
    .map((o) => o.nome);

  const mudarEixos = (novos: EixoEditavel[]) => {
    setEixos(novos);
    setCombinacoes((atuais) => atualizarCombinacoes(novos, atuais));
  };
  const mudarCombinacao = (chave: string, mudanca: Partial<CombinacaoEditavel>) =>
    setCombinacoes((atuais) => atuais.map((c) => (c.chave === chave ? { ...c, ...mudanca } : c)));

  /** Sobe a foto na hora, na pasta da dona. O caminho só vale pra loja depois de salvar. */
  const subirFoto = async (chave: string, arquivo: File): Promise<string | null> => {
    const problema = problemaDaFoto(arquivo);
    if (problema) return problema;
    const ext =
      arquivo.type === "image/png" ? "png" : arquivo.type === "image/webp" ? "webp" : "jpg";
    const path = `${userId}/variacao-${crypto.randomUUID()}.${ext}`;
    const { error } = await supabase.storage
      .from(BUCKET)
      .upload(path, arquivo, { contentType: arquivo.type, upsert: false });
    if (error) return "A Pólia One não conseguiu subir a foto agora.";
    mudarCombinacao(chave, { fotoPath: path });
    return null;
  };

  /** Cria a categoria (ou a coleção) e já deixa escolhida. Devolve o motivo quando não dá. */
  const criarCategoria = async (
    nome: string,
    tipo: TipoDaCategoria = "categoria",
  ): Promise<string | null> => {
    const limpo = nome.trim().slice(0, 60);
    const slug = slugDaCategoria(limpo);
    if (!limpo || !slug) return "Escreva um nome com letras ou números.";
    const { data, error } = await supabase
      .from("produto_categorias" as never)
      .insert({ user_id: userId, nome: limpo, slug, tipo } as never)
      .select("id")
      .single();
    if (error || !data) {
      if (error?.code === "23505") return "Já existe uma categoria ou coleção com esse nome.";
      console.error("categoria_criar", error);
      return "A Pólia One não conseguiu criar a categoria. Tenta de novo.";
    }
    await qc.invalidateQueries({ queryKey: ["produto-categorias", userId] });
    const id = (data as unknown as { id: string }).id;
    if (tipo === "colecao") setColecaoIds((ids) => [...ids, id]);
    else setCategoriaId(id);
    return null;
  };

  const prazoNum = Number(prazo);
  const prazoValido =
    !prazo.trim() || (Number.isInteger(prazoNum) && prazoNum >= 1 && prazoNum <= 120);

  // Pacote para o frete: cada medida vazia ou entre 0 e o limite. Vazio usa a caixa padrão.
  const pacoteNum = Object.fromEntries(
    (Object.keys(LIMITES_PACOTE) as Array<keyof PacoteDoProduto>).map((k) => [
      k,
      lerMedida(pacote[k]),
    ]),
  ) as Record<keyof PacoteDoProduto, number | null>;
  const pacoteValido = (Object.keys(LIMITES_PACOTE) as Array<keyof PacoteDoProduto>).every((k) => {
    const v = pacoteNum[k];
    return v == null || (!Number.isNaN(v) && v > 0 && v <= LIMITES_PACOTE[k]);
  });

  /** O motivo que impede salvar. Kit não tem combinações, só categoria e prazo. */
  const problemaPara = (ehKit: boolean): string | null => {
    if (!temLoja) return null;
    if (!prazoValido) return "O prazo vai de 1 a 120 dias úteis.";
    const problemaDetalhes = problemaDosDetalhes(detalhes);
    if (problemaDetalhes) return problemaDetalhes;
    if (!pacoteValido)
      return "Confira o pacote para o frete: peso até 100 kg e medidas até 200 cm, só números.";
    return ehKit ? null : problemaDasCombinacoes(eixos, combinacoes);
  };

  /** Grava depois de o produto existir. Kit só leva categoria e prazo. */
  const salvar = async (idDoProduto: string, ehKit: boolean): Promise<string | null> => {
    const { error: erroDados } = await supabase
      .from("produtos")
      .update({
        // Sem ter lido o produto, a chave da loja fica como está no banco.
        ...(pronto ? { na_loja_marca: naLoja } : {}),
        categoria_id: categoriaId || null,
        detalhes_loja: detalhesParaSalvar(detalhes),
        prazo_dias_uteis: prazo.trim() ? prazoNum : null,
        peso_kg: pacoteNum.pesoKg,
        altura_cm: pacoteNum.alturaCm,
        largura_cm: pacoteNum.larguraCm,
        comprimento_cm: pacoteNum.comprimentoCm,
      } as never)
      .eq("id", idDoProduto);
    if (erroDados) {
      console.error("loja_produto_salvar", erroDados);
      return "A Pólia One não conseguiu salvar os dados da loja. Tenta de novo.";
    }
    const erroColecoes = await gravarColecoes(userId!, idDoProduto, colecaoIds);
    if (erroColecoes) return erroColecoes;
    if (ehKit) return null;
    const { error } = await supabase.rpc(
      "salvar_combinacoes_loja" as never,
      {
        p_produto_id: idDoProduto,
        ...corpoParaSalvar(eixos, combinacoes, controla, inicialPadrao),
      } as never,
    );
    if (error) {
      console.error("loja_combinacoes_salvar", error);
      return error.code === "23505"
        ? "Tem duas combinações com o mesmo nome."
        : "A Pólia One não conseguiu salvar as combinações. Tenta de novo.";
    }
    return null;
  };

  return {
    temLoja,
    carregando: lojaQuery.isLoading || (temLoja && !!produtoId && !pronto && !dadosQuery.isError),
    erroAoCarregar: dadosQuery.isError,
    categorias: (categoriasQuery.data ?? []).filter((c) => c.tipo !== "colecao"),
    colecoes: (categoriasQuery.data ?? []).filter((c) => c.tipo === "colecao"),
    saldoPadrao: dadosQuery.data?.saldoPadrao ?? null,
    controla,
    setControla,
    naLoja,
    setNaLoja,
    categoriaId,
    setCategoriaId,
    colecaoIds,
    alternarColecao: (id: string) =>
      setColecaoIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id])),
    detalhes,
    setDetalhes,
    prazo,
    setPrazo,
    pacote,
    mudarPacote: (m: Partial<PacoteDoProduto>) => setPacote((p) => ({ ...p, ...m })),
    eixos,
    combinacoes,
    inicialPadrao,
    setInicialPadrao,
    mudarEixos,
    novaOpcao: () => mudarEixos([...eixos, novoEixo()]),
    mudarCombinacao,
    subirFoto,
    criarCategoria,
    saemComEstoque,
    problemaPara,
    salvar,
  };
}

export type LojaDoProduto = ReturnType<typeof useLojaDoProduto>;
