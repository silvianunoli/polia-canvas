import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { AtualizarNoTiktok } from "./AtualizarNoTiktok";
import { PaginaLogada } from "@/components/layout/PaginaLogada";
import { LinkInterno } from "@/components/ui/LinkInterno";
import { BTN_ACAO, BTN_ACAO_CONTORNO } from "@/lib/botoes";
import { numeroDigitado as numero } from "@/lib/numeroDigitado";
import {
  buscarCategoriasTiktok,
  enviarRascunhoTiktok,
  fichaDaCategoriaTiktok,
  ligarPendentesTiktok,
  listarProdutosParaAnunciar,
  prepararRascunhoTiktok,
  situacaoDosAnunciosTiktok,
  type ProdutoParaAnunciar,
  type RascunhoPreparado,
} from "@/lib/tiktokShopPublicar.functions";
import {
  LIMITES_TIKTOK,
  atributosSemResposta,
  problemasDoRascunho,
  type AtributoCategoria,
  type RespostaAtributo,
} from "@/lib/tiktokShopPublicar";
import type { CategoriaSugerida } from "@/lib/tiktokShopApi";
import { faltamNoFiscal, linhasDoFiscal, type DadosFiscais } from "@/lib/dadosFiscais";
import { taxaTiktokDoItem } from "../../../supabase/functions/_shared/taxaTiktokShop.ts";

// Tela "Anunciar no TikTok" (Fase 7, VND-09): escolhe o produto, revisa e envia
// como rascunho. Publicar continua sendo dela, na Central do Vendedor.

export const CAMPO =
  "min-h-11 w-full rounded-lg border border-[var(--line)] bg-white px-3 text-[14px] text-[var(--ink)] focus:border-[var(--secondary-text)] focus:outline-none disabled:opacity-60";
export const ROTULO = "mb-1 block font-sans text-[13px] font-medium text-[var(--ink)]";
export const NOTA = "font-sans text-[12px] text-[var(--muted)]";

const moeda = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const texto = (v: number | undefined) => (v == null ? "" : String(v).replace(".", ","));

export function AnunciarNoTiktok() {
  const [produtoId, setProdutoId] = useState<string | null>(null);
  const [atualizando, setAtualizando] = useState<string | null>(null);
  const lista = useQuery({
    queryKey: ["tiktok-anunciar-produtos"],
    queryFn: () => listarProdutosParaAnunciar(),
    staleTime: 0,
    gcTime: 0,
  });

  return (
    <PaginaLogada
      titulo="Anunciar no TikTok"
      eyebrow="TikTok Shop"
      subtitulo="A Pólia envia o produto como rascunho. Nada vai a público: a publicação é feita por você na Central do Vendedor do TikTok."
      largura="larga"
    >
      {lista.isLoading && (
        <p role="status" className="font-sans text-[14px] text-[var(--ink-soft)]">
          Buscando os produtos...
        </p>
      )}
      {(lista.isError || (lista.data && !lista.data.ok)) && (
        <div role="alert" className="space-y-4">
          <p className="font-sans text-[14px] text-[var(--danger)]">
            {lista.data && !lista.data.ok
              ? lista.data.error
              : "A Pólia One não conseguiu buscar os produtos agora."}
          </p>
          <div className="flex flex-wrap gap-3">
            <button type="button" className={BTN_ACAO} onClick={() => lista.refetch()}>
              Tentar de novo
            </button>
            <LinkInterno href="/produtos/anuncios" className={BTN_ACAO_CONTORNO}>
              Voltar para Marketplaces
            </LinkInterno>
          </div>
        </div>
      )}
      {lista.data?.ok &&
        (atualizando ? (
          <AtualizarNoTiktok
            key={atualizando}
            produtoId={atualizando}
            voltar={() => {
              setAtualizando(null);
              lista.refetch();
            }}
          />
        ) : produtoId ? (
          <Revisao key={produtoId} produtoId={produtoId} voltar={() => setProdutoId(null)} />
        ) : (
          <Escolha
            produtos={lista.data.produtos}
            escolher={setProdutoId}
            atualizar={setAtualizando}
            recarregar={() => lista.refetch()}
          />
        ))}
    </PaginaLogada>
  );
}

