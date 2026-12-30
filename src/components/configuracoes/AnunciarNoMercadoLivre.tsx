import { useState } from "react";
import { numeroDigitado as numero } from "@/lib/numeroDigitado";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { PaginaLogada } from "@/components/layout/PaginaLogada";
import { LinkInterno } from "@/components/ui/LinkInterno";
import { CHAVE_STATUS_ML } from "@/hooks/useCanaisConectados";
import { BTN_ACAO, BTN_ACAO_CONTORNO } from "@/lib/botoes";
import {
  buscarCategoriasMl,
  criarAnuncioMl,
  fichaDaCategoriaMl,
  listarProdutosParaAnunciarMl,
  prepararAnuncioMl,
  tarifaDoAnuncioMl,
  type AnuncioPreparado,
  type ProdutoParaAnunciarMl,
} from "@/lib/mercadoLivrePublicar.functions";
import {
  AVISO_PRECO_UNICO,
  LIMITES_ML,
  TIPOS_ANUNCIO,
  fichaSemResposta,
  precosDiferentes,
  problemasDasVariacoes,
  problemasDoAnuncio,
  type CampoFicha,
  type RespostaFicha,
  type TipoAnuncio,
} from "@/lib/mercadoLivrePublicar";

// Tela "Anunciar no Mercado Livre" (VND-46): escolhe o produto, revisa e cria o
// anúncio pausado. Colocar no ar continua sendo dela, no Mercado Livre.

const CAMPO =
  "min-h-11 w-full rounded-lg border border-[var(--line)] bg-white px-3 text-[14px] text-[var(--ink)] focus:border-[var(--secondary-text)] focus:outline-none disabled:opacity-60";
const ROTULO = "mb-1 block font-sans text-[13px] font-medium text-[var(--ink)]";
const NOTA = "font-sans text-[12px] text-[var(--muted)]";
const ERRO = "font-sans text-[13px] text-[var(--danger)]";

const moeda = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const texto = (v: number | undefined) => (v == null ? "" : String(v).replace(".", ","));

export function AnunciarNoMercadoLivre() {
  const [produtoId, setProdutoId] = useState<string | null>(null);
  const lista = useQuery({
    queryKey: ["ml-anunciar-produtos"],
    queryFn: () => listarProdutosParaAnunciarMl(),
    staleTime: 0,
    gcTime: 0,
  });

  return (
    <PaginaLogada
      titulo="Anunciar no Mercado Livre"
      eyebrow="Mercado Livre"
      subtitulo="A Pólia cria o anúncio e pausa em seguida. Colocar no ar fica com você, no Mercado Livre."
      largura="larga"
    >
      {lista.isLoading && (
        <p role="status" className="font-sans text-[14px] text-[var(--ink-soft)]">
          Buscando os produtos...
        </p>
      )}
      {(lista.isError || (lista.data && !lista.data.ok)) && (
        <Falha
          mensagem={
            lista.data && !lista.data.ok
              ? lista.data.error
              : "A Pólia One não conseguiu buscar os produtos agora."
          }
          tentar={() => lista.refetch()}
        >
          <LinkInterno href="/produtos/anuncios" className={BTN_ACAO_CONTORNO}>
            Voltar para Marketplaces
          </LinkInterno>
        </Falha>
      )}
      {lista.data?.ok &&
        (produtoId ? (
          <Revisao
            key={produtoId}
            produtoId={produtoId}
            voltar={() => {
              setProdutoId(null);
              void lista.refetch();
            }}
          />
        ) : (
          <Escolha produtos={lista.data.produtos} escolher={setProdutoId} />
        ))}
    </PaginaLogada>
  );
}

function Falha({
  mensagem,
  tentar,
  children,
}: {
  mensagem: string;
  tentar: () => void;
  children: React.ReactNode;
}) {
  return (
    <div role="alert" className="space-y-4">
      <p className="font-sans text-[14px] text-[var(--danger)]">{mensagem}</p>
      <div className="flex flex-wrap gap-3">
        <button type="button" className={BTN_ACAO} onClick={tentar}>
          Tentar de novo
        </button>
        {children}
      </div>
    </div>
  );
}

