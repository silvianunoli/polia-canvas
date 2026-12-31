import { useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import * as Abas from "@radix-ui/react-tabs";
import {
  ArrowDown,
  ArrowUp,
  Calculator,
  ChevronDown,
  Lock,
  Package,
  Pencil,
  RefreshCw,
  Trash2,
  Upload,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useSupabaseSession } from "@/hooks/useSupabaseSession";
import { useUserMeta } from "@/hooks/useUserMeta";
import { PaginaLogada } from "@/components/layout/PaginaLogada";
import { Vazio } from "@/components/layout/Vazio";
import { BTN_ACAO, BTN_MIUDO, BTN_MIUDO_ACAO } from "@/lib/botoes";
import { temNumerosDoMes, temVitrine } from "@/lib/planos";
import {
  cotaCheia,
  cotaDeProdutos,
  pertoDoTeto,
  restanteDaCota,
  textoCotaCheia,
  textoPertoDoTeto,
  textoReativarCheio,
  textoReativarVarios,
} from "@/lib/cotaProdutos";
import { ehErroDeCota } from "@/lib/primeiroPreco";
import { SELECT_PRODUTO } from "@/components/produtos/colunasProduto";
import { toastErro, toastSucesso } from "@/lib/toast";
import { BlockError } from "@/components/ui/BlockError";
import { sobraDoProduto } from "@/lib/precificacao.functions";
import { precoQueVale, promocionalQueVale } from "@/lib/precoPromocional";
import { MenuOpcoes } from "@/components/ui/MenuOpcoes";
import { ConfirmarAcao } from "@/components/ui/ConfirmarAcao";
import { excluirProdutos, mudarProdutosEmMassa } from "@/components/produtos/acoesEmMassa";
import { gerarCodigosEmMassa } from "@/components/produtos/codigosDados";
import { Switch } from "@/components/ui/switch";
import { ModalImportarProdutos } from "@/components/produtos/ModalImportarProdutos";
import { CHAVE_PRODUTOS_CATALOGO } from "@/components/catalogo/dados";
import { useTemLojaDaMarca } from "@/components/lojaDaMarca/dados";
import { fmt, nomeBate, TIPO_LABEL, type Produto } from "@/components/produtos/tipos";
import { AbaEstoque } from "@/components/produtos/AbaEstoque";
import { AbaEquipamentos } from "@/components/produtos/AbaEquipamentos";
import { AbaInsumos } from "@/components/produtos/AbaInsumos";
import { useProdutosComEstoque, type SkuProduto } from "@/components/vendas/dados";
import { useInsumos } from "@/components/produtos/insumosDados";
import { useEquipamentos } from "@/components/produtos/equipamentosDados";
import { estoqueBaixo } from "@/lib/vendas";
import {
  alvosDaAcao,
  contagemDoCatalogo,
  contaProdutos,
  direcaoInicial,
  filtrarCatalogo,
  filtrosDoCatalogo,
  lerOrdemDigitada,
  mostraTipoNoCard,
  mudancaDaAcao,
  ordenarCatalogo,
  reposicionar,
  ROTULO_FILTRO,
  type AcaoEmMassa,
  type ColunaCatalogo,
  type DirecaoOrdem,
  type FiltroCatalogo,
  type MudancaEmMassa,
} from "@/lib/catalogoProdutos";

const CLASSE_ABA =
  "-mb-px inline-flex min-h-11 items-center gap-2 border-b-2 border-transparent px-3 text-[14px] text-[var(--muted)] transition-colors duration-150 hover:text-[var(--ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--secondary-text)] data-[state=active]:border-[var(--ink)] data-[state=active]:text-[var(--ink)]";

function Contador({ n }: { n: number | null | undefined }) {
  if (n == null) return null;
  return (
    <span className="rounded-full bg-[var(--surface)] px-2 py-0.5 text-[12px] tabular-nums text-[var(--ink-soft)]">
      {n}
    </span>
  );
}

/** Lucro em % sobre o custo (30/11/2026), ou null sem custo. Mesma conta do card, no preço que vale. */
function lucroPctDoProduto(p: Produto): number | null {
  const sobra = sobraDoProduto({
    precoVenda: precoQueVale(p.preco_venda, p.preco_promocional),
    precoCusto: p.preco_custo != null ? Number(p.preco_custo) : null,
    breakdown: p.calculadora_breakdown,
  });
  return sobra ? sobra.pctSobreCusto : null;
}

/** Como fica cada produto depois da ação em massa, pro aviso de sucesso. */
const ROTULO_FEITO: Record<AcaoEmMassa, string> = {
  ativar: "ativo de novo",
  inativar: "inativo",
  vitrine_ligar: "na Vitrine",
  vitrine_desligar: "fora da Vitrine",
  loja_ligar: "na Loja da marca",
  loja_desligar: "fora da Loja da marca",
};

type AbaProdutos = "catalogo" | "estoque" | "insumos" | "equipamentos";

interface ProdutosSearch {
  aba?: AbaProdutos;
}

export const Route = createFileRoute("/_authenticated/produtos")({
  validateSearch: (search: Record<string, unknown>): ProdutosSearch => ({
    aba:
      search.aba === "estoque" || search.aba === "insumos" || search.aba === "equipamentos"
        ? search.aba
        : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Produtos · Pólia One" },
      {
        name: "description",
        content: "Seu catálogo de produtos e a calculadora de preço.",
      },
    ],
  }),
  component: ProdutosPage,
});

