import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { PaginaLogada } from "@/components/layout/PaginaLogada";
import { LinkInterno } from "@/components/ui/LinkInterno";
import { emLotes } from "@/lib/canalLotes";
import type { LinhaPrevia, OpcaoSku, ResultadoSalvar } from "@/lib/canalVinculos.server";
import { BTN_ACAO, BTN_ACAO_CONTORNO } from "@/lib/botoes";
import { toastErro, toastSucesso } from "@/lib/toast";

// Prévia de ligar anúncios de um canal aos produtos da Pólia (wireframe 6.3 dos
// planos da Fase 3a e da 3c). Nada é ligado sem ela clicar em Salvar. A tela é
// a mesma para todo canal; cada rota passa o nome e as funções do seu.

type ResultadoListar =
  | { ok: false; error: string }
  | {
      ok: true;
      linhas: LinhaPrevia[];
      skus: OpcaoSku[];
      produtosSemEstoque: { produtoId: string; nome: string }[];
      incompleto: boolean;
    };

type ItemSalvar = {
  produtoExternoId: string;
  skuExternoId: string;
  destino: string;
  titulo: string;
  variacao: string | null;
  codigo: string | null;
  preco: number | null;
  quantidade: number;
};

export interface LigarAnunciosCanalProps {
  /** "TikTok Shop", "Mercado Livre": eyebrow e mensagens. */
  nomeCanal: string;
  /** "TikTok", "Mercado Livre": como o canal aparece no meio da frase. */
  nomeCurto: string;
  /** "a" para a Shopee ("anúncios da Shopee"). Sem ele, "o". */
  artigo?: "o" | "a";
  chaveAnuncios: string;
  chaveStatus: string;
  listar: () => Promise<ResultadoListar>;
  salvar: (opts: { data: { itens: ItemSalvar[] } }) => Promise<ResultadoSalvar>;
  /** Busca foto, descrição e medidas de um produto recém-criado, se o canal tiver. */
  completar?: (opts: { data: { produtoId: string } }) => Promise<{ ok: boolean }>;
  /** O preço do produto novo é guardado sem o acréscimo que ela configurou para o canal. */
  descontaAcrescimo?: boolean;
}

const ESCOLHER = "";
const SELECT =
  "min-h-11 w-full rounded-lg border border-[var(--line)] bg-white px-3 text-[14px] text-[var(--ink)] focus:border-[var(--secondary-text)] focus:outline-none";

function destinoInicial(l: LinhaPrevia): string {
  if (l.skuIdAtual) return `sku:${l.skuIdAtual}`;
  if (l.sugestao) return l.sugestao.destino;
  return ESCOLHER;
}

function etiqueta(l: LinhaPrevia, destino: string): string {
  if (l.skuIdAtual && destino === `sku:${l.skuIdAtual}`) return "já ligado";
  if (l.sugestao && destino === l.sugestao.destino)
    return l.sugestao.motivo === "codigo" ? "pelo código" : "pelo nome";
  if (destino === "novo") return "produto novo";
  if (destino === "nenhum") return "não liga";
  if (destino === ESCOLHER) return "sem par";
  return "escolhido";
}

