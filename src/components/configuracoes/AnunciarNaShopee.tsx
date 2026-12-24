import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { PaginaLogada } from "@/components/layout/PaginaLogada";
import { LinkInterno } from "@/components/ui/LinkInterno";
import { BTN_ACAO, BTN_ACAO_CONTORNO } from "@/lib/botoes";
import { numeroDigitado as numero } from "@/lib/numeroDigitado";
import {
  buscarCategoriasShopee,
  criarAnuncioShopee,
  fichaDaCategoriaShopee,
  listarProdutosParaShopee,
  prepararAnuncioShopee,
  type AnuncioPreparado,
  type CategoriaShopee,
  type FichaPreenchida,
  type ProdutoParaShopee,
} from "@/lib/shopeePublicar.functions";
import {
  camposVisiveis,
  fichaSemResposta,
  limitesDaCategoria,
  problemasDoAnuncio,
  type CampoShopee,
  type RespostaShopee,
} from "@/lib/shopeePublicar";
import { CAMPO, FiscalParaColar, NOTA, ROTULO } from "./AnunciarNoTiktok";
import { AtualizarNaShopee } from "./AtualizarNaShopee";

// Tela "Anunciar na Shopee" (VND-47): escolhe o produto, revisa e cria o anúncio
// pausado. Colocar no ar continua sendo dela, na Central do Vendedor.

const texto = (v: number | undefined) => (v == null ? "" : String(v).replace(".", ","));
const ERRO = "font-sans text-[13px] text-[var(--danger)]";
const CORPO = "font-sans text-[14px] text-[var(--ink-soft)]";