function ProdutosPage() {
  const { user } = useSupabaseSession();
  const userId = user?.id;
  const qc = useQueryClient();
  const navigate = useNavigate();
  const meta = useUserMeta();
  // Grátis do jeito que a trava de rota entende (cancelada conta) e só depois
  // de o perfil carregar: antes o cadeado de cota piscava pra quem paga.
  const { aba: abaDaUrl } = Route.useSearch();
  const aba: AbaProdutos = abaDaUrl ?? "catalogo";
  const trocarAba = (nova: AbaProdutos) =>
    void navigate({
      to: "/produtos",
      search: nova === "catalogo" ? {} : { aba: nova },
      replace: true,
    });
  const estoqueQuery = useProdutosComEstoque(userId);
  const skusPorProduto = useMemo(
    () => new Map((estoqueQuery.data ?? []).map((p) => [p.id, p.skus])),
    [estoqueQuery.data],
  );

  const [importarAberto, setImportarAberto] = useState(false);
  // Vitrine online (Premium e Pro): a ordem é a coluna Ordem da lista (ONE-237).
  const ehPro = temVitrine(meta.plano);
  // Loja da marca (ONE-291): chave própria, separada da Vitrine online.
  const temLojaDaMarca = useTemLojaDaMarca(userId).data === true;
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<FiltroCatalogo>("ativos");
  const [ordem, setOrdem] = useState<{ coluna: ColunaCatalogo; direcao: DirecaoOrdem }>({
    coluna: "ordem",
    direcao: "asc",
  });
  // Produto com chave mexendo agora: a chave dele espera a gravação.
  const [mudandoId, setMudandoId] = useState<string | null>(null);
  // Contagem das abas: mesmas leituras (e o mesmo cache) das próprias abas.
  const insumosQuery = useInsumos(userId);
  const equipamentosQuery = useEquipamentos(userId);

  const produtosQuery = useQuery({
    queryKey: ["produtos", userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("produtos")
        .select(SELECT_PRODUTO)
        .eq("user_id", userId!)
        .eq("arquivado", false)
        .order("created_at", { ascending: false });
      // Leitura que falha não pode virar "Nenhum produto ainda" (e zerar a
      // conta da cota, liberando o botão de adicionar).
      if (error) throw error;
      return (data ?? []) as unknown as Produto[];
    },
  });

  const produtos = useMemo(() => produtosQuery.data ?? [], [produtosQuery.data]);

  // Arquivados (23/11/2026): antes não apareciam em lugar nenhum e não tinham
  // como voltar, então arquivar funcionava como apagar. Agora têm filtro e
  // "Reativar".
  const arquivadosQuery = useQuery({
    queryKey: ["produtos-arquivados", userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("produtos")
        .select(SELECT_PRODUTO)
        .eq("user_id", userId!)
        .eq("arquivado", true)
        .order("updated_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as Produto[];
    },
  });
  const arquivados = useMemo(() => arquivadosQuery.data ?? [], [arquivadosQuery.data]);

  const contagem = useMemo(
    () => contagemDoCatalogo(produtos, arquivados.length),
    [produtos, arquivados.length],
  );
  const mostrarTipo = useMemo(() => mostraTipoNoCard(produtos), [produtos]);
  const listaDoFiltro = useMemo(
    () =>
      ordenarCatalogo(
        filtrarCatalogo(produtos, arquivados, filtro).filter((p) => nomeBate(p.nome, busca)),
        ordem.coluna,
        ordem.direcao,
        lucroPctDoProduto,
      ),
    [filtro, arquivados, produtos, busca, ordem],
  );
  const ordenarPor = (coluna: ColunaCatalogo) =>
    setOrdem((atual) =>
      atual.coluna === coluna
        ? { coluna, direcao: atual.direcao === "asc" ? "desc" : "asc" }
        : { coluna, direcao: direcaoInicial(coluna) },
    );

  // Teto de produtos ativos do plano (lib/cotaProdutos): 300 no Vitrine (ONE-277)
  // e 5 na conta sem plano. Na conta sem plano, os mais antigos por created_at
  // ficam dentro da cota e o excedente (de um downgrade, por ex.) vira somente
  // leitura, mesma regra da trigger do banco (20260727130000). No Vitrine nada
  // vira somente leitura: o teto só segura cadastrar e reativar (20261221190000).
  const cota = cotaDeProdutos(meta);
  const idsExcedentes = useMemo(() => {
    if (!cota?.excedenteSoLeitura) return new Set<string>();
    const porCriacao = [...produtos].sort((a, b) => a.created_at.localeCompare(b.created_at));
    return new Set(porCriacao.slice(cota.limite).map((p) => p.id));
  }, [cota?.excedenteSoLeitura, cota?.limite, produtos]);
  const cotaAtingida = cotaCheia(cota, produtos.length);

  // Desde 24/11/2026 (ONE-254) o cadastro é uma página, não a janela estreita,
  // e a Calculadora abre dentro da seção Preço. Recalcular abre o próprio
  // cadastro com a calculadora aberta, sem sair do produto.
  const abrirAdicionar = () => {
    void navigate({ to: "/produtos/novo" });
  };

  const abrirEditar = (p: Produto) => {
    void navigate({ to: "/produtos/$produtoId", params: { produtoId: p.id } });
  };

  const abrirRecalcular = (p: Produto) => {
    void navigate({
      to: "/produtos/$produtoId",
      params: { produtoId: p.id },
      search: { calcular: true },
    });
  };

  const recarregarCatalogo = () => {
    qc.invalidateQueries({ queryKey: ["produtos", userId] });
    qc.invalidateQueries({ queryKey: ["produtos-arquivados", userId] });
    qc.invalidateQueries({ queryKey: ["painel-produtos-inativos", userId] });
    qc.invalidateQueries({ queryKey: ["estoque", userId] });
  };

  /**
   * Chaves da lista (23/11/2026, pedido da Sil): "Ativo" arquiva ou reativa,
   * "Vitrine" liga ou desliga o produto na Vitrine online e "Loja da marca", no site da marca. A chave espera a
   * gravação (desabilitada) e a lista relê no fim; se falhar, nada muda e um
   * aviso diz por quê.
   */
  const mudarProduto = async (p: Produto, mudanca: MudancaEmMassa) => {
    if (mudandoId) return;
    setMudandoId(p.id);
    const { error } = await supabase
      .from("produtos")
      .update(mudanca as never)
      .eq("id", p.id);
    setMudandoId(null);
    if (error) {
      console.error("produto_chave", error);
      const reativando = "arquivado" in mudanca && !mudanca.arquivado;
      toastErro(
        reativando && cota && ehErroDeCota(error.message)
          ? textoReativarCheio(cota)
          : error.message.includes("produtos_user_sku_uniq")
            ? "O código (SKU) desse produto já está em outro produto ativo. Mude um dos dois no cadastro e ative de novo."
            : "A Pólia One não conseguiu salvar a mudança. Tenta de novo.",
      );
      return;
    }
    if ("arquivado" in mudanca && filtro !== "todos") {
      toastSucesso(
        mudanca.arquivado
          ? `"${p.nome}" ficou inativo. Ele está no filtro "Inativos".`
          : `"${p.nome}" voltou a ficar ativo.`,
      );
    }
    recarregarCatalogo();
  };

  /**
   * Coluna "Ordem" (23/11/2026, pedido da Sil): o número digitado põe o
   * produto naquela posição da lista e da loja; vazio tira o número. Quem já
   * tinha o número desce um (regra em reposicionar). A tela muda na hora e
   * volta atrás se a gravação falhar.
   */
  const mudarOrdem = async (p: Produto, texto: string): Promise<boolean> => {
    const nova = lerOrdemDigitada(texto);
    if (nova === "invalido") {
      toastErro(
        "A ordem aceita só número inteiro, a partir de 1. Pra tirar o número, deixe o campo vazio.",
      );
      return false;
    }
    if (nova === (p.catalogo_ordem ?? null)) return true;
    if (mudandoId) return false;
    const todos = [...produtos, ...arquivados];
    const mudancas = reposicionar(
      todos.map((x) => ({ id: x.id, ordem: x.catalogo_ordem ?? null })),
      p.id,
      nova,
    );
    const novaOrdem = new Map(mudancas.map((m) => [m.id, m.ordem]));
    const aplicar = (lista: Produto[] | undefined) =>
      lista?.map((x) => (novaOrdem.has(x.id) ? { ...x, catalogo_ordem: novaOrdem.get(x.id) } : x));
    const chaveAtivos = ["produtos", userId];
    const chaveInativos = ["produtos-arquivados", userId];
    const antesAtivos = qc.getQueryData<Produto[]>(chaveAtivos);
    const antesInativos = qc.getQueryData<Produto[]>(chaveInativos);
    qc.setQueryData<Produto[]>(chaveAtivos, aplicar);
    qc.setQueryData<Produto[]>(chaveInativos, aplicar);
    setMudandoId(p.id);
    const resultados = await Promise.all(
      mudancas.map((m) =>
        supabase
          .from("produtos")
          .update({ catalogo_ordem: m.ordem } as never)
          .eq("id", m.id),
      ),
    );
    setMudandoId(null);
    const falhou = resultados.find((r) => r.error);
    if (falhou) {
      console.error("produto_ordem", falhou.error);
      qc.setQueryData(chaveAtivos, antesAtivos);
      qc.setQueryData(chaveInativos, antesInativos);
      toastErro("A Pólia One não conseguiu salvar a ordem. Tenta de novo.");
      return false;
    }
    recarregarCatalogo();
    qc.invalidateQueries({ queryKey: [CHAVE_PRODUTOS_CATALOGO, userId] });
    return true;
  };

  /*
   * Seleção e ações em massa (27/11/2026, pedido da Sil): marcar um, vários
   * ou todos os produtos da lista e ativar, inativar, pôr ou tirar da Vitrine
   * ou excluir de uma vez. Vale o que está marcado E visível no filtro e na
   * busca de agora: trocar de filtro desmarca tudo, pra ninguém excluir sem
   * ver o que estava marcado.
   */
  const [selecionados, setSelecionados] = useState<Set<string>>(() => new Set());
  const [confirmacao, setConfirmacao] = useState<{
    tipo: "excluir" | "inativar";
    produtos: Produto[];
  } | null>(null);
  const [gravandoEmMassa, setGravandoEmMassa] = useState(false);
  const marcados = useMemo(
    () => listaDoFiltro.filter((p) => selecionados.has(p.id)),
    [listaDoFiltro, selecionados],
  );
  const desmarcarTodos = () => setSelecionados(new Set());
  const trocarFiltro = (f: FiltroCatalogo) => {
    setFiltro(f);
    desmarcarTodos();
  };
  const alternarMarcado = (p: Produto) =>
    setSelecionados((atual) => {
      const novo = new Set(atual);
      if (novo.has(p.id)) novo.delete(p.id);
      else novo.add(p.id);
      return novo;
    });
  const todosMarcados = listaDoFiltro.length > 0 && marcados.length === listaDoFiltro.length;
  const alternarTodos = () =>
    setSelecionados(todosMarcados ? new Set() : new Set(listaDoFiltro.map((p) => p.id)));

  const gravarEmMassa = async (acao: AcaoEmMassa, alvos: Produto[]): Promise<boolean> => {
    if (!userId || alvos.length === 0 || gravandoEmMassa) return false;
    if (acao === "ativar" && cota && produtos.length + alvos.length > cota.limite) {
      toastErro(textoReativarVarios(cota, produtos.length));
      return false;
    }
    const mudanca = mudancaDaAcao(acao);
    setGravandoEmMassa(true);
    const { error } = await mudarProdutosEmMassa(
      userId,
      alvos.map((p) => p.id),
      mudanca,
    );
    setGravandoEmMassa(false);
    if (error) {
      toastErro(
        acao === "ativar" && cota && ehErroDeCota(error)
          ? textoReativarVarios(cota, produtos.length)
          : error.includes("produtos_user_sku_uniq")
            ? "O código (SKU) de um desses produtos já está em outro produto ativo. Mude um dos dois no cadastro e ative de novo."
            : "A Pólia One não conseguiu salvar a mudança. Nada foi alterado, tenta de novo.",
      );
      return false;
    }
    const n = alvos.length;
    toastSucesso(
      `${contaProdutos(n)} ${n === 1 ? "ficou" : "ficaram"} ${ROTULO_FEITO[acao]}.` +
        (acao === "inativar"
          ? n === 1
            ? ' Ele está no filtro "Inativos".'
            : ' Eles estão no filtro "Inativos".'
          : ""),
    );
    desmarcarTodos();
    recarregarCatalogo();
    qc.invalidateQueries({ queryKey: [CHAVE_PRODUTOS_CATALOGO, userId] });
    return true;
  };

  /** Preenche SKU e EAN só onde falta, inclusive nas variações. */
  const gerarCodigos = async () => {
    if (!userId || marcados.length === 0 || gravandoEmMassa) return;
    setGravandoEmMassa(true);
    const { error } = await gerarCodigosEmMassa(userId, marcados);
    setGravandoEmMassa(false);
    recarregarCatalogo();
    if (error) {
      toastErro(
        "A Pólia One não conseguiu gerar todos os códigos. Tenta de novo: os que já entraram continuam.",
      );
      return;
    }
    toastSucesso(
      `${contaProdutos(marcados.length)} com SKU e EAN. Os códigos que já existiam continuam iguais.`,
    );
    desmarcarTodos();
  };

  const pedirAcao = (acao: AcaoEmMassa) => {
    const alvos = alvosDaAcao(marcados, acao);
    // Inativar vários pede confirmação; a chave de uma linha segue direta.
    if (acao === "inativar") setConfirmacao({ tipo: "inativar", produtos: alvos });
    else void gravarEmMassa(acao, alvos);
  };

  const confirmarExclusao = async (lista: Produto[]) => {
    if (!userId) return;
    const { error, resultado } = await excluirProdutos(userId, lista);
    if (error || !resultado) {
      toastErro("A Pólia One não conseguiu excluir agora. Nada foi apagado, tenta de novo.");
      return;
    }
    setConfirmacao(null);
    desmarcarTodos();
    recarregarCatalogo();
    qc.invalidateQueries({ queryKey: [CHAVE_PRODUTOS_CATALOGO, userId] });
    const { excluidos, bloqueados } = resultado;
    if (excluidos > 0) {
      toastSucesso(
        excluidos === 1 && lista.length === 1
          ? `"${lista[0].nome}" foi excluído.`
          : `${contaProdutos(excluidos)} ${excluidos === 1 ? "excluído" : "excluídos"}.`,
      );
    }
    if (bloqueados.length > 0) {
      const quais = bloqueados.map((b) => `"${b.nome}" (kit ${b.kits})`).join(", ");
      toastErro(
        bloqueados.length === 1
          ? `${quais} não foi excluído porque é peça de um kit. Tire ele do kit e exclua de novo.`
          : `${contaProdutos(bloqueados.length)} não foram excluídos porque são peça de um kit: ${quais}. Tire eles do kit e exclua de novo.`,
      );
    }
  };

  if (produtosQuery.isError) {
    return (
      <PaginaLogada largura="larga" eyebrow="Cadastro de produtos" titulo="Seus produtos.">
        <div role="alert">
          <BlockError
            message="A Pólia One não conseguiu ler os seus produtos agora. Nada foi perdido, é só a leitura que falhou."
            onRetry={() => void produtosQuery.refetch()}
          />
        </div>
      </PaginaLogada>
    );
  }

  // isPending, não isLoading: com a sessão ainda chegando a leitura fica
  // desligada, isLoading é false e a tela mostrava "Nenhum produto ainda."
  // por um instante, como se tudo tivesse sumido.
  if (produtosQuery.isPending) {
    return (
      <PaginaLogada largura="larga" eyebrow="Cadastro de produtos" titulo="Seus produtos.">
        <p className="text-[14px] text-[var(--muted)]">Carregando seus produtos…</p>
      </PaginaLogada>
    );
  }

  return (
    <PaginaLogada
      largura="larga"
      eyebrow="Cadastro de produtos"
      titulo="Seus produtos."
      subtitulo="O que você vende, quanto custa e quanto lucra em cada venda."
      acao={
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={abrirAdicionar}
            disabled={cotaAtingida}
            className={BTN_ACAO}
          >
            + Produto
          </button>
          <MenuOpcoes
            align="end"
            ariaLabel="Mais ações de Produtos"
            trigger={
              <span className="inline-flex items-center gap-1 rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-[14px] text-[var(--ink)]">
                Mais
                <ChevronDown size={14} aria-hidden="true" />
              </span>
            }
            itens={[
              {
                label: "Importar planilha",
                icone: Upload,
                onClick: () => setImportarAberto(true),
                desabilitado: cotaAtingida,
              },
              {
                label: "Calcular um preço",
                icone: Calculator,
                onClick: () => void navigate({ to: "/calculadora" }),
              },
            ]}
          />
        </div>
      }
    >
      <Abas.Root value={aba} onValueChange={(v) => trocarAba(v as AbaProdutos)}>
        <Abas.List
          aria-label="Partes de Produtos"
          className="flex flex-wrap gap-1 border-b border-[var(--line)]"
        >
          <Abas.Trigger value="catalogo" className={CLASSE_ABA}>
            Catálogo <Contador n={produtos.length} />
          </Abas.Trigger>
          <Abas.Trigger value="insumos" className={CLASSE_ABA}>
            Materiais e receitas <Contador n={insumosQuery.data?.length} />
          </Abas.Trigger>
          <Abas.Trigger value="estoque" className={CLASSE_ABA}>
            Estoque <Contador n={produtos.filter((p) => p.controla_estoque).length} />
          </Abas.Trigger>
          <Abas.Trigger value="equipamentos" className={CLASSE_ABA}>
            Equipamentos <Contador n={equipamentosQuery.data?.length} />
          </Abas.Trigger>
        </Abas.List>

        <Abas.Content value="equipamentos" className="mt-6 focus-visible:outline-none">
          {userId && (
            <AbaEquipamentos
              userId={userId}
              bloqueado={!meta.carregando && !temNumerosDoMes(meta.plano)}
            />
          )}
        </Abas.Content>

        <Abas.Content value="insumos" className="mt-6 focus-visible:outline-none">
          {userId && <AbaInsumos userId={userId} onAbrirCatalogo={() => trocarAba("catalogo")} />}
        </Abas.Content>

        <Abas.Content value="estoque" className="mt-6 focus-visible:outline-none">
          {userId && (
            <AbaEstoque
              userId={userId}
              onEditarProduto={(id) => {
                const p = produtos.find((x) => x.id === id);
                if (p) abrirEditar(p);
              }}
              onAbrirCatalogo={() => trocarAba("catalogo")}
            />
          )}
        </Abas.Content>

        <Abas.Content value="catalogo" className="mt-6 focus-visible:outline-none">
          {cota && (cotaAtingida || pertoDoTeto(cota, produtos.length)) && (
            <div
              role="status"
              className="mb-4 rounded-xl border border-[var(--line)] bg-[var(--surface)] p-4 text-[13px] text-[var(--ink-soft)]"
            >
              {cotaAtingida ? textoCotaCheia(cota) : textoPertoDoTeto(cota, produtos.length)}{" "}
              {/* Botão de assinar leva ao checkout, não a outra tela de bloqueio. */}
              <Link
                to="/assinar"
                search={{ plano: "controle" }}
                className="font-medium text-[var(--secondary-text)] no-underline hover:underline"
              >
                Assinar o Premium
              </Link>
            </div>
          )}

          {produtos.length === 0 && arquivados.length === 0 ? (
            <Vazio
              icone={Package}
              titulo="Nenhum produto ainda."
              texto="Adicione um aqui. O preço calculado na Calculadora também entra aqui sozinho."
              acao={
                // A ação do vazio é a da própria tela. O atalho pro Módulo 3 do
                // Planejamento saiu com ele em 31/10/2026.
                <button
                  type="button"
                  onClick={abrirAdicionar}
                  disabled={cotaAtingida}
                  className={BTN_ACAO}
                >
                  + Adicionar produto
                </button>
              }
            />
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <div className="w-full sm:w-64">
                  <label htmlFor="busca-produto" className="sr-only">
                    Buscar produto pelo nome
                  </label>
                  <input
                    id="busca-produto"
                    type="search"
                    value={busca}
                    onChange={(e) => setBusca(e.target.value)}
                    placeholder="Buscar pelo nome"
                    className="min-h-11 w-full rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-[14px] text-[var(--ink)] focus:border-[var(--secondary-text)] focus:outline-none"
                  />
                </div>
                <div role="group" aria-label="Filtrar produtos" className="flex flex-wrap gap-2">
                  {filtrosDoCatalogo(temLojaDaMarca).map((f) =>
                    f !== "ativos" && f !== "todos" && contagem[f] === 0 ? null : (
                      <button
                        key={f}
                        type="button"
                        aria-pressed={filtro === f}
                        onClick={() => trocarFiltro(f)}
                        className={`${BTN_MIUDO} min-h-11 gap-1.5 ${
                          filtro === f ? "!bg-[var(--secondary)]" : "bg-white"
                        }`}
                      >
                        {ROTULO_FILTRO[f]}
                        <span className="tabular-nums text-[var(--ink-soft)]">{contagem[f]}</span>
                      </button>
                    ),
                  )}
                </div>
              </div>

              {filtro === "inativos" && (
                <p className="mt-3 text-[13px] text-[var(--muted)]">
                  Inativo sai da Vitrine{temLojaDaMarca ? ", da Loja da marca" : ""} e das telas de
                  venda, com tudo guardado. A chave "Ativo" traz de volta.
                </p>
              )}

              {listaDoFiltro.length === 0 ? (
                <p className="mt-4 text-[14px] text-[var(--muted)]" role="status">
                  {busca.trim()
                    ? `Nenhum produto com "${busca.trim()}" no nome neste filtro.`
                    : "Nenhum produto neste filtro."}
                </p>
              ) : (
                <ListaDeProdutos
                  produtos={listaDoFiltro}
                  ordem={ordem}
                  onOrdenar={ordenarPor}
                  mostrarTipo={mostrarTipo}
                  mostrarVitrine={ehPro}
                  idsSomenteLeitura={idsExcedentes}
                  mudandoId={mudandoId}
                  skusPorProduto={skusPorProduto}
                  onEditar={abrirEditar}
                  onRecalcular={abrirRecalcular}
                  onAtivo={(p, ativo) => void mudarProduto(p, { arquivado: !ativo })}
                  mostrarLoja={temLojaDaMarca}
                  onVitrine={(p, ligada) => void mudarProduto(p, { no_catalogo: ligada })}
                  onLoja={(p, ligada) => void mudarProduto(p, { na_loja_marca: ligada })}
                  onOrdem={mudarOrdem}
                  selecionados={selecionados}
                  todosMarcados={todosMarcados}
                  algumMarcado={marcados.length > 0}
                  onMarcar={alternarMarcado}
                  onMarcarTodos={alternarTodos}
                  onExcluir={(p) => setConfirmacao({ tipo: "excluir", produtos: [p] })}
                />
              )}

              {marcados.length > 0 && (
                <BarraDaSelecao
                  marcados={marcados}
                  mostrarVitrine={ehPro}
                  mostrarLoja={temLojaDaMarca}
                  ocupado={gravandoEmMassa}
                  onAcao={pedirAcao}
                  onGerarCodigos={() => void gerarCodigos()}
                  onExcluir={() => setConfirmacao({ tipo: "excluir", produtos: marcados })}
                  onDesmarcar={desmarcarTodos}
                />
              )}
            </>
          )}
        </Abas.Content>
      </Abas.Root>

      <ConfirmacaoEmMassa
        confirmacao={confirmacao}
        onFechar={() => setConfirmacao(null)}
        onExcluir={confirmarExclusao}
        onInativar={async (lista) => {
          if (await gravarEmMassa("inativar", lista)) setConfirmacao(null);
        }}
      />

      {importarAberto && userId && (
        <ModalImportarProdutos
          userId={userId}
          nomesExistentes={produtos.map((p) => p.nome)}
          cota={cota}
          restanteCota={restanteDaCota(cota, produtos.length)}
          onClose={() => setImportarAberto(false)}
          onMudou={() => qc.invalidateQueries({ queryKey: ["produtos", userId] })}
        />
      )}
    </PaginaLogada>
  );
}

/* ============== Lista de produtos ============== */
const AVATAR_BGS = ["var(--secondary-light)", "var(--surface-pink)", "var(--surface)"];

type Ordem = { coluna: ColunaCatalogo; direcao: DirecaoOrdem };

interface PropsLista {
  produtos: Produto[];
  ordem: Ordem;
  onOrdenar: (coluna: ColunaCatalogo) => void;
  /** Sem mistura de tipos no catálogo, "Produto físico" em toda linha não diz nada. */
  mostrarTipo: boolean;
  /** A chave "Vitrine" só existe pra quem tem a Vitrine online (Premium e Pro). */
  mostrarVitrine: boolean;
  /** A chave "Loja da marca" só existe pra quem tem a loja própria. */
  mostrarLoja: boolean;
  idsSomenteLeitura: Set<string>;
  mudandoId: string | null;
  skusPorProduto: Map<string, SkuProduto[]>;
  onEditar: (p: Produto) => void;
  onRecalcular: (p: Produto) => void;
  onAtivo: (p: Produto, ativo: boolean) => void;
  onVitrine: (p: Produto, ligada: boolean) => void;
  onLoja: (p: Produto, ligada: boolean) => void;
  /** Grava o número da coluna "Ordem"; devolve false quando não salvou. */
  onOrdem: (p: Produto, texto: string) => Promise<boolean>;
  /** Marcados pra ação em massa. */
  selecionados: Set<string>;
  todosMarcados: boolean;
  algumMarcado: boolean;
  onMarcar: (p: Produto) => void;
  onMarcarTodos: () => void;
  /** Abre a confirmação de exclusão de um produto só. */
  onExcluir: (p: Produto) => void;
}

/**
 * Catálogo em lista (23/11/2026, pedido da Sil: "deixar como lista e não
 * parecido com uma vitrine"). Foto, preço, custo, lucro e as chaves de
 * Vitrine e Ativo; o cabeçalho de cada coluna ordena, e o segundo clique
 * inverte. No celular, cada produto vira um bloco com as mesmas informações.
 */
function ListaDeProdutos(props: PropsLista) {
  const {
    produtos,
    ordem,
    onOrdenar,
    mostrarVitrine,
    mostrarLoja,
    todosMarcados,
    algumMarcado,
    onMarcarTodos,
  } = props;

  return (
    <>
      {/* Celular: um bloco por produto, as chaves sempre à vista. */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 sm:hidden">
        <label className="inline-flex min-h-11 items-center gap-2 text-[13px] text-[var(--ink-soft)]">
          <CaixaDeMarcar
            marcada={todosMarcados}
            parcial={algumMarcado && !todosMarcados}
            onMudar={onMarcarTodos}
          />
          Marcar todos
        </label>
        <label className="flex items-center gap-2 text-[13px] text-[var(--muted)]">
          Ordenar por
          <select
            value={ordem.coluna}
            onChange={(e) => onOrdenar(e.target.value as ColunaCatalogo)}
            className="min-h-11 rounded-lg border border-[var(--line)] bg-white px-2 text-[14px] text-[var(--ink)]"
          >
            <option value="ordem">Ordem</option>
            <option value="recentes">Mais recentes</option>
            <option value="nome">Produto</option>
            <option value="preco">Preço</option>
            <option value="custo">Custo</option>
            <option value="lucro">Lucro</option>
            <option value="status">Status</option>
          </select>
        </label>
      </div>
      <ul className="mt-3 flex flex-col gap-2 sm:hidden">
        {produtos.map((p, i) => (
          <li
            key={p.id}
            className={`rounded-xl border bg-white p-3 ${
              props.selecionados.has(p.id)
                ? "border-[var(--secondary-text)]"
                : "border-[var(--line)]"
            }`}
          >
            <div className="flex items-start gap-3">
              <MarcarProduto produto={p} {...props} />
              <CampoOrdem produto={p} {...props} />
              <FotoDoProduto produto={p} indice={i} />
              <div className="min-w-0 flex-1">
                <NomeDoProduto produto={p} {...props} />
                <p className="mt-1 text-[13px] text-[var(--ink-soft)]">
                  <PrecoDoProduto produto={p} emLinha /> · custo {custoTexto(p)}
                </p>
                <LucroDoProduto produto={p} />
              </div>
              <MenuDoProduto produto={p} {...props} />
            </div>
            <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1">
              {mostrarVitrine && <ChaveVitrine produto={p} {...props} comRotulo />}
              {mostrarLoja && <ChaveLoja produto={p} {...props} comRotulo />}
              <ChaveAtivo produto={p} {...props} comRotulo />
            </div>
          </li>
        ))}
      </ul>

      <div className="mt-4 hidden overflow-x-auto rounded-xl border border-[var(--line)] bg-white sm:block">
        <table className="w-full text-[14px]">
          <caption className="sr-only">
            Produtos com ordem, preço, custo, lucro e status. Clique no título de uma coluna pra
            ordenar.
          </caption>
          <thead className="border-b border-[var(--line)]">
            <tr>
              <th scope="col" className="w-12 py-2 pl-3 pr-0 text-left">
                <label className="inline-flex min-h-11 min-w-11 items-center justify-center">
                  <CaixaDeMarcar
                    marcada={todosMarcados}
                    parcial={algumMarcado && !todosMarcados}
                    onMudar={onMarcarTodos}
                    rotulo={
                      todosMarcados
                        ? "Desmarcar todos os produtos da lista"
                        : "Marcar todos os produtos da lista"
                    }
                  />
                </label>
              </th>
              <Cabecalho ordem={ordem} onOrdenar={onOrdenar} coluna="ordem">
                Ordem
              </Cabecalho>
              <th scope="col" className="w-14 px-3 py-2">
                <span className="sr-only">Foto</span>
              </th>
              <Cabecalho ordem={ordem} onOrdenar={onOrdenar} coluna="nome">
                Produto
              </Cabecalho>
              <Cabecalho ordem={ordem} onOrdenar={onOrdenar} coluna="preco" direita>
                Preço
              </Cabecalho>
              <Cabecalho ordem={ordem} onOrdenar={onOrdenar} coluna="custo" direita>
                Custo
              </Cabecalho>
              <Cabecalho ordem={ordem} onOrdenar={onOrdenar} coluna="lucro" direita>
                Lucro
              </Cabecalho>
              {mostrarVitrine && (
                <th
                  scope="col"
                  className="px-3 py-2 text-left font-accent text-[11px] font-bold uppercase tracking-[0.08em] text-[var(--muted)]"
                >
                  Vitrine
                </th>
              )}
              {mostrarLoja && (
                <th
                  scope="col"
                  className="px-3 py-2 text-left font-accent text-[11px] font-bold uppercase tracking-[0.08em] text-[var(--muted)]"
                >
                  Loja da marca
                </th>
              )}
              <Cabecalho ordem={ordem} onOrdenar={onOrdenar} coluna="status">
                Ativo
              </Cabecalho>
              <th scope="col" className="w-12 px-3 py-2">
                <span className="sr-only">Ações</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {produtos.map((p, i) => (
              <tr
                key={p.id}
                className={`border-t border-[var(--line)] first:border-t-0 ${
                  props.selecionados.has(p.id)
                    ? "bg-[var(--surface)]"
                    : p.arquivado
                      ? "bg-[var(--bg)]"
                      : ""
                }`}
              >
                <td className="w-12 py-2 pl-3 pr-0">
                  <MarcarProduto produto={p} {...props} />
                </td>
                <td className="w-20 py-2 pl-3 pr-0">
                  <CampoOrdem produto={p} {...props} />
                </td>
                <td className="px-3 py-2">
                  <FotoDoProduto produto={p} indice={i} />
                </td>
                <td className="max-w-[320px] px-3 py-2">
                  <NomeDoProduto produto={p} {...props} />
                </td>
                <td className="px-3 py-2 text-right tabular-nums text-[var(--ink)]">
                  <PrecoDoProduto produto={p} />
                </td>
                <td className="px-3 py-2 text-right tabular-nums text-[var(--ink-soft)]">
                  {custoTexto(p)}
                </td>
                <td className="px-3 py-2 text-right tabular-nums">
                  <LucroDoProduto produto={p} empilhado />
                </td>
                {mostrarVitrine && (
                  <td className="px-3 py-2">
                    <ChaveVitrine produto={p} {...props} />
                  </td>
                )}
                {mostrarLoja && (
                  <td className="px-3 py-2">
                    <ChaveLoja produto={p} {...props} />
                  </td>
                )}
                <td className="px-3 py-2">
                  <ChaveAtivo produto={p} {...props} />
                </td>
                <td className="px-3 py-2 text-right">
                  <MenuDoProduto produto={p} {...props} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function Cabecalho({
  coluna,
  children,
  direita = false,
  ordem,
  onOrdenar,
}: {
  coluna: ColunaCatalogo;
  children: string;
  direita?: boolean;
  ordem: Ordem;
  onOrdenar: (coluna: ColunaCatalogo) => void;
}) {
  const ativa = ordem.coluna === coluna;
  const Seta = ordem.direcao === "asc" ? ArrowUp : ArrowDown;
  return (
    <th
      scope="col"
      aria-sort={ativa ? (ordem.direcao === "asc" ? "ascending" : "descending") : "none"}
      className={`px-3 py-2 ${direita ? "text-right" : "text-left"}`}
    >
      <button
        type="button"
        onClick={() => onOrdenar(coluna)}
        className={`inline-flex min-h-11 items-center gap-1 font-accent text-[11px] font-bold uppercase tracking-[0.08em] hover:text-[var(--ink)] ${
          ativa ? "text-[var(--ink)]" : "text-[var(--muted)]"
        }`}
      >
        {children}
        {ativa && <Seta size={12} aria-hidden="true" />}
      </button>
    </th>
  );
}

function precoTexto(p: Produto): string {
  const preco = Number(p.preco_venda);
  return preco > 0 ? fmt(preco) : "a definir";
}

/**
 * Preço na lista (24/11/2026, Sil: "o preço 'por' deve ser mostrado pequeno,
 * embaixo do preço DE, que deve ficar riscado"). Sem promoção, só o preço.
 */
function PrecoDoProduto({ produto, emLinha = false }: { produto: Produto; emLinha?: boolean }) {
  const promo = promocionalQueVale(produto.preco_venda, produto.preco_promocional);
  if (promo == null) return <>{precoTexto(produto)}</>;
  const de = (
    <s className="text-[var(--muted)]">
      <span className="sr-only">De </span>
      {fmt(Number(produto.preco_venda))}
    </s>
  );
  if (emLinha)
    return (
      <>
        {de} <span className="font-medium text-[var(--ink)]">por {fmt(promo)}</span>
      </>
    );
  return (
    <span className="inline-flex flex-col items-end leading-tight">
      {de}
      <span className="text-[12px] font-medium text-[var(--ink)]">por {fmt(promo)}</span>
    </span>
  );
}

function custoTexto(p: Produto): string {
  return p.preco_custo != null ? fmt(Number(p.preco_custo)) : "sem custo";
}

function FotoDoProduto({ produto, indice }: { produto: Produto; indice: number }) {
  if (produto.foto_url) {
    return (
      <img
        src={produto.foto_url}
        alt=""
        loading="lazy"
        decoding="async"
        className="h-10 w-10 shrink-0 rounded-lg object-cover"
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[16px] text-[var(--ink)]"
      style={{ background: AVATAR_BGS[indice % AVATAR_BGS.length] }}
    >
      {(produto.nome.charAt(0) || "?").toUpperCase()}
    </span>
  );
}

function NomeDoProduto({
  produto,
  mostrarTipo,
  idsSomenteLeitura,
  skusPorProduto,
}: { produto: Produto } & PropsLista) {
  const somenteLeitura = idsSomenteLeitura.has(produto.id);
  const skus = produto.controla_estoque ? skusPorProduto.get(produto.id) : undefined;
  const detalhe = somenteLeitura
    ? "somente leitura · acima da cota do plano Grátis"
    : mostrarTipo
      ? (TIPO_LABEL[produto.tipo] ?? produto.tipo)
      : null;
  return (
    <div className="min-w-0">
      <p
        className={`flex items-center gap-1.5 ${
          produto.arquivado ? "text-[var(--muted)]" : "text-[var(--ink)]"
        }`}
      >
        <span className="truncate" title={produto.nome}>
          {produto.nome}
        </span>
        {somenteLeitura && (
          <Lock size={13} className="shrink-0 text-[var(--muted)]" aria-hidden="true" />
        )}
      </p>
      {detalhe && <p className="text-[12px] text-[var(--muted)]">{detalhe}</p>}
      {skus && <LinhaEstoqueDoCard skus={skus} />}
    </div>
  );
}

/**
 * Número da posição, à esquerda da foto. Salva ao sair do campo ou no Enter;
 * Esc desfaz. Vazio = sem número (o produto vai pelo cadastro mais recente).
 */
function CampoOrdem({ produto, mudandoId, onOrdem }: { produto: Produto } & PropsLista) {
  const salvo = produto.catalogo_ordem != null ? String(produto.catalogo_ordem) : "";
  const [texto, setTexto] = useState(salvo);
  const [editando, setEditando] = useState(false);
  const valor = editando ? texto : salvo;
  const salvar = async () => {
    setEditando(false);
    if (texto.trim() === salvo) return;
    const ok = await onOrdem(produto, texto);
    if (!ok) setTexto(salvo);
  };
  return (
    <input
      type="text"
      inputMode="numeric"
      maxLength={4}
      value={valor}
      disabled={mudandoId === produto.id}
      aria-label={`Ordem de ${produto.nome}. Vazio deixa o produto pelo cadastro mais recente.`}
      onFocus={() => {
        setTexto(salvo);
        setEditando(true);
      }}
      onChange={(e) => setTexto(e.target.value.replace(/\D/g, ""))}
      onBlur={() => void salvar()}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") {
          setTexto(salvo);
          setEditando(false);
          e.currentTarget.blur();
        }
      }}
      className="h-11 w-12 shrink-0 rounded-lg border border-[var(--line)] bg-white px-1 text-center text-[14px] tabular-nums sm:h-8 sm:w-11 sm:text-[13px] text-[var(--ink)] placeholder:text-[var(--muted)] focus:border-[var(--secondary-text)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--secondary-text)] disabled:opacity-50"
    />
  );
}

/**
 * Lucro no preço que vale (com promoção, no promocional). Na tabela, empilhado:
 * o valor em R$ em cima e a porcentagem menor embaixo (pedido da Sil, 24/11/2026).
 */
function LucroDoProduto({ produto, empilhado = false }: { produto: Produto; empilhado?: boolean }) {
  const preco = precoQueVale(produto.preco_venda, produto.preco_promocional);
  const sobra = sobraDoProduto({
    precoVenda: preco,
    precoCusto: produto.preco_custo != null ? Number(produto.preco_custo) : null,
    breakdown: produto.calculadora_breakdown,
  });
  if (sobra == null) return <span className="text-[13px] text-[var(--muted)]">sem custo</span>;
  if (empilhado)
    return (
      <span
        className={`inline-flex flex-col items-end leading-tight ${sobra.prejuizo ? "text-[var(--danger)]" : "text-[var(--ink)]"}`}
      >
        <span>{sobra.prejuizo ? `prejuízo de ${fmt(-sobra.valor)}` : fmt(sobra.valor)}</span>
        {sobra.pctSobreCusto != null && (
          <span className={`text-[12px] ${sobra.prejuizo ? "" : "text-[var(--muted)]"}`}>
            {sobra.pctSobreCusto}% sobre o custo
          </span>
        )}
      </span>
    );
  return (
    <span className={sobra.prejuizo ? "text-[var(--danger)]" : "text-[var(--ink)]"}>
      {sobra.prejuizo
        ? `prejuízo de ${fmt(-sobra.valor)}`
        : sobra.pctSobreCusto != null
          ? `${fmt(sobra.valor)} · ${sobra.pctSobreCusto}% sobre o custo`
          : fmt(sobra.valor)}
    </span>
  );
}

type PropsChave = { produto: Produto; comRotulo?: boolean } & PropsLista;

function ChaveVitrine(props: PropsChave) {
  return (
    <ChaveDeLoja
      {...props}
      nome="Vitrine online"
      rotulo="Na Vitrine"
      ligada={!!props.produto.no_catalogo}
      onMudar={props.onVitrine}
    />
  );
}

function ChaveLoja(props: PropsChave) {
  return (
    <ChaveDeLoja
      {...props}
      nome="Loja da marca"
      rotulo="Na Loja da marca"
      ligada={!!props.produto.na_loja_marca}
      onMudar={props.onLoja}
    />
  );
}

/** Uma chave por loja (ONE-291): mexer numa não muda o produto na outra. */
function ChaveDeLoja({
  produto,
  mudandoId,
  comRotulo = false,
  nome,
  rotulo,
  ligada,
  onMudar,
}: {
  produto: Produto;
  mudandoId: string | null;
  comRotulo?: boolean;
  nome: string;
  rotulo: string;
  ligada: boolean;
  onMudar: (p: Produto, ligada: boolean) => void;
}) {
  const inativo = !!produto.arquivado;
  // Foto obrigatória (Sil, 24/11/2026): ligado e sem foto, não aparece na loja.
  const semFoto = ligada && !inativo && !produto.foto_url;
  return (
    <label
      className="inline-flex min-h-11 items-center gap-2 text-[13px] text-[var(--ink-soft)]"
      title={
        inativo
          ? `Produto inativo não aparece na ${nome}.`
          : semFoto
            ? "Sem foto, o produto não aparece na loja. Abra o produto e envie uma foto."
            : undefined
      }
    >
      <Switch
        checked={ligada && !inativo}
        disabled={inativo || mudandoId === produto.id}
        aria-busy={mudandoId === produto.id || undefined}
        onCheckedChange={(v) => onMudar(produto, v)}
        aria-label={comRotulo ? undefined : `Na ${nome}: ${produto.nome}`}
      />
      {comRotulo && rotulo}
      {semFoto && <span className="text-[12px] text-[var(--muted)]">sem foto</span>}
    </label>
  );
}

function ChaveAtivo({
  produto,
  mudandoId,
  onAtivo,
  comRotulo = false,
}: { produto: Produto; comRotulo?: boolean } & PropsLista) {
  const ativo = !produto.arquivado;
  return (
    <label className="inline-flex min-h-11 items-center gap-2 text-[13px] text-[var(--ink-soft)]">
      <Switch
        checked={ativo}
        disabled={mudandoId === produto.id}
        aria-busy={mudandoId === produto.id || undefined}
        onCheckedChange={(v) => onAtivo(produto, v)}
        aria-label={comRotulo ? undefined : `Ativo: ${produto.nome}`}
      />
      <span className={comRotulo ? "" : "sr-only sm:not-sr-only"}>
        {ativo ? "Ativo" : "Inativo"}
      </span>
    </label>
  );
}

function MenuDoProduto({
  produto,
  idsSomenteLeitura,
  onEditar,
  onRecalcular,
  onExcluir,
}: { produto: Produto } & PropsLista) {
  const somenteLeitura = idsSomenteLeitura.has(produto.id);
  return (
    <MenuOpcoes
      ariaLabel={`Ações de ${produto.nome}`}
      itens={[
        {
          label: "Editar",
          icone: Pencil,
          onClick: () => onEditar(produto),
          desabilitado: somenteLeitura,
        },
        {
          label: "Recalcular preço",
          icone: RefreshCw,
          onClick: () => onRecalcular(produto),
          desabilitado: somenteLeitura || !!produto.arquivado,
        },
        {
          label: "Excluir",
          icone: Trash2,
          onClick: () => onExcluir(produto),
          destrutivo: true,
        },
      ]}
    />
  );
}

function LinhaEstoqueDoCard({ skus }: { skus: SkuProduto[] }) {
  if (skus.length === 0) {
    return <p className="mt-1 text-[12px] text-[var(--muted)]">estoque ligado, sem quantidade</p>;
  }
  const total = skus.reduce((s, x) => s + x.saldo, 0);
  const baixos = skus.filter((s) =>
    estoqueBaixo({ saldo: s.saldo, estoqueMinimo: s.estoqueMinimo }),
  );
  const texto =
    skus.length > 1 ? `${total} no estoque em ${skus.length} variações` : `${total} no estoque`;
  return (
    <p className="mt-1 text-[12px] text-[var(--ink-soft)]">
      {texto}
      {baixos.length > 0 && (
        <span className="text-[var(--ink-soft)]">
          {" "}
          ·{" "}
          {skus.length > 1
            ? `${baixos.length} ${baixos.length === 1 ? "variação baixa" : "variações baixas"}`
            : "estoque baixo"}
        </span>
      )}
    </p>
  );
}

/* ============== Seleção e ações em massa ============== */

/** Caixa nativa (teclado e leitor de tela de graça); "parcial" é o traço de alguns marcados. */
function CaixaDeMarcar({
  marcada,
  parcial = false,
  onMudar,
  rotulo,
}: {
  marcada: boolean;
  parcial?: boolean;
  onMudar: () => void;
  rotulo?: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = parcial;
  }, [parcial]);
  return (
    <input
      ref={ref}
      type="checkbox"
      checked={marcada}
      onChange={onMudar}
      aria-label={rotulo}
      className="h-[18px] w-[18px] shrink-0 cursor-pointer accent-[var(--secondary-text)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--secondary-text)]"
    />
  );
}

function MarcarProduto({ produto, selecionados, onMarcar }: { produto: Produto } & PropsLista) {
  return (
    <label className="inline-flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center">
      <CaixaDeMarcar
        marcada={selecionados.has(produto.id)}
        onMudar={() => onMarcar(produto)}
        rotulo={`Marcar ${produto.nome}`}
      />
    </label>
  );
}

/**
 * Barra que aparece com algum produto marcado. Fica grudada embaixo da tela
 * enquanto a lista rola, pra ação estar à mão no fim de uma lista longa. O
 * botão que não mudaria ninguém (ativar quem já está ativo) fica desligado.
 */
function BarraDaSelecao({
  marcados,
  mostrarVitrine,
  mostrarLoja,
  ocupado,
  onAcao,
  onGerarCodigos,
  onExcluir,
  onDesmarcar,
}: {
  marcados: Produto[];
  mostrarVitrine: boolean;
  mostrarLoja: boolean;
  ocupado: boolean;
  onAcao: (acao: AcaoEmMassa) => void;
  onGerarCodigos: () => void;
  onExcluir: () => void;
  onDesmarcar: () => void;
}) {
  const n = marcados.length;
  const botao = (acao: AcaoEmMassa, rotulo: string) => {
    const alvos = alvosDaAcao(marcados, acao).length;
    return (
      <button
        type="button"
        onClick={() => onAcao(acao)}
        disabled={ocupado || alvos === 0}
        className={`${BTN_MIUDO_ACAO} bg-white`}
      >
        {rotulo}
        {alvos > 0 && alvos < n && (
          <span className="tabular-nums text-[var(--muted)]">{alvos}</span>
        )}
      </button>
    );
  };
  return (
    <div
      role="region"
      aria-label="Ações dos produtos marcados"
      className="sticky bottom-4 z-10 mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-[var(--ink)] bg-white p-3"
    >
      <p className="mr-2 text-[14px] text-[var(--ink)]" role="status" aria-live="polite">
        {contaProdutos(n)} {n === 1 ? "marcado" : "marcados"}
      </p>
      {botao("ativar", "Ativar")}
      {botao("inativar", "Inativar")}
      {mostrarVitrine && botao("vitrine_ligar", "Pôr na Vitrine")}
      {mostrarVitrine && botao("vitrine_desligar", "Tirar da Vitrine")}
      {mostrarLoja && botao("loja_ligar", "Pôr na Loja da marca")}
      {mostrarLoja && botao("loja_desligar", "Tirar da Loja da marca")}
      <button
        type="button"
        onClick={onGerarCodigos}
        disabled={ocupado}
        className={`${BTN_MIUDO_ACAO} bg-white`}
      >
        Gerar SKU e EAN
      </button>
      <button
        type="button"
        onClick={onExcluir}
        disabled={ocupado}
        className={`${BTN_MIUDO_ACAO} !border-[var(--danger)] bg-white !text-[var(--danger)] hover:!bg-[var(--danger-soft)]`}
      >
        <Trash2 size={14} aria-hidden="true" />
        Excluir
      </button>
      <button
        type="button"
        onClick={onDesmarcar}
        disabled={ocupado}
        className="ml-auto min-h-11 px-2 text-[13px] text-[var(--secondary-text)] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--secondary-text)] disabled:opacity-60"
      >
        Desmarcar
      </button>
    </div>
  );
}

/** Os nomes no aviso: até 5 por extenso, o resto vira "e mais N". */
function NomesNaConfirmacao({ produtos }: { produtos: Produto[] }) {
  const mostrar = produtos.slice(0, 5);
  const resto = produtos.length - mostrar.length;
  return (
    <span className="mt-2 block text-[13px] text-[var(--ink)]">
      {mostrar.map((p) => `"${p.nome}"`).join(", ")}
      {resto > 0 && ` e mais ${contaProdutos(resto)}`}.
    </span>
  );
}

function ConfirmacaoEmMassa({
  confirmacao,
  onFechar,
  onExcluir,
  onInativar,
}: {
  confirmacao: { tipo: "excluir" | "inativar"; produtos: Produto[] } | null;
  onFechar: () => void;
  onExcluir: (lista: Produto[]) => Promise<void>;
  onInativar: (lista: Produto[]) => Promise<void>;
}) {
  const lista = confirmacao?.produtos ?? [];
  const n = lista.length;
  const um = n === 1;
  if (confirmacao?.tipo === "inativar") {
    return (
      <ConfirmarAcao
        open
        onOpenChange={(aberto) => !aberto && onFechar()}
        titulo={`Inativar ${contaProdutos(n)}?`}
        descricao={
          <>
            {um ? "Ele sai" : "Eles saem"} da Vitrine e das telas de venda, com tudo guardado. Dá
            pra trazer de volta no filtro "Inativos", com "Ativar" ou com a chave "Ativo".
            <NomesNaConfirmacao produtos={lista} />
          </>
        }
        textoConfirmar={um ? "Inativar produto" : `Inativar ${contaProdutos(n)}`}
        textoCarregando="Inativando…"
        onConfirmar={() => onInativar(lista)}
      />
    );
  }
  return (
    <ConfirmarAcao
      open={confirmacao?.tipo === "excluir"}
      onOpenChange={(aberto) => !aberto && onFechar()}
      titulo={um ? `Excluir "${lista[0]?.nome ?? ""}"?` : `Excluir ${contaProdutos(n)}?`}
      descricao={
        <>
          <strong className="font-semibold text-[var(--ink)]">
            A exclusão não pode ser desfeita.
          </strong>{" "}
          {um ? "O produto sai" : "Os produtos saem"} do catálogo, da Vitrine e do estoque, junto
          com fotos, variações e receita. As vendas e os pedidos que já{" "}
          {um ? "têm ele" : "têm eles"} continuam no histórico, com o nome. Pra só tirar de
          circulação e poder trazer de volta, use "Inativar".
          {!um && <NomesNaConfirmacao produtos={lista} />}
        </>
      }
      textoConfirmar={um ? "Excluir produto" : `Excluir ${contaProdutos(n)}`}
      textoCarregando="Excluindo…"
      destrutivo
      onConfirmar={() => onExcluir(lista)}
    />
  );
}