const moeda = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export function LigarAnunciosCanal({
  nomeCanal,
  nomeCurto,
  artigo = "o",
  chaveAnuncios,
  chaveStatus,
  listar,
  salvar: salvarFn,
  completar,
  descontaAcrescimo,
}: LigarAnunciosCanalProps) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const consulta = useQuery({
    queryKey: [chaveAnuncios],
    queryFn: () => listar(),
    staleTime: 0,
    // A prévia é de uma conta só: não fica guardada depois de sair da tela.
    gcTime: 0,
  });
  const dados = consulta.data?.ok ? consulta.data : null;
  const [destinos, setDestinos] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!dados) return;
    setDestinos(Object.fromEntries(dados.linhas.map((l) => [l.skuExternoId, destinoInicial(l)])));
  }, [dados]);

  const aSalvar = useMemo(
    () =>
      (dados?.linhas ?? []).filter((l) => {
        const d = destinos[l.skuExternoId] ?? ESCOLHER;
        if (d === ESCOLHER) return false;
        if (d === "nenhum") return !!l.skuIdAtual;
        return d !== `sku:${l.skuIdAtual}`;
      }),
    [dados, destinos],
  );
  const ligacoes = aSalvar.filter((l) => destinos[l.skuExternoId] !== "nenhum").length;
  const semPar = (dados?.linhas ?? []).filter(
    (l) => (destinos[l.skuExternoId] ?? ESCOLHER) === ESCOLHER,
  );
  const [andamento, setAndamento] = useState("");
  const temEstoqueDoCanal = (dados?.linhas ?? []).some((l) => l.estoqueDoCanal);

  const salvar = useMutation({
    mutationFn: async () => {
      const itens = aSalvar.map((l) => ({
        produtoExternoId: l.produtoExternoId,
        skuExternoId: l.skuExternoId,
        destino: destinos[l.skuExternoId],
        titulo: l.titulo,
        variacao: l.variacao,
        codigo: l.codigo,
        preco: l.preco,
        quantidade: l.quantidade,
      }));
      const total = { ligados: 0, criados: 0, avisos: [] as string[], incompletos: 0 };
      const criados: string[] = [];
      let erro: string | null = null;
      let feitos = 0;
      for (const lote of emLotes(itens)) {
        setAndamento(`Salvando ${feitos} de ${itens.length}...`);
        // Erro no meio não apaga o que já entrou: para, conta o que foi e avisa.
        const r = await salvarFn({ data: { itens: lote } }).catch(() => null);
        if (r) {
          total.ligados += r.ligados;
          total.criados += r.criados;
          total.avisos.push(...r.avisos);
          criados.push(...r.produtosCriados);
        }
        if (!r?.ok) {
          erro = r?.error ?? "A Pólia One não conseguiu salvar as ligações. Tenta de novo.";
          break;
        }
        feitos += lote.length;
      }
      if (completar)
        for (const [n, produtoId] of criados.entries()) {
          setAndamento(`Trazendo fotos e descrição: ${n + 1} de ${criados.length}...`);
          const r = await completar({ data: { produtoId } }).catch(() => null);
          if (!r?.ok) total.incompletos++;
        }
      return { ...total, erro };
    },
    onSettled: () => setAndamento(""),
    onSuccess: (res) => {
      for (const aviso of [...new Set(res.avisos)]) toastErro(aviso);
      if (res.incompletos)
        toastErro(
          `${res.incompletos} ${res.incompletos === 1 ? "produto veio" : "produtos vieram"} sem alguma foto ou descrição. Confere no cadastro.`,
        );
      if (res.erro) {
        toastErro(res.erro);
        if (res.ligados || res.criados) qc.invalidateQueries({ queryKey: [chaveStatus] });
        qc.invalidateQueries({ queryKey: [chaveAnuncios] });
        return;
      }
      const partes = [
        `${res.ligados} ${res.ligados === 1 ? "anúncio ligado" : "anúncios ligados"}`,
      ];
      if (res.criados)
        partes.push(`${res.criados} ${res.criados === 1 ? "produto criado" : "produtos criados"}`);
      if (res.ligados || !res.avisos.length) toastSucesso(`${partes.join(", ")}.`);
      qc.invalidateQueries({ queryKey: [chaveStatus] });
      qc.invalidateQueries({ queryKey: [chaveAnuncios] });
      // Com aviso, ela ainda tem o que resolver nesta lista.
      if (!res.avisos.length) navigate({ to: "/produtos/anuncios" });
    },
    onError: () => toastErro("A Pólia One não conseguiu salvar as ligações. Tenta de novo."),
  });

  const voltar = (
    <LinkInterno href="/produtos/anuncios" className={BTN_ACAO_CONTORNO}>
      Voltar para Marketplaces
    </LinkInterno>
  );

  return (
    <PaginaLogada
      titulo={`Ligar anúncios d${artigo} ${nomeCurto} aos produtos da Pólia`}
      eyebrow={nomeCanal}
      subtitulo="A Pólia sugeriu pelo código (SKU) e depois pelo nome. Confere antes de salvar: os pedidos só baixam o estoque de anúncio ligado."
      largura="larga"
    >
      {consulta.isLoading && (
        <p
          className="font-sans text-[var(--ink-soft)] text-[14px]"
          role="status"
          aria-live="polite"
        >
          Buscando os anúncios da loja...
        </p>
      )}

      {consulta.data && !consulta.data.ok && (
        <div className="space-y-4" role="alert">
          <p className="font-sans text-[var(--danger)] text-[14px]">{consulta.data.error}</p>
          <div className="flex flex-wrap gap-3">
            <button type="button" className={BTN_ACAO} onClick={() => consulta.refetch()}>
              Tentar de novo
            </button>
            {voltar}
          </div>
        </div>
      )}
      {consulta.isError && (
        <div className="space-y-4" role="alert">
          <p className="font-sans text-[var(--danger)] text-[14px]">
            A Pólia One não conseguiu buscar os anúncios agora.
          </p>
          <button type="button" className={BTN_ACAO} onClick={() => consulta.refetch()}>
            Tentar de novo
          </button>
        </div>
      )}

      {dados && dados.linhas.length === 0 && (
        <div className="space-y-4">
          <p className="font-sans text-[var(--ink-soft)] text-[14px]">
            A loja não tem anúncios ativos n{artigo} {nomeCanal}. Quando tiver, eles aparecem aqui.
          </p>
          {voltar}
        </div>
      )}

      {dados && dados.linhas.length > 0 && (
        <>
          {dados.incompleto && (
            <p className="font-sans text-[var(--ink-soft)] text-[13px] mb-4">
              A loja tem mais de 500 anúncios: aparecem os 500 primeiros.
            </p>
          )}
          {semPar.length > 0 && (
            <div className="mb-4 rounded-xl border border-[var(--line)] bg-[var(--surface)] p-4">
              <p className="font-sans text-[13px] text-[var(--ink-soft)]">
                {semPar.length === 1
                  ? "1 anúncio está sem par na Pólia."
                  : `${semPar.length} anúncios estão sem par na Pólia.`}{" "}
                Se o produto já está no cadastro com outro nome, escolha ele na lista antes, pra não
                duplicar.
              </p>
              <button
                type="button"
                className={`${BTN_ACAO_CONTORNO} mt-3`}
                disabled={salvar.isPending}
                onClick={() =>
                  setDestinos((d) => ({
                    ...d,
                    ...Object.fromEntries(semPar.map((l) => [l.skuExternoId, "novo"])),
                  }))
                }
              >
                Marcar os sem par como produto novo
              </button>
            </div>
          )}
          <div className="border border-[var(--line)] rounded-xl divide-y divide-[var(--line)] bg-white">
            <div className="hidden md:grid md:grid-cols-[1fr_1fr_120px] gap-4 px-4 py-3 font-sans text-[12px] font-medium text-[var(--muted)]">
              <span>
                Anúncio n{artigo} {nomeCurto}
              </span>
              <span>Produto na Pólia</span>
              <span />
            </div>
            {dados.linhas.map((l) => {
              const destino = destinos[l.skuExternoId] ?? ESCOLHER;
              const idSelect = `destino-${l.skuExternoId}`;
              return (
                <div
                  key={l.skuExternoId}
                  className="grid gap-3 px-4 py-4 md:grid-cols-[1fr_1fr_120px] md:items-center md:gap-4"
                >
                  <div>
                    <p className="font-sans text-[14px] text-[var(--ink)]">
                      {l.titulo}
                      {l.variacao ? ` · ${l.variacao}` : ""}
                    </p>
                    <p className="font-sans text-[12px] text-[var(--muted)]">
                      {[
                        l.codigo ? `código ${l.codigo}` : "sem código",
                        l.preco != null ? moeda(l.preco) : null,
                        l.estoqueDoCanal
                          ? `${l.quantidade} no Full`
                          : `${l.quantidade} em estoque n${artigo} ${nomeCurto}`,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                  <div>
                    <label htmlFor={idSelect} className="sr-only">
                      Produto da Pólia para {l.titulo}
                      {l.variacao ? ` ${l.variacao}` : ""}
                    </label>
                    <select
                      id={idSelect}
                      className={SELECT}
                      value={destino}
                      disabled={salvar.isPending}
                      onChange={(e) =>
                        setDestinos((d) => ({ ...d, [l.skuExternoId]: e.target.value }))
                      }
                    >
                      <option value={ESCOLHER}>Escolher...</option>
                      <option value="novo">Criar produto novo na Pólia</option>
                      <option value="nenhum">Não ligar</option>
                      {dados.skus.length > 0 && (
                        <optgroup label="Produtos e variações da Pólia">
                          {dados.skus.map((s) => (
                            <option key={s.skuId} value={`sku:${s.skuId}`}>
                              {s.rotulo}
                            </option>
                          ))}
                        </optgroup>
                      )}
                      {dados.produtosSemEstoque.length > 0 && (
                        <optgroup label="Produtos sem estoque ligado (liga ao salvar)">
                          {dados.produtosSemEstoque.map((p) => (
                            <option key={p.produtoId} value={`produto:${p.produtoId}`}>
                              {p.nome}
                            </option>
                          ))}
                        </optgroup>
                      )}
                    </select>
                  </div>
                  <span className="font-sans text-[12px] text-[var(--ink-soft)]">
                    {etiqueta(l, destino)}
                    {l.estoqueDoCanal ? " · Full" : ""}
                  </span>
                </div>
              );
            })}
          </div>
          <p className="font-sans text-[12px] text-[var(--muted)] mt-3">
            Criar produto novo usa o nome, o preço e a quantidade que estão n{artigo} {nomeCurto}
            {completar
              ? ", e traz fotos, descrição e medidas da embalagem quando o anúncio tem"
              : ""}
            .{descontaAcrescimo && " O preço entra sem o acréscimo do canal."} Produto sem estoque
            ligado passa a controlar estoque e começa com a quantidade do anúncio.
          </p>
          {temEstoqueDoCanal && (
            <p className="font-sans text-[12px] text-[var(--muted)] mt-2">
              Anúncio no Full: a venda entra na Pólia e baixa o estoque daqui, mas a quantidade no
              galpão do Mercado Livre quem cuida é o próprio Mercado Livre.
            </p>
          )}
          <div className="flex flex-wrap gap-3 mt-6">
            <button
              type="button"
              className={BTN_ACAO}
              disabled={aSalvar.length === 0 || salvar.isPending}
              onClick={() => salvar.mutate()}
            >
              {salvar.isPending
                ? andamento || "Salvando..."
                : ligacoes > 0
                  ? `Salvar ${ligacoes} ${ligacoes === 1 ? "ligação" : "ligações"}`
                  : "Salvar"}
            </button>
            {voltar}
          </div>
        </>
      )}
    </PaginaLogada>
  );
}