/** Anúncios enviados sem ligação: um clique liga, para o pedido achar o produto. */
function LigarPendentes({ quantos, recarregar }: { quantos: number; recarregar: () => void }) {
  const ligar = useMutation({
    // Em lotes, porque o servidor limita as chamadas de cada pedido.
    mutationFn: async () => {
      let ligados = 0;
      let semLigar = 0;
      for (;;) {
        const r = await ligarPendentesTiktok({ data: { pular: semLigar } });
        if (!r.ok) return r;
        ligados += r.ligados;
        semLigar += r.tentados - r.ligados;
        if (!r.restam || !r.tentados) return { ok: true as const, ligados, faltam: semLigar };
      }
    },
    onSettled: () => recarregar(),
  });
  const feito = ligar.data?.ok ? ligar.data : null;
  const erro = ligar.isError
    ? "A Pólia One não conseguiu ligar os anúncios agora."
    : ligar.data && !ligar.data.ok
      ? ligar.data.error
      : null;
  if (!quantos && !feito) return null;
  return (
    <div className="space-y-3 rounded-xl border border-[var(--line)] bg-white p-4">
      {feito && (
        <p role="status" className="font-sans text-[14px] text-[var(--ink)]">
          {feito.ligados === 1 ? "1 anúncio ligado." : `${feito.ligados} anúncios ligados.`}
          {feito.faltam > 0 &&
            ` ${feito.faltam} sem ligar: confira em Ligar anúncios, na integração do TikTok Shop.`}
        </p>
      )}
      {!!quantos && (
        <>
          <p className="font-sans text-[14px] text-[var(--ink)]">
            {quantos === 1
              ? "1 anúncio enviado está sem ligação com o produto."
              : `${quantos} anúncios enviados estão sem ligação com o produto.`}{" "}
            Sem a ligação, o pedido chega sem produto.
          </p>
          <button
            type="button"
            className={BTN_ACAO}
            disabled={ligar.isPending}
            onClick={() => ligar.mutate()}
          >
            {ligar.isPending ? "Ligando..." : "Ligar ao produto"}
          </button>
        </>
      )}
      {erro && (
        <p role="alert" className="font-sans text-[14px] text-[var(--danger)]">
          {erro}
        </p>
      )}
    </div>
  );
}