function Escolha({
  produtos,
  escolher,
}: {
  produtos: ProdutoParaAnunciarMl[];
  escolher: (id: string) => void;
}) {
  const [busca, setBusca] = useState("");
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
          Qual produto vai para o Mercado Livre?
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
      {!visiveis.length && (
        <p className="font-sans text-[14px] text-[var(--ink-soft)]">
          Nenhum produto com esse nome.
        </p>
      )}
      <ul className="divide-y divide-[var(--line)] rounded-xl border border-[var(--line)] bg-white">
        {visiveis.map((p) => (
          <li key={p.id} className="flex items-center justify-between gap-3 px-4 py-3">
            <div>
              <p className="font-sans text-[14px] text-[var(--ink)]">{p.nome}</p>
              <p className={NOTA}>
                {p.ligado
                  ? "já tem anúncio ligado"
                  : !p.temFoto
                    ? "sem foto"
                    : p.temMedidas
                      ? "com peso e medidas"
                      : "falta peso ou medida"}
              </p>
            </div>
            <button
              type="button"
              className={BTN_ACAO_CONTORNO}
              disabled={p.ligado || !p.temFoto}
              onClick={() => escolher(p.id)}
              aria-label={`Revisar o anúncio de ${p.nome}`}
            >
              Revisar
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Revisao({ produtoId, voltar }: { produtoId: string; voltar: () => void }) {
  const inicial = useQuery({
    queryKey: ["ml-anunciar", produtoId],
    queryFn: () => prepararAnuncioMl({ data: { produtoId } }),
    staleTime: Infinity,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });
  if (inicial.isLoading)
    return (
      <p role="status" className="font-sans text-[14px] text-[var(--ink-soft)]">
        Montando o anúncio e pedindo a categoria ao Mercado Livre...
      </p>
    );
  if (!inicial.data?.ok)
    return (
      <Falha
        mensagem={
          inicial.data && !inicial.data.ok
            ? inicial.data.error
            : "A Pólia One não conseguiu montar o anúncio agora."
        }
        tentar={() => inicial.refetch()}
      >
        <button type="button" className={BTN_ACAO_CONTORNO} onClick={voltar}>
          Escolher outro produto
        </button>
      </Falha>
    );
  return <Formulario produtoId={produtoId} inicial={inicial.data.anuncio} voltar={voltar} />;
}

function Formulario({
  produtoId,
  inicial,
  voltar,
}: {
  produtoId: string;
  inicial: AnuncioPreparado;
  voltar: () => void;
}) {
  const qc = useQueryClient();
  const [titulo, setTitulo] = useState(inicial.nome.slice(0, LIMITES_ML.tituloMax));
  const [descricao, setDescricao] = useState(inicial.descricao);
  const [categorias, setCategorias] = useState(inicial.categorias);
  const [categoriaId, setCategoriaId] = useState(inicial.categorias[0]?.id ?? "");
  const [termo, setTermo] = useState("");
  /** Só o que ela mexeu; o resto vem do que a Pólia já sabe. */
  const [mexidas, setMexidas] = useState<RespostaFicha[]>([]);
  const [tipo, setTipo] = useState<TipoAnuncio>("gold_special");
  const [preco, setPreco] = useState(
    inicial.preco ? inicial.preco.toFixed(2).replace(".", ",") : "",
  );
  const [precoConferido, setPrecoConferido] = useState(inicial.preco);
  const [quantidade, setQuantidade] = useState(String(Math.max(1, inicial.saldo)));
  const [prazo, setPrazo] = useState(String(inicial.prazoDias));
  const [pacote, setPacote] = useState({
    pesoKg: texto(inicial.pacote.pesoKg),
    alturaCm: texto(inicial.pacote.alturaCm),
    larguraCm: texto(inicial.pacote.larguraCm),
    comprimentoCm: texto(inicial.pacote.comprimentoCm),
  });
  const [linhas, setLinhas] = useState(() =>
    inicial.variacoes.map((v) => ({
      skuId: v.skuId,
      preco: v.preco ? v.preco.toFixed(2).replace(".", ",") : "",
      quantidade: String(Math.max(1, v.saldo)),
    })),
  );
  const temVariacoes = inicial.variacoes.length > 0;
  const variacoes = inicial.variacoes.map((v, n) => ({
    ...v,
    preco: numero(linhas[n].preco),
    quantidade: numero(linhas[n].quantidade),
  }));
  const mudarLinha = (skuId: string, m: { preco?: string; quantidade?: string }) =>
    setLinhas((atual) => atual.map((l) => (l.skuId === skuId ? { ...l, ...m } : l)));
  const [ligar, setLigar] = useState(true);
  const [tentou, setTentou] = useState(false);

  const ficha = useQuery({
    queryKey: ["ml-ficha", categoriaId, produtoId],
    queryFn: () => fichaDaCategoriaMl({ data: { categoriaId, produtoId } }),
    enabled: !!categoriaId,
    staleTime: Infinity,
    // Voltar do cadastro com a ficha mudada tem que ler de novo.
    gcTime: 0,
    refetchOnWindowFocus: false,
  });
  const campos = ficha.data?.ok ? ficha.data.campos : [];
  const respostas: RespostaFicha[] = [
    ...(ficha.data?.ok ? ficha.data.sugeridas : []).filter(
      (s) => !mexidas.some((m) => m.id === s.id),
    ),
    ...mexidas,
  ];
  const tarifa = useQuery({
    queryKey: ["ml-tarifa", categoriaId, tipo, precoConferido],
    queryFn: () => tarifaDoAnuncioMl({ data: { categoriaId, tipo, preco: precoConferido } }),
    enabled: !!categoriaId && precoConferido > 0 && precoConferido <= LIMITES_ML.precoMax,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });
  const valorTarifa = tarifa.data?.tarifa ?? null;

  const buscar = useMutation({
    mutationFn: () => buscarCategoriasMl({ data: { termo: termo.trim() } }),
    onSuccess: (r) => {
      if (!r.ok || !r.categorias.length) return;
      setCategorias(r.categorias);
      setCategoriaId(r.categorias[0].id);
      setMexidas([]);
    },
  });
  const podeBuscar = termo.trim().length >= 2 && !buscar.isPending;

  const valores = {
    // Com variações, o que vale é a lista; estes dois só completam o envio.
    preco: temVariacoes ? variacoes[0].preco : numero(preco),
    quantidade: temVariacoes ? variacoes[0].quantidade : numero(quantidade),
    prazoDias: prazo.trim() ? numero(prazo) : 0,
    pacote: {
      pesoKg: numero(pacote.pesoKg),
      alturaCm: numero(pacote.alturaCm),
      larguraCm: numero(pacote.larguraCm),
      comprimentoCm: numero(pacote.comprimentoCm),
    },
  };
  const faltas = problemasDoAnuncio({
    titulo,
    descricao,
    categoriaId: categoriaId || null,
    fotos: inicial.fotos.length,
    ...valores,
  });
  if (categoriaId && !ficha.data?.ok) faltas.push("Espere a ficha da categoria carregar.");
  if (temVariacoes) {
    faltas.push(...problemasDasVariacoes(variacoes));
    if (inicial.umPrecoSo && precosDiferentes(variacoes)) faltas.push(AVISO_PRECO_UNICO);
  }
  const semResposta = fichaSemResposta(campos, respostas);
  if (semResposta.length) faltas.push(`Preencha na ficha: ${semResposta.join(", ")}.`);

  const enviar = useMutation({
    mutationFn: () =>
      criarAnuncioMl({
        data: {
          produtoId,
          titulo,
          descricao,
          categoriaId,
          categoriaNome: categorias.find((c) => c.id === categoriaId)?.nome.slice(0, 300),
          tipo,
          respostas: respostas.map(({ id, valorId, texto }) => ({ id, valorId, texto })),
          ligar,
          ...valores,
          ...(temVariacoes
            ? {
                variacoes: variacoes.map(({ skuId, preco, quantidade }) => ({
                  skuId,
                  preco,
                  quantidade,
                })),
              }
            : {}),
        },
      }),
    onSuccess: (r) => {
      if (r.ok) qc.invalidateQueries({ queryKey: [CHAVE_STATUS_ML] });
    },
  });
  // A rede caiu no meio: o anúncio pode ter sido criado. Não convida a repetir às cegas.
  const erroEnvio = enviar.isError
    ? "A Pólia One perdeu a resposta do envio. Confere em Anúncios, no Mercado Livre, antes de tentar de novo."
    : enviar.data && !enviar.data.ok
      ? enviar.data.error
      : null;
  const responder = (r: RespostaFicha) =>
    setMexidas((atual) => [...atual.filter((x) => x.id !== r.id), r]);

  if (enviar.data?.ok) {
    const r = enviar.data;
    return (
      <div className="space-y-4" role="status">
        <p className="font-cabinet text-[20px] text-[var(--ink)]">
          {(r.quantos ?? 1) > 1
            ? r.pausado
              ? `${r.quantos} anúncios criados e pausados`
              : `${r.quantos} anúncios criados, mas sem a pausa confirmada`
            : r.pausado
              ? "Anúncio criado e pausado"
              : "Anúncio criado, mas sem a pausa confirmada"}
        </p>
        {r.pausado ? (
          <p className="font-sans text-[14px] text-[var(--ink-soft)]">
            Confira o anúncio {r.itemId} em Anúncios, no Mercado Livre, e ative por lá quando
            estiver certo.
          </p>
        ) : (
          <p role="alert" className={ERRO}>
            O anúncio {r.itemId} pode estar no ar. Abra Anúncios, no Mercado Livre, e pause por lá
            se ainda não for a hora.
          </p>
        )}
        {r.avisos.map((a) => (
          <p key={a} className={ERRO}>
            {a}
          </p>
        ))}
        <div className="flex flex-wrap gap-3">
          <a
            href="https://www.mercadolivre.com.br/anuncios/lista"
            target="_blank"
            rel="noopener noreferrer"
            className={BTN_ACAO}
          >
            Abrir meus anúncios<span className="sr-only"> (abre em outra aba)</span>
          </a>
          <button type="button" className={BTN_ACAO_CONTORNO} onClick={voltar}>
            Anunciar outro produto
          </button>
        </div>
      </div>
    );
  }

  const opcionais = campos.filter((c) => !c.obrigatorio);
  const preenchidos = opcionais.filter((c) =>
    respostas.some((r) => r.id === c.id && (r.valorId || r.texto?.trim())),
  ).length;
  const campoDaFicha = (c: CampoFicha) => {
    const r = respostas.find((x) => x.id === c.id);
    const id = `ficha-${c.id}`;
    const escrita = c.texto && !r?.valorId;
    return (
      <div key={`${categoriaId}-${c.id}`}>
        <label htmlFor={id} className={ROTULO}>
          {c.nome}
          {c.unidade ? ` (${c.unidade})` : ""}
        </label>
        {c.opcoes.length > 0 && (
          <select
            id={id}
            className={CAMPO}
            value={r?.valorId ?? ""}
            onChange={(e) => responder({ id: c.id, valorId: e.target.value || null })}
          >
            <option value="">{c.texto ? "Escolher ou escrever abaixo..." : "Escolher..."}</option>
            {c.opcoes.map((o) => (
              <option key={o.id} value={o.id}>
                {o.nome}
              </option>
            ))}
          </select>
        )}
        {escrita && (
          <input
            id={c.opcoes.length ? `${id}-texto` : id}
            aria-label={c.opcoes.length ? `${c.nome}, escrever` : undefined}
            className={`${CAMPO} ${c.opcoes.length ? "mt-2" : ""}`}
            inputMode={c.unidade ? "decimal" : undefined}
            maxLength={200}
            value={r?.texto ?? ""}
            onChange={(e) => responder({ id: c.id, texto: e.target.value })}
          />
        )}
      </div>
    );
  };

  const ocupado = enviar.isPending;
  return (
    <form
      className="space-y-6"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        setTentou(true);
        if (!faltas.length && !ocupado) enviar.mutate();
      }}
    >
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
            A primeira é a capa. Prefira foto com pelo menos {LIMITES_ML.fotoLadoMin} pixels de lado
            e sem texto por cima. Para trocar, mude as fotos no cadastro.
          </p>
        </div>

        <div>
          <label htmlFor="titulo" className={ROTULO}>
            Título
          </label>
          <input
            id="titulo"
            className={CAMPO}
            maxLength={LIMITES_ML.tituloMax}
            value={titulo}
            onChange={(e) => setTitulo(e.target.value)}
          />
          <p className={`${NOTA} mt-1`}>
            {titulo.length} de {LIMITES_ML.tituloMax} letras. Em algumas contas, o Mercado Livre
            completa o título com os dados da ficha.
          </p>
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
              Este produto está sem descrição no cadastro. O que for escrito aqui fica guardado nele
              também.
            </p>
          )}
        </div>

        <div className="space-y-3">
          <div>
            <label htmlFor="categoria" className={ROTULO}>
              Categoria no Mercado Livre
            </label>
            <select
              id="categoria"
              className={CAMPO}
              value={categoriaId}
              onChange={(e) => {
                setCategoriaId(e.target.value);
                setMexidas([]);
              }}
            >
              <option value="">Escolher...</option>
              {categorias.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="busca-categoria" className={NOTA}>
              Nenhuma serve? Descreva o produto em poucas palavras, como caderno de anotações
            </label>
            <div className="flex gap-2">
              <input
                id="busca-categoria"
                type="search"
                className={CAMPO}
                maxLength={120}
                value={termo}
                onChange={(e) => setTermo(e.target.value)}
                onKeyDown={(e) => {
                  // Enter busca; sem isto, enviaria o anúncio.
                  if (e.key !== "Enter") return;
                  e.preventDefault();
                  if (podeBuscar) buscar.mutate();
                }}
              />
              <button
                type="button"
                className={BTN_ACAO_CONTORNO}
                disabled={!podeBuscar}
                onClick={() => buscar.mutate()}
              >
                {buscar.isPending ? "Buscando..." : "Procurar"}
              </button>
            </div>
            {(buscar.isError || buscar.data) && (
              <p role="status" className={`${NOTA} mt-1`}>
                {!buscar.data
                  ? "A Pólia One não conseguiu buscar a categoria agora."
                  : !buscar.data.ok
                    ? buscar.data.error
                    : buscar.data.categorias.length
                      ? "Lista atualizada. Confira a categoria escolhida."
                      : "Nenhuma categoria com essas palavras. Tente outras."}
              </p>
            )}
          </div>
        </div>

        {ficha.isFetching && (
          <p role="status" className={NOTA}>
            Buscando a ficha da categoria...
          </p>
        )}
        {!ficha.isFetching && (ficha.isError || (ficha.data && !ficha.data.ok)) && (
          <div role="alert" className="space-y-2">
            <p className={ERRO}>O Mercado Livre não devolveu a ficha da categoria.</p>
            <button type="button" className={BTN_ACAO_CONTORNO} onClick={() => ficha.refetch()}>
              Buscar a ficha de novo
            </button>
          </div>
        )}
        {!!ficha.data?.ok && ficha.data.sugeridas.length > 0 && (
          <p className={NOTA}>
            O que já veio preenchido saiu do cadastro ou do último anúncio desta categoria. Confira
            antes de criar.
          </p>
        )}
        {campos.filter((c) => c.obrigatorio).map(campoDaFicha)}
        {opcionais.length > 0 && (
          <details className="rounded-xl border border-[var(--line)] bg-white p-4">
            <summary className="min-h-11 cursor-pointer font-sans text-[14px] font-medium text-[var(--ink)]">
              Mais dados da ficha ({preenchidos} de {opcionais.length} preenchidos)
            </summary>
            <p className={`${NOTA} mb-4`}>
              Opcionais. O Mercado Livre mostra esses dados na página do anúncio.
            </p>
            <div className="space-y-4">{opcionais.map(campoDaFicha)}</div>
          </details>
        )}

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

        <div className="grid gap-3 md:grid-cols-2">
          <div>
            <label htmlFor="tipo" className={ROTULO}>
              Tipo de anúncio
            </label>
            <select
              id="tipo"
              className={CAMPO}
              value={tipo}
              onChange={(e) => setTipo(e.target.value as TipoAnuncio)}
            >
              {TIPOS_ANUNCIO.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.nome}
                </option>
              ))}
            </select>
          </div>
          {!temVariacoes && (
            <div>
              <label htmlFor="preco" className={ROTULO}>
                Preço no Mercado Livre (R$)
              </label>
              <input
                id="preco"
                inputMode="decimal"
                className={CAMPO}
                value={preco}
                onChange={(e) => setPreco(e.target.value)}
                onBlur={() => setPrecoConferido(numero(preco) || 0)}
              />
              {valorTarifa != null && numero(preco) === precoConferido && (
                <p className={`${NOTA} mt-1`}>
                  Tarifa estimada pelo Mercado Livre: {moeda(valorTarifa)}. Entram{" "}
                  {moeda(precoConferido - valorTarifa)}, antes do frete e do custo da peça.
                </p>
              )}
            </div>
          )}
          {!temVariacoes && (
            <div>
              <label htmlFor="quantidade" className={ROTULO}>
                Quantidade à venda
              </label>
              <input
                id="quantidade"
                inputMode="numeric"
                className={CAMPO}
                value={quantidade}
                onChange={(e) => setQuantidade(e.target.value)}
              />
              <p className={`${NOTA} mt-1`}>
                O Mercado Livre exige um número. Peça por encomenda: coloque quantas dá pra produzir
                dentro do prazo.
              </p>
            </div>
          )}
          <div>
            <label htmlFor="prazo" className={ROTULO}>
              Prazo de produção (dias)
            </label>
            <input
              id="prazo"
              inputMode="numeric"
              className={CAMPO}
              value={prazo}
              onChange={(e) => setPrazo(e.target.value)}
            />
            <p className={`${NOTA} mt-1`}>
              0 se já está pronta. O Mercado Livre soma esse prazo à entrega.
            </p>
          </div>
        </div>

        {temVariacoes && (
          <fieldset className="space-y-3">
            <legend className={ROTULO}>Preço e quantidade de cada variação</legend>
            {inicial.variacoes.map((v, n) => (
              <div key={v.skuId} className="grid grid-cols-2 items-end gap-3 md:grid-cols-3">
                <p className="col-span-2 self-center font-sans text-[14px] text-[var(--ink)] md:col-span-1">
                  {v.nome}
                  {v.ligada && <span className={`block ${NOTA}`}>já tem anúncio ligado</span>}
                </p>
                {(["preco", "quantidade"] as const).map((campo) => (
                  <div key={campo}>
                    <label htmlFor={`${campo}-${v.skuId}`} className={NOTA}>
                      {campo === "preco" ? "Preço (R$)" : "Quantidade"}
                      <span className="sr-only"> de {v.nome}</span>
                    </label>
                    <input
                      id={`${campo}-${v.skuId}`}
                      inputMode={campo === "preco" ? "decimal" : "numeric"}
                      className={CAMPO}
                      disabled={v.ligada}
                      value={linhas[n][campo]}
                      onChange={(e) => mudarLinha(v.skuId, { [campo]: e.target.value })}
                    />
                  </div>
                ))}
              </div>
            ))}
            <p className={NOTA}>
              {inicial.umPrecoSo
                ? "Essa conta do Mercado Livre pede o mesmo preço em todas."
                : "No Mercado Livre, cada variação vira um anúncio, agrupado com as outras."}
            </p>
          </fieldset>
        )}

        <label className="flex items-start gap-3 rounded-xl border border-[var(--line)] bg-white p-4">
          <input
            type="checkbox"
            className="mt-1 h-4 w-4"
            checked={ligar}
            onChange={(e) => setLigar(e.target.checked)}
          />
          <span>
            <span className="block font-sans text-[14px] text-[var(--ink)]">
              Ligar o anúncio a este produto da Pólia
            </span>
            <span className={NOTA}>
              {temVariacoes
                ? inicial.controlaEstoque
                  ? 'O pedido do Mercado Livre baixa o estoque da variação certa. Com "A Pólia cuida do estoque" ligado, o número da Pólia vai pro anúncio.'
                  : "O pedido entra em Vendas com a variação certa."
                : inicial.controlaEstoque
                  ? inicial.temMovimento && inicial.saldo !== valores.quantidade
                    ? `O estoque deste produto na Pólia está em ${inicial.saldo}. Com "A Pólia cuida do estoque" ligado, é esse número que vai pro anúncio.${inicial.saldo === 0 ? " Zerado, ele fica pausado por falta de peça e pode voltar ao ar sozinho quando o estoque subir." : ""}`
                    : "O pedido do Mercado Livre baixa o estoque certo."
                  : "O pedido entra em Vendas com este produto. Ele não controla estoque na Pólia e continua assim: a quantidade acima fica só no Mercado Livre, e é lá que se muda."}
            </span>
          </span>
        </label>
      </fieldset>

      {tentou && faltas.length > 0 && (
        <ul role="alert" className={ERRO}>
          {faltas.map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
      )}
      {erroEnvio && (
        <p role="alert" className={ERRO}>
          {erroEnvio}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <button type="submit" className={BTN_ACAO} disabled={ocupado}>
          {ocupado
            ? "Criando..."
            : variacoes.length > 1
              ? "Criar anúncios pausados"
              : "Criar anúncio pausado"}
        </button>
        <button type="button" className={BTN_ACAO_CONTORNO} disabled={ocupado} onClick={voltar}>
          Escolher outro produto
        </button>
      </div>
    </form>
  );
}