export function AnunciarNaShopee() {
  const [aberto, setAberto] = useState<ProdutoParaShopee | null>(null);
  const lista = useQuery({
    queryKey: ["shopee-anunciar-produtos"],
    queryFn: () => listarProdutosParaShopee(),
    staleTime: 0,
    gcTime: 0,
    // Voltar para esta aba não pode desmontar o formulário no meio.
    refetchOnWindowFocus: false,
  });
  const voltar = () => {
    setAberto(null);
    lista.refetch();
  };

  return (
    <PaginaLogada
      titulo="Anunciar na Shopee"
      eyebrow="Shopee"
      subtitulo="A Pólia cria o anúncio pausado. Nada vai a público: quem coloca no ar é você, na Central do Vendedor da Shopee."
      largura="larga"
    >
      {lista.isLoading && (
        <p role="status" className={CORPO}>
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
        (!aberto ? (
          <Escolha produtos={lista.data.produtos} abrir={setAberto} />
        ) : aberto.ligado ? (
          <AtualizarNaShopee key={aberto.id} produtoId={aberto.id} voltar={voltar} />
        ) : (
          <Revisao key={aberto.id} produtoId={aberto.id} voltar={voltar} />
        ))}
    </PaginaLogada>
  );
}

function Escolha({
  produtos,
  abrir,
}: {
  produtos: ProdutoParaShopee[];
  abrir: (p: ProdutoParaShopee) => void;
}) {
  const [busca, setBusca] = useState("");
  const termo = busca.trim().toLocaleLowerCase("pt-BR");
  const visiveis = produtos.filter((p) => p.nome.toLocaleLowerCase("pt-BR").includes(termo));
  if (!produtos.length)
    return (
      <p className={CORPO}>
        Ainda não há produto cadastrado. Cadastre um em Produtos e volte aqui.
      </p>
    );
  return (
    <div className="space-y-3">
      <div>
        <label htmlFor="busca-produto" className={ROTULO}>
          Qual produto vai para a Shopee?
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
      {!visiveis.length && <p className={CORPO}>Nenhum produto com esse nome.</p>}
      {visiveis.length > 0 && (
        <ul className="divide-y divide-[var(--line)] rounded-xl border border-[var(--line)] bg-white">
          {visiveis.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-3 px-4 py-3">
              <div>
                <p className="font-sans text-[14px] text-[var(--ink)]">{p.nome}</p>
                <p className={NOTA}>
                  {p.ligado
                    ? "já tem anúncio na Shopee"
                    : p.fotos === 0
                      ? "sem foto em JPG ou PNG"
                      : `${p.fotos} ${p.fotos === 1 ? "foto" : "fotos"}`}
                </p>
              </div>
              <button
                type="button"
                className={BTN_ACAO_CONTORNO}
                disabled={!p.ligado && p.fotos === 0}
                onClick={() => abrir(p)}
                aria-label={`${p.ligado ? "Atualizar" : "Revisar"} o anúncio de ${p.nome}`}
              >
                {p.ligado ? "Atualizar anúncio" : "Revisar"}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Revisao({ produtoId, voltar }: { produtoId: string; voltar: () => void }) {
  const inicial = useQuery({
    queryKey: ["shopee-anunciar", produtoId],
    queryFn: () => prepararAnuncioShopee({ data: { produtoId } }),
    staleTime: Infinity,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });
  if (inicial.isLoading)
    return (
      <p role="status" className={CORPO}>
        Montando o anúncio e pedindo a categoria à Shopee...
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
  const [titulo, setTitulo] = useState(inicial.nome);
  const [descricao, setDescricao] = useState(inicial.descricao);
  // Categoria sem ficha lida não vale: ela escolhe de novo.
  const [categoria, setCategoria] = useState<CategoriaShopee | null>(
    inicial.ficha ? (inicial.categorias[0] ?? null) : null,
  );
  const [ficha, setFicha] = useState<FichaPreenchida | null>(inicial.ficha);
  const [respostas, setRespostas] = useState<RespostaShopee[]>(inicial.ficha?.sugeridas ?? []);
  const [prazo, setPrazo] = useState(String(inicial.prazoDias));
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

  const limites = ficha?.limites ?? limitesDaCategoria(null);
  const campos = ficha?.campos ?? [];
  const valores = {
    pacote: {
      pesoKg: numero(pacote.pesoKg),
      alturaCm: numero(pacote.alturaCm),
      larguraCm: numero(pacote.larguraCm),
      comprimentoCm: numero(pacote.comprimentoCm),
    },
    prazoDias: numero(prazo),
    itens: itens.map(({ precoTexto, quantidadeTexto, ...i }) => ({
      ...i,
      preco: numero(precoTexto),
      quantidade: numero(quantidadeTexto),
    })),
  };
  const faltas = problemasDoAnuncio({
    titulo,
    descricao,
    categoriaId: categoria?.id ?? null,
    fotos: inicial.fotos.length,
    eixos: inicial.eixos,
    limites,
    ...valores,
  });
  const semResposta = fichaSemResposta(campos, respostas);
  if (semResposta.length) faltas.push(`Preencha na ficha: ${semResposta.join(", ")}.`);

  const enviar = useMutation({
    mutationFn: () => {
      const visiveis = new Set(camposVisiveis(campos, respostas).map((c) => c.id));
      return criarAnuncioShopee({
        data: {
          produtoId,
          titulo,
          descricao,
          categoriaId: categoria!.id,
          pacote: valores.pacote,
          prazoDias: valores.prazoDias,
          itens: valores.itens.map(({ skuId, preco, quantidade }) => ({
            skuId,
            preco,
            quantidade,
          })),
          // Resposta de campo que sumiu com a troca de opção não vai junto.
          respostas: respostas.filter((r) => visiveis.has(r.id)),
        },
      });
    },
  });
  const erroEnvio = enviar.isError
    ? "A Pólia One perdeu a resposta da Shopee. Antes de enviar de novo, confira os pausados na Central do Vendedor."
    : enviar.data && !enviar.data.ok
      ? enviar.data.error
      : null;

  if (enviar.data?.ok)
    return (
      <div className="space-y-4" role="status">
        <p className="font-cabinet text-[20px] text-[var(--ink)]">Anúncio criado e pausado</p>
        <p className={CORPO}>
          Confira na Central do Vendedor da Shopee e coloque no ar por lá.{" "}
          {enviar.data.ligado
            ? "Ele já está ligado ao produto da Pólia."
            : "Ele ainda não ficou ligado ao produto: use Ligar anúncios."}
        </p>
        {enviar.data.avisos.map((a) => (
          <p key={a} className={CORPO}>
            {a}
          </p>
        ))}
        <Fiscal produtoId={produtoId} inicial={inicial} />
        <div className="flex flex-wrap gap-3">
          <a
            href={enviar.data.central}
            target="_blank"
            rel="noopener noreferrer"
            className={BTN_ACAO}
          >
            Abrir a Central do Vendedor<span className="sr-only"> (abre em outra aba)</span>
          </a>
          {!enviar.data.ligado && (
            <LinkInterno href="/produtos/anuncios/shopee" className={BTN_ACAO_CONTORNO}>
              Ligar anúncios
            </LinkInterno>
          )}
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
            A primeira é a capa. A Shopee mostra as fotos em formato quadrado. Para trocar, mude no
            cadastro do produto.
          </p>
        </div>

        <div>
          <label htmlFor="titulo" className={ROTULO}>
            Título
          </label>
          <input
            id="titulo"
            className={CAMPO}
            maxLength={limites.titulo[1]}
            value={titulo}
            onChange={(e) => setTitulo(e.target.value)}
          />
          <p className={`${NOTA} mt-1`}>
            De {limites.titulo[0]} a {limites.titulo[1]} letras. Agora: {titulo.trim().length}.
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
              Este produto está sem descrição no cadastro. O que for escrito aqui vai para a Shopee
              e fica guardado no produto.
            </p>
          )}
        </div>

        <Categoria
          produtoId={produtoId}
          sugestoes={inicial.categorias}
          escolhida={categoria}
          escolher={(c, f) => {
            setCategoria(c);
            setFicha(f);
            setRespostas(f.sugeridas);
          }}
        />

        {!!ficha?.sugeridas.length && (
          <p className={NOTA}>
            O que já veio preenchido saiu do cadastro ou do último anúncio desta categoria. Confira
            antes de criar.
          </p>
        )}
        {camposVisiveis(campos, respostas).map((c) => (
          <CampoDaFicha
            key={c.id}
            campo={c}
            resposta={respostas.find((r) => r.id === c.id)}
            responder={(r) => setRespostas((a) => [...a.filter((x) => x.id !== r.id), r])}
          />
        ))}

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

        <div>
          <label htmlFor="prazo" className={ROTULO}>
            Prazo para enviar (dias úteis)
          </label>
          <input
            id="prazo"
            inputMode="numeric"
            className={CAMPO}
            value={prazo}
            onChange={(e) => setPrazo(e.target.value)}
          />
          <p className={`${NOTA} mt-1`}>
            Até {limites.prazoNormal} dias, o anúncio é de pronta entrega.{" "}
            {limites.prazoEncomenda
              ? `Por encomenda, de ${limites.prazoEncomenda[0]} a ${limites.prazoEncomenda[1]} dias.`
              : "Por encomenda, depende da categoria."}
          </p>
        </div>

        <fieldset className="space-y-3">
          <legend className={ROTULO}>Preço e estoque</legend>
          {itens.map((i, n) => {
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
                      Preço na Shopee (R$)
                      {i.variacao && <span className="sr-only"> de {i.variacao}</span>}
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
                      Estoque na Shopee
                      {i.variacao && <span className="sr-only"> de {i.variacao}</span>}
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
              </div>
            );
          })}
          <p className={NOTA}>
            O preço já vem com o acréscimo da Shopee, se houver um em Marketplaces. O estoque da
            Pólia e o da Shopee ainda não andam juntos: esta quantidade vale só para o anúncio.
            {itens.some((i) => !i.temMovimento) &&
              " Item que nunca teve movimento de estoque começa na Pólia com esta mesma quantidade."}
          </p>
        </fieldset>
        <Fiscal produtoId={produtoId} inicial={inicial} />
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
          {ocupado ? "Criando..." : "Criar anúncio pausado"}
        </button>
        <button type="button" className={BTN_ACAO_CONTORNO} disabled={ocupado} onClick={voltar}>
          Escolher outro produto
        </button>
      </div>
    </form>
  );
}

const Fiscal = ({ produtoId, inicial }: { produtoId: string; inicial: AnuncioPreparado }) => (
  <FiscalParaColar
    produtoId={produtoId}
    fiscal={inicial.fiscal}
    canal="A Shopee"
    onde="Se a loja emite nota, preencha no anúncio pela Central do Vendedor antes de colocar no ar."
  />
);

function CampoDaFicha({
  campo: c,
  resposta: r,
  responder,
}: {
  campo: CampoShopee;
  resposta: RespostaShopee | undefined;
  responder: (r: RespostaShopee) => void;
}) {
  const id = `ficha-${c.id}`;
  const comLista = c.opcoes.length > 0;
  return (
    <div className="space-y-2">
      <label htmlFor={id} className={ROTULO}>
        {c.nome}
      </label>
      {comLista && (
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
      {c.texto && !r?.valorId && (
        <div className="flex gap-2">
          <input
            id={comLista ? `${id}-texto` : id}
            aria-label={comLista ? `${c.nome}: escrever` : undefined}
            type={c.tipo === "data" ? "date" : "text"}
            inputMode={c.tipo === "numero" ? "decimal" : undefined}
            className={CAMPO}
            maxLength={200}
            value={r?.texto ?? ""}
            onChange={(e) =>
              responder({
                id: c.id,
                texto: e.target.value,
                unidade: r?.unidade ?? c.unidades[0] ?? null,
              })
            }
          />
          {c.unidades.length > 0 && (
            <select
              aria-label={`Unidade de ${c.nome}`}
              className={`${CAMPO} max-w-28`}
              value={r?.unidade ?? c.unidades[0]}
              onChange={(e) => responder({ id: c.id, texto: r?.texto, unidade: e.target.value })}
            >
              {c.unidades.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          )}
        </div>
      )}
    </div>
  );
}

function Categoria({
  produtoId,
  sugestoes,
  escolhida,
  escolher,
}: {
  produtoId: string;
  sugestoes: CategoriaShopee[];
  escolhida: CategoriaShopee | null;
  escolher: (c: CategoriaShopee, f: FichaPreenchida) => void;
}) {
  const [termo, setTermo] = useState("");
  const buscar = useMutation({
    mutationFn: () => buscarCategoriasShopee({ data: { termo: termo.trim() } }),
  });
  const marcar = useMutation({
    mutationFn: async (c: CategoriaShopee) => ({
      c,
      r: await fichaDaCategoriaShopee({ data: { categoriaId: c.id, produtoId } }),
    }),
    onSuccess: ({ c, r }) => {
      if (!r.ok) return;
      escolher(c, r.ficha);
      buscar.reset();
      setTermo("");
    },
  });
  const pronto = termo.trim().length >= 2 && !buscar.isPending;
  const erro =
    (buscar.data && !buscar.data.ok && buscar.data.error) ||
    (marcar.data && !marcar.data.r.ok && marcar.data.r.error) ||
    ((buscar.isError || marcar.isError) && "A Pólia One não conseguiu buscar a categoria agora.");
  const achadas = buscar.data?.ok ? buscar.data.categorias : null;
  const opcoes = achadas ?? sugestoes.filter((s) => s.id !== escolhida?.id);

  return (
    <div className="space-y-2">
      <p className={ROTULO}>Categoria na Shopee</p>
      <p className="font-sans text-[14px] text-[var(--ink)]" aria-live="polite">
        {marcar.isPending
          ? "Buscando a ficha da categoria..."
          : (escolhida?.nome ??
            (sugestoes.length
              ? "Escolha uma das sugestões abaixo."
              : "A Shopee não sugeriu categoria. Procure abaixo."))}
      </p>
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
            // Enter busca; sem isto, criaria o anúncio.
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
        <p role="alert" className={ERRO}>
          {erro}
        </p>
      )}
      {achadas && !achadas.length && (
        <p role="status" className={NOTA}>
          Nenhuma categoria com essa palavra. Tente outra, no singular.
        </p>
      )}
      {opcoes.length > 0 && (
        <>
          <p className={NOTA}>{achadas ? "Resultado da busca" : "Sugestões da Shopee"}</p>
          <ul className="max-h-64 divide-y divide-[var(--line)] overflow-y-auto rounded-xl border border-[var(--line)] bg-white">
            {opcoes.map((c) => (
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
        </>
      )}
    </div>
  );
}