function Escolha({
  produtos,
  escolher,
  atualizar,
  recarregar,
}: {
  produtos: ProdutoParaAnunciar[];
  escolher: (id: string) => void;
  atualizar: (id: string) => void;
  recarregar: () => void;
}) {
  const [busca, setBusca] = useState("");
  const situacoes = useQuery({
    queryKey: ["tiktok-anunciar-situacoes"],
    queryFn: () => situacaoDosAnunciosTiktok(),
    enabled: produtos.some((p) => p.ligado),
    staleTime: 0,
    gcTime: 0,
  });
  const termo = busca.trim().toLocaleLowerCase("pt-BR");
  const visiveis = produtos.filter((p) => p.nome.toLocaleLowerCase("pt-BR").includes(termo));
  if (!produtos.length)
    return (
      <p className="font-sans text-[14px] text-[var(--ink-soft)]">
        Ainda não há produto cadastrado. Cadastre um em Produtos e volte aqui.
      </p>
    );
  return (
    <div className="space-y-3">
      <div>
        <label htmlFor="busca-produto" className={ROTULO}>
          Qual produto vai para o TikTok?
        </label>
        <input
          id="busca-produto"
          type="search"
          className={CAMPO}
          placeholder="Buscar pelo nome"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
        />
      </div>
      <LigarPendentes
        quantos={produtos.filter((p) => p.semLigacao).length}
        recarregar={recarregar}
      />
      {!visiveis.length && (
        <p className="font-sans text-[14px] text-[var(--ink-soft)]">
          Nenhum produto com esse nome.
        </p>
      )}
      <ul className="divide-y divide-[var(--line)] rounded-xl border border-[var(--line)] bg-white">
        {visiveis.map((p) => {
          const situacao = p.ligado ? situacoes.data?.[p.id] : undefined;
          const motivo = p.ligado
            ? (situacao?.rotulo ?? "já tem anúncio no TikTok")
            : p.fotos === 0
              ? "sem foto"
              : `${p.fotos} ${p.fotos === 1 ? "foto" : "fotos"}`;
          return (
            <li key={p.id} className="flex items-center justify-between gap-3 px-4 py-3">
              <div>
                <p className="font-sans text-[14px] text-[var(--ink)]">{p.nome}</p>
                <p className={NOTA}>{motivo}</p>
                {situacao?.motivo && (
                  <p className="font-sans text-[12px] text-[var(--danger)]">{situacao.motivo}</p>
                )}
              </div>
              <button
                type="button"
                className={BTN_ACAO_CONTORNO}
                disabled={!p.ligado && p.fotos === 0}
                onClick={() => (p.ligado ? atualizar(p.id) : escolher(p.id))}
                aria-label={`${p.ligado ? "Atualizar" : "Revisar"} o anúncio de ${p.nome}`}
              >
                {p.ligado ? "Atualizar anúncio" : "Revisar"}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Revisao({ produtoId, voltar }: { produtoId: string; voltar: () => void }) {
  const inicial = useQuery({
    queryKey: ["tiktok-anunciar-rascunho", produtoId],
    queryFn: () => prepararRascunhoTiktok({ data: { produtoId } }),
    staleTime: Infinity,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });

  if (inicial.isLoading)
    return (
      <p role="status" className="font-sans text-[14px] text-[var(--ink-soft)]">
        Montando o anúncio e pedindo a categoria ao TikTok...
      </p>
    );
  if (!inicial.data?.ok)
    return (
      <div role="alert" className="space-y-4">
        <p className="font-sans text-[14px] text-[var(--danger)]">
          {inicial.data && !inicial.data.ok
            ? inicial.data.error
            : "A Pólia One não conseguiu montar o anúncio agora."}
        </p>
        <div className="flex flex-wrap gap-3">
          <button type="button" className={BTN_ACAO} onClick={() => inicial.refetch()}>
            Tentar de novo
          </button>
          <button type="button" className={BTN_ACAO_CONTORNO} onClick={voltar}>
            Escolher outro produto
          </button>
        </div>
      </div>
    );
  return <Formulario produtoId={produtoId} inicial={inicial.data.rascunho} voltar={voltar} />;
}

function Formulario({
  produtoId,
  inicial,
  voltar,
}: {
  produtoId: string;
  inicial: RascunhoPreparado;
  voltar: () => void;
}) {
  const [chave] = useState(() => crypto.randomUUID());
  const [titulo, setTitulo] = useState(inicial.titulo);
  const [descricao, setDescricao] = useState(inicial.descricao);
  const [categoria, setCategoria] = useState(inicial.categoria);
  const [atributos, setAtributos] = useState(inicial.atributos);
  const [respostas, setRespostas] = useState<RespostaAtributo[]>(inicial.sugeridas);
  const [pacote, setPacote] = useState({
    pesoKg: texto(inicial.pacote.pesoKg),
    alturaCm: texto(inicial.pacote.alturaCm),
    larguraCm: texto(inicial.pacote.larguraCm),
    comprimentoCm: texto(inicial.pacote.comprimentoCm),
  });
  const [itens, setItens] = useState(
    inicial.itens.map((i) => ({
      ...i,
      precoTexto: i.preco ? i.preco.toFixed(2).replace(".", ",") : "",
      quantidadeTexto: String(i.quantidade),
    })),
  );
  const [tentou, setTentou] = useState(false);

  const valores = {
    pacote: {
      pesoKg: numero(pacote.pesoKg),
      alturaCm: numero(pacote.alturaCm),
      larguraCm: numero(pacote.larguraCm),
      comprimentoCm: numero(pacote.comprimentoCm),
    },
    itens: itens.map((i) => ({
      skuId: i.skuId,
      codigo: i.codigo,
      variacao: i.variacao,
      preco: numero(i.precoTexto),
      quantidade: numero(i.quantidadeTexto),
    })),
  };
  const faltas = problemasDoRascunho({
    titulo,
    descricao,
    categoriaId: categoria?.id ?? null,
    fotos: inicial.fotos.length,
    ...valores,
  });
  const ficha = atributosSemResposta(atributos, respostas);
  if (ficha.length) faltas.push(`Preencha na ficha: ${ficha.join(", ")}.`);

  const sugerir = useMutation({
    mutationFn: () => prepararRascunhoTiktok({ data: { produtoId, titulo, descricao } }),
    onSuccess: (r) => {
      if (!r.ok) return;
      setCategoria(r.rascunho.categoria);
      setAtributos(r.rascunho.atributos);
      setRespostas(r.rascunho.sugeridas);
    },
  });

  const enviar = useMutation({
    mutationFn: () =>
      enviarRascunhoTiktok({
        data: {
          produtoId,
          titulo,
          descricao,
          categoriaId: categoria!.id,
          categoriaNome: categoria!.nome.slice(0, 300),
          pacote: valores.pacote,
          itens: valores.itens.map(({ skuId, preco, quantidade }) => ({
            skuId,
            preco,
            quantidade,
          })),
          atributos: respostas,
          chave,
        },
      }),
  });
  const erroEnvio = enviar.isError
    ? "A Pólia One não conseguiu enviar agora. Tenta de novo."
    : enviar.data && !enviar.data.ok
      ? enviar.data.error
      : null;

  const responder = (r: RespostaAtributo) =>
    setRespostas((atual) => [...atual.filter((x) => x.id !== r.id), r]);

  if (enviar.data?.ok)
    return (
      <div className="space-y-4" role="status">
        <p className="font-cabinet text-[20px] text-[var(--ink)]">Rascunho criado no TikTok</p>
        <p className="font-sans text-[14px] text-[var(--ink-soft)]">
          Confira em Produtos, na Central do Vendedor, e publique por lá quando estiver do jeito
          certo.{" "}
          {enviar.data.ligado
            ? "O anúncio já está ligado ao produto da Pólia: o pedido vai baixar o estoque certo."
            : "Depois de publicado, ligue o anúncio em Ligar anúncios para o pedido baixar o estoque."}
        </p>
        <FiscalParaColar produtoId={produtoId} fiscal={inicial.fiscal} />
        <div className="flex flex-wrap gap-3">
          <a
            href="https://seller-br.tiktok.com/product/manage"
            target="_blank"
            rel="noopener noreferrer"
            className={BTN_ACAO}
          >
            Abrir a Central do Vendedor<span className="sr-only"> (abre em outra aba)</span>
          </a>
          <button type="button" className={BTN_ACAO_CONTORNO} onClick={voltar}>
            Anunciar outro produto
          </button>
        </div>
      </div>
    );

  const ocupado = enviar.isPending;
  return (
    <form
      className="space-y-6"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        setTentou(true);
        if (!faltas.length) enviar.mutate();
      }}
    >
      <FiscalParaColar produtoId={produtoId} fiscal={inicial.fiscal} />
      <fieldset disabled={ocupado} className="space-y-6">
        <div>
          <p className={ROTULO}>Fotos ({inicial.fotos.length})</p>
          <ul className="flex flex-wrap gap-2">
            {inicial.fotos.map((f, n) => (
              <li key={f}>
                <img
                  src={f}
                  alt={n === 0 ? "Foto de capa" : `Foto ${n + 1}`}
                  className="h-20 w-20 rounded-lg border border-[var(--line)] object-cover"
                />
              </li>
            ))}
          </ul>
          <p className={`${NOTA} mt-1`}>
            A primeira é a capa. O TikTok pede pelo menos {LIMITES_TIKTOK.fotoLadoMin} pixels de
            lado e foto do produto de verdade. Para trocar, mude as fotos no cadastro.
          </p>
        </div>

        <div>
          <label htmlFor="titulo" className={ROTULO}>
            Título
          </label>
          <input
            id="titulo"
            className={CAMPO}
            maxLength={LIMITES_TIKTOK.tituloMax}
            value={titulo}
            onChange={(e) => setTitulo(e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="descricao" className={ROTULO}>
            Descrição
          </label>
          <textarea
            id="descricao"
            rows={6}
            className={`${CAMPO} py-2`}
            value={descricao}
            onChange={(e) => setDescricao(e.target.value)}
          />
          {!inicial.descricao.trim() && (
            <p className={`${NOTA} mt-1`}>
              Este produto está sem descrição no cadastro. O que for escrito aqui vai para o TikTok
              e fica guardado no produto quando o rascunho for enviado.
            </p>
          )}
        </div>

        <div>
          <p className={ROTULO}>Categoria no TikTok</p>
          <p className="font-sans text-[14px] text-[var(--ink)]">
            {categoria?.nome ?? "O TikTok não sugeriu categoria. Procure abaixo."}
          </p>
          <button
            type="button"
            className={`${BTN_ACAO_CONTORNO} mt-2`}
            disabled={sugerir.isPending || !titulo.trim()}
            onClick={() => sugerir.mutate()}
          >
            {sugerir.isPending ? "Perguntando..." : "Sugerir categoria de novo"}
          </button>
          {(sugerir.isError || (sugerir.data && !sugerir.data.ok)) && (
            <p role="alert" className="mt-1 font-sans text-[12px] text-[var(--danger)]">
              {sugerir.data && !sugerir.data.ok
                ? sugerir.data.error
                : "A Pólia One não conseguiu pedir a categoria agora."}
            </p>
          )}
          <BuscaCategoria
            produtoId={produtoId}
            escolher={(c, ficha, sugeridas) => {
              setCategoria(c);
              setAtributos(ficha);
              setRespostas(sugeridas);
            }}
          />
        </div>

        {atributos.length > 0 && respostas.length > 0 && (
          <p className={NOTA}>
            O que já veio preenchido saiu do cadastro ou do último envio desta categoria. Confira
            antes de enviar.
          </p>
        )}
        {atributos.map((a) => {
          const r = respostas.find((x) => x.id === a.id);
          const id = `ficha-${a.id}`;
          return (
            <div key={a.id}>
              <label htmlFor={id} className={ROTULO}>
                {a.nome}
              </label>
              {a.opcoes.length > 0 ? (
                <select
                  id={id}
                  className={CAMPO}
                  value={r?.valorId ?? ""}
                  onChange={(e) => responder({ id: a.id, valorId: e.target.value })}
                >
                  <option value="">Escolher...</option>
                  {a.opcoes.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.nome}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  id={id}
                  className={CAMPO}
                  maxLength={200}
                  value={r?.texto ?? ""}
                  onChange={(e) => responder({ id: a.id, texto: e.target.value })}
                />
              )}
            </div>
          );
        })}

        <fieldset>
          <legend className={ROTULO}>Pacote pronto para envio</legend>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {(
              [
                ["pesoKg", "Peso (kg)"],
                ["alturaCm", "Altura (cm)"],
                ["larguraCm", "Largura (cm)"],
                ["comprimentoCm", "Comprimento (cm)"],
              ] as const
            ).map(([campo, rotulo]) => (
              <div key={campo}>
                <label htmlFor={campo} className={NOTA}>
                  {rotulo}
                </label>
                <input
                  id={campo}
                  inputMode="decimal"
                  className={CAMPO}
                  value={pacote[campo]}
                  onChange={(e) => setPacote((p) => ({ ...p, [campo]: e.target.value }))}
                />
              </div>
            ))}
          </div>
          <p className={`${NOTA} mt-1`}>
            Pese e meça já embalado: o frete sai daqui. O peso é em quilos (200 gramas é 0,2). As
            medidas ficam guardadas no produto.
          </p>
        </fieldset>

        <fieldset className="space-y-3">
          <legend className={ROTULO}>Preço e estoque</legend>
          {itens.map((i, n) => {
            const preco = numero(i.precoTexto);
            const taxa = preco > 0 ? taxaTiktokDoItem(preco) : null;
            const mudar = (campo: "precoTexto" | "quantidadeTexto", valor: string) =>
              setItens((atual) => atual.map((x, k) => (k === n ? { ...x, [campo]: valor } : x)));
            return (
              <div
                key={i.skuId ?? "unico"}
                className="rounded-xl border border-[var(--line)] bg-white p-4"
              >
                {i.variacao && (
                  <p className="mb-2 font-sans text-[14px] text-[var(--ink)]">{i.variacao}</p>
                )}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor={`preco-${n}`} className={NOTA}>
                      Preço no TikTok (R$)
                    </label>
                    <input
                      id={`preco-${n}`}
                      inputMode="decimal"
                      className={CAMPO}
                      value={i.precoTexto}
                      onChange={(e) => mudar("precoTexto", e.target.value)}
                    />
                  </div>
                  <div>
                    <label htmlFor={`estoque-${n}`} className={NOTA}>
                      Estoque no TikTok
                    </label>
                    <input
                      id={`estoque-${n}`}
                      inputMode="numeric"
                      className={CAMPO}
                      value={i.quantidadeTexto}
                      onChange={(e) => mudar("quantidadeTexto", e.target.value)}
                    />
                  </div>
                </div>
                {taxa != null && (
                  <p className={`${NOTA} mt-2`}>
                    Taxa estimada do TikTok: {moeda(taxa)}. Entram {moeda(preco - taxa)} por
                    unidade, antes do custo da peça.
                  </p>
                )}
              </div>
            );
          })}
        </fieldset>
      </fieldset>

      {tentou && faltas.length > 0 && (
        <ul role="alert" className="font-sans text-[13px] text-[var(--danger)]">
          {faltas.map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
      )}
      {erroEnvio && (
        <p role="alert" className="font-sans text-[13px] text-[var(--danger)]">
          {erroEnvio}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <button type="submit" className={BTN_ACAO} disabled={ocupado || sugerir.isPending}>
          {ocupado ? "Enviando..." : "Enviar rascunho"}
        </button>
        <button type="button" className={BTN_ACAO_CONTORNO} disabled={ocupado} onClick={voltar}>
          Escolher outro produto
        </button>
      </div>
    </form>
  );
}

function BuscaCategoria({
  produtoId,
  escolher,
}: {
  produtoId: string;
  escolher: (
    c: CategoriaSugerida,
    ficha: AtributoCategoria[],
    sugeridas: RespostaAtributo[],
  ) => void;
}) {
  const [termo, setTermo] = useState("");
  const buscar = useMutation({
    mutationFn: () => buscarCategoriasTiktok({ data: { termo: termo.trim() } }),
  });
  const marcar = useMutation({
    mutationFn: async (c: CategoriaSugerida) => ({
      c,
      r: await fichaDaCategoriaTiktok({ data: { categoriaId: c.id, produtoId } }),
    }),
    onSuccess: ({ c, r }) => {
      if (!r.ok) return;
      escolher(c, r.atributos, r.sugeridas);
      buscar.reset();
      setTermo("");
    },
  });
  const pronto = termo.trim().length >= 2 && !buscar.isPending;
  const erro =
    (buscar.data && !buscar.data.ok && buscar.data.error) ||
    (marcar.data && !marcar.data.r.ok && marcar.data.r.error) ||
    ((buscar.isError || marcar.isError) && "A Pólia One não conseguiu buscar a categoria agora.");

  return (
    <div className="mt-3 space-y-2">
      <label htmlFor="busca-categoria" className={NOTA}>
        Procurar categoria (uma palavra, como caderno ou chaveiro)
      </label>
      <div className="flex gap-2">
        <input
          id="busca-categoria"
          type="search"
          className={CAMPO}
          maxLength={60}
          value={termo}
          onChange={(e) => setTermo(e.target.value)}
          onKeyDown={(e) => {
            // Enter busca; sem isto, enviaria o rascunho.
            if (e.key !== "Enter") return;
            e.preventDefault();
            if (pronto) buscar.mutate();
          }}
        />
        <button
          type="button"
          className={BTN_ACAO_CONTORNO}
          disabled={!pronto}
          onClick={() => buscar.mutate()}
        >
          {buscar.isPending ? "Buscando..." : "Procurar"}
        </button>
      </div>
      {erro && (
        <p role="alert" className="font-sans text-[12px] text-[var(--danger)]">
          {erro}
        </p>
      )}
      {buscar.data?.ok && !buscar.data.categorias.length && (
        <p role="status" className={NOTA}>
          Nenhuma categoria com essa palavra. Tente outra, no singular.
        </p>
      )}
      {buscar.data?.ok && buscar.data.categorias.length > 0 && (
        <ul className="max-h-64 divide-y divide-[var(--line)] overflow-y-auto rounded-xl border border-[var(--line)] bg-white">
          {buscar.data.categorias.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                className="min-h-11 w-full px-4 py-2 text-left font-sans text-[13px] text-[var(--ink)] hover:bg-[var(--surface)]"
                disabled={marcar.isPending}
                onClick={() => marcar.mutate(c)}
              >
                {c.nome}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** A integração não leva os dados fiscais: ela cola na Central do Vendedor. */
export function FiscalParaColar({
  produtoId,
  fiscal,
  canal = "O TikTok",
  onde = 'Antes de publicar, cole na Central do Vendedor, em "Informações fiscais".',
}: {
  produtoId: string;
  fiscal: DadosFiscais;
  /** Com artigo, começando a frase: "A Shopee". */
  canal?: string;
  onde?: string;
}) {
  const [copiado, setCopiado] = useState<boolean | null>(null);
  const linhas = linhasDoFiscal(fiscal);
  const faltam = faltamNoFiscal(fiscal);
  const copiar = () =>
    navigator.clipboard.writeText(linhas.map((l) => `${l.rotulo}: ${l.valor}`).join("\n")).then(
      () => setCopiado(true),
      () => setCopiado(false),
    );

  return (
    <div className="space-y-2 rounded-xl border border-[var(--line)] bg-white p-4">
      <p className={ROTULO}>Dados fiscais</p>
      <p className={NOTA}>
        {canal} não recebe estes dados pela integração da Pólia. {onde}
      </p>
      {linhas.length > 0 && (
        <dl className="space-y-1 font-sans text-[13px] text-[var(--ink)]">
          {linhas.map((l) => (
            <div key={l.rotulo} className="flex flex-wrap gap-x-2">
              <dt className="text-[var(--muted)]">{l.rotulo}:</dt>
              <dd>{l.valor}</dd>
            </div>
          ))}
        </dl>
      )}
      {faltam.length > 0 && (
        <p className="font-sans text-[13px] text-[var(--ink)]">
          Falta no cadastro, e {canal.replace(/^./, (l) => l.toLowerCase())} pede:{" "}
          {faltam.join(", ")}.
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        {linhas.length > 0 && (
          <button type="button" className={BTN_ACAO_CONTORNO} onClick={copiar}>
            Copiar dados fiscais
          </button>
        )}
        <a
          href={`/produtos/${produtoId}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-11 items-center font-sans text-[14px] font-medium text-[var(--secondary-text)] hover:underline"
        >
          Editar no cadastro<span className="sr-only"> (abre em outra aba)</span>
        </a>
        {copiado !== null && (
          <span role="status" className={NOTA}>
            {copiado ? "Copiado." : "Não deu para copiar. Selecione o texto."}
          </span>
        )}
      </div>
    </div>
  );
}
