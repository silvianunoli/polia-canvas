import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Check, Copy, ExternalLink, ImagePlus } from "lucide-react";
import { useSupabaseSession } from "@/hooks/useSupabaseSession";
import { CuponsDeDesconto } from "@/components/catalogo/CuponsDeDesconto";
import { PaginaLogada } from "@/components/layout/PaginaLogada";
import { Vazio } from "@/components/layout/Vazio";
import { ExcluirComConfirmacao } from "@/components/lojaDaMarca/ExcluirComConfirmacao";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { BlockError } from "@/components/ui/BlockError";
import { Campo } from "@/components/ui/Campo";
import { LinkInterno } from "@/components/ui/LinkInterno";
import { BTN_ACAO, BTN_MIUDO } from "@/lib/botoes";
import { toastErro, toastSucesso } from "@/lib/toast";
import {
  bannerEstaNoBanco,
  bannerMudou,
  bannersParaTela,
  linkDeTeste,
  MAX_ALT,
  MAX_BANNERS_LOJA_MARCA,
  MAX_CHAMADA,
  MAX_FRASE_EM_BREVE,
  MAX_SUBCHAMADA,
  problemaDaFraseEmBreve,
  problemaDoBanner,
  problemaDoPainel,
  MAX_TITULO,
  problemaDoLink,
  problemaParaSalvar,
  salvosComUm,
  salvosNaOrdem,
  salvosSemUm,
  titulosVisiveis,
  type BannerDaLoja,
  type BannerNaTela,
  type BlocoComTitulo,
  type PainelDaLoja,
  type TituloDoBloco,
} from "@/lib/lojaDaMarca";
import {
  chaveColecoes,
  chaveConteudoDaLoja,
  salvarEmBreve,
  salvarIdentidadeDaLoja,
  trocarLinkDeTeste,
  salvarVitrineDaLoja,
  subirImagemDaLoja,
  trocarCapaDaColecao,
  urlDaImagemDaLoja,
  useColecoesDaLoja,
  useConteudoDaLojaDaMarca,
  type ColecaoDaLoja,
} from "@/components/lojaDaMarca/dados";

// Loja da marca (Sil, 22/11/2026): o "CMS" da loja white label (lojas_marca, site
// próprio da marca). A dona troca o título dos carrosséis, os banners e a capa das
// coleções sem pedir pra ninguém. Só aparece pra conta que tem loja da marca; a
// Vitrine online (/catalogo) é outra loja, no endereço da Pólia.

// Abas da tela (30/11/2026, Sil: "o cms da loja fosse divido em tabs, dentro da mesma
// página"). A aba aberta fica no endereço (?aba=banners), pra voltar nela depois.
const ABAS = [
  { id: "status", nome: "Status da loja" },
  { id: "identidade", nome: "Nome e logo" },
  { id: "banners", nome: "Banners" },
  { id: "carrosseis", nome: "Carrosséis" },
  { id: "colecoes", nome: "Coleções" },
  { id: "cupons", nome: "Cupons" },
] as const;
type Aba = (typeof ABAS)[number]["id"];
const ehAba = (v: unknown): v is Aba => ABAS.some((a) => a.id === v);

export const Route = createFileRoute("/_authenticated/loja-da-marca")({
  validateSearch: (s: Record<string, unknown>): { aba?: Aba } =>
    ehAba(s.aba) ? { aba: s.aba } : {},
  head: () => ({
    meta: [
      { title: "Loja da marca · Pólia One" },
      {
        name: "description",
        content: "Títulos, banners e capas da página inicial da loja da marca.",
      },
    ],
  }),
  component: LojaDaMarcaPage,
});

const INPUT =
  "w-full rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3 py-2.5 text-[15px] text-[var(--ink)] focus-visible:outline-2 focus-visible:outline-[var(--secondary-text)]";

function Secao({
  titulo,
  texto,
  children,
}: {
  titulo: string;
  texto?: string;
  children: ReactNode;
}) {
  return (
    <section className="space-y-4 rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-4 sm:p-6">
      <div>
        <h2 className="font-cabinet text-[20px] font-bold text-[var(--ink)]">{titulo}</h2>
        {texto && <p className="mt-1 font-sans text-[13px] text-[var(--ink-soft)]">{texto}</p>}
      </div>
      {children}
    </section>
  );
}

function LojaDaMarcaPage() {
  const { user } = useSupabaseSession();
  const userId = user?.id;
  const qc = useQueryClient();
  const conteudo = useConteudoDaLojaDaMarca(userId);
  const { aba = "status" } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const [titulos, setTitulos] = useState<Record<BlocoComTitulo, TituloDoBloco> | null>(null);
  const [banners, setBanners] = useState<BannerNaTela[]>([]);
  const [painel, setPainel] = useState<PainelDaLoja | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  // Carrega o formulário uma vez só. Cada banner salva sozinho (30/11/2026): reler o banco
  // depois de salvar um banner não pode apagar o que está sendo editado nos outros.
  const carregou = useRef(false);
  useEffect(() => {
    if (!conteudo.data || carregou.current) return;
    carregou.current = true;
    setTitulos(conteudo.data.titulos);
    setBanners(bannersParaTela(conteudo.data.banners));
    setPainel(conteudo.data.painel);
  }, [conteudo.data]);

  if (conteudo.isError)
    return (
      <PaginaLogada eyebrow="Loja da marca" titulo="A página inicial da loja." largura="larga">
        <BlockError
          message="A Pólia One não conseguiu abrir a loja agora."
          onRetry={() => conteudo.refetch()}
        />
      </PaginaLogada>
    );
  if (conteudo.isLoading || !userId)
    return (
      <PaginaLogada eyebrow="Loja da marca" titulo="A página inicial da loja." largura="larga">
        <div className="h-40 animate-pulse rounded-xl bg-[var(--surface)] motion-reduce:animate-none" />
      </PaginaLogada>
    );
  if (!conteudo.data)
    return (
      <PaginaLogada eyebrow="Loja da marca" titulo="A página inicial da loja." largura="larga">
        <Vazio
          titulo="Esta conta não tem loja da marca."
          texto="A loja da marca é montada pelo Pólia Lab. A loja no endereço da Pólia fica em Vitrine online."
          acao={
            <LinkInterno href="/catalogo" className={BTN_ACAO}>
              Abrir a Vitrine online
            </LinkInterno>
          }
        />
      </PaginaLogada>
    );

  const dados = conteudo.data;
  const recarregar = () => qc.invalidateQueries({ queryKey: chaveConteudoDaLoja(userId) });
  const painelMudou = JSON.stringify(painel) !== JSON.stringify(dados.painel);
  const titulosMudaram = JSON.stringify(titulos) !== JSON.stringify(dados.titulos);
  const naoSalvo: Partial<Record<Aba, boolean>> = {
    banners: painelMudou || banners.some((c) => bannerMudou(dados.banners, c)),
    carrosseis: titulosMudaram,
  };

  /**
   * Grava no banco. Cada ação manda o que está salvo e troca só a parte dela: salvar um
   * banner não leva os outros cartões, nem os carrosséis, e vice-versa.
   */
  const gravar = async (mudanca: {
    titulos?: Record<BlocoComTitulo, TituloDoBloco>;
    banners?: BannerDaLoja[];
    painel?: PainelDaLoja;
  }): Promise<string | null> => {
    setSalvando(true);
    const r = await salvarVitrineDaLoja(
      mudanca.titulos ?? dados.titulos,
      mudanca.banners ?? dados.banners,
      mudanca.painel ?? dados.painel,
      { banners: dados.banners, painel: dados.painel },
    );
    setSalvando(false);
    if (r.error) return r.error;
    await recarregar();
    return null;
  };

  const salvarBanner = async (i: number): Promise<string | null> => {
    const card = banners[i];
    const problema = problemaDoBanner(card);
    if (problema) return problema;
    const novos = salvosComUm(dados.banners, card);
    if (novos.length > MAX_BANNERS_LOJA_MARCA)
      return `A loja leva até ${MAX_BANNERS_LOJA_MARCA} banners. Exclua um antes de salvar este.`;
    const erroDoBanco = await gravar({ banners: novos });
    if (erroDoBanco) return erroDoBanco;
    setBanners((atual) =>
      atual.map((c, k) =>
        k === i && c.imagemPath === card.imagemPath ? { ...c, origem: card.imagemPath } : c,
      ),
    );
    toastSucesso(
      card.origem
        ? "Banner salvo. Em até 1 minuto a loja mostra a mudança."
        : "Banner salvo. Em até 1 minuto ele aparece na loja.",
    );
    return null;
  };

  /** Lixeira: grava na hora. Banner novo, que nunca foi salvo, só sai da tela. */
  const excluirBanner = async (i: number): Promise<boolean> => {
    const card = banners[i];
    if (bannerEstaNoBanco(dados.banners, card)) {
      const erroDoBanco = await gravar({ banners: salvosSemUm(dados.banners, card) });
      if (erroDoBanco) {
        toastErro(erroDoBanco);
        return false;
      }
      toastSucesso("Banner excluído. Em até 1 minuto ele sai da loja.");
    }
    setBanners((atual) => atual.filter((_, k) => k !== i));
    return true;
  };

  /** Setas: a ordem vale na hora (só entre banners já salvos). */
  const moverBanner = async (i: number, d: -1 | 1) => {
    const antes = banners;
    const nova = [...banners];
    [nova[i], nova[i + d]] = [nova[i + d], nova[i]];
    setBanners(nova);
    const erroDoBanco = await gravar({ banners: salvosNaOrdem(dados.banners, nova) });
    if (erroDoBanco) {
      setBanners(antes);
      toastErro(erroDoBanco);
    }
  };

  const salvarBannerComTexto = async (): Promise<string | null> => {
    if (!painel) return null;
    const problema = problemaDoPainel(painel);
    if (problema) return problema;
    const erroDoBanco = await gravar({ painel });
    if (erroDoBanco) return erroDoBanco;
    toastSucesso("Banner com texto salvo. Em até 1 minuto a loja mostra a mudança.");
    return null;
  };

  /** Lixeira do banner com texto: só esconde, o título, o texto e a imagem ficam guardados. */
  const mostrarBannerComTexto = async (mostrar: boolean): Promise<boolean> => {
    const novo = { ...dados.painel, mostrar };
    const erroDoBanco = await gravar({ painel: novo });
    if (erroDoBanco) {
      toastErro(erroDoBanco);
      return false;
    }
    setPainel(novo);
    toastSucesso(
      mostrar
        ? "O banner com texto voltou. Em até 1 minuto ele aparece na loja."
        : "Banner excluído. Em até 1 minuto ele sai da loja.",
    );
    return true;
  };

  const salvarCarrosseis = async () => {
    if (!titulos) return;
    const problema = problemaParaSalvar(titulos, []);
    setErro(problema);
    if (problema) return;
    const erroDoBanco = await gravar({ titulos });
    if (erroDoBanco) return setErro(erroDoBanco);
    toastSucesso("Carrosséis salvos. Em até 1 minuto a loja mostra os títulos novos.");
  };

  return (
    <PaginaLogada
      eyebrow="Loja da marca"
      titulo="A página inicial da loja."
      subtitulo="Cada aba cuida de uma parte do site da loja. Produto, preço, preço promocional, categoria e coleção de cada produto ficam em Produtos."
      largura="larga"
      acao={
        <a className={BTN_MIUDO} href={dados.endereco} target="_blank" rel="noopener">
          <ExternalLink size={14} aria-hidden="true" /> Ver a loja
        </a>
      }
    >
      <Tabs
        value={aba}
        onValueChange={(v) => {
          if (ehAba(v)) void navigate({ search: { aba: v }, replace: true });
        }}
        className="space-y-6"
      >
        <TabsList className="flex h-auto w-full justify-start gap-1 overflow-x-auto rounded-xl border border-[var(--line)] bg-[var(--surface)] p-1">
          {ABAS.map((a) => (
            <TabsTrigger
              key={a.id}
              value={a.id}
              className="min-h-11 shrink-0 rounded-lg px-4 font-sans text-[14px] font-medium text-[var(--ink-soft)] hover:text-[var(--ink)] focus-visible:ring-[var(--secondary-text)] data-[state=active]:bg-[var(--bg)] data-[state=active]:text-[var(--ink)] data-[state=active]:shadow-none data-[state=active]:ring-1 data-[state=active]:ring-[var(--line)]"
            >
              {a.nome}
              {naoSalvo[a.id] && (
                <>
                  <span
                    aria-hidden="true"
                    className="ml-2 inline-block h-2 w-2 rounded-full bg-[var(--secondary-text)]"
                  />
                  <span className="sr-only"> (não salvo)</span>
                </>
              )}
            </TabsTrigger>
          ))}
        </TabsList>

        {/* forceMount: o que foi digitado numa aba continua lá ao voltar pra ela. */}
        <TabsContent value="status" forceMount className="data-[state=inactive]:hidden">
          <AbertaOuEmBreve
            emBreveSalvo={dados.emBreve}
            fraseSalva={dados.fraseEmBreve}
            endereco={dados.endereco}
            token={dados.tokenDeTeste}
            aoSalvar={recarregar}
          />
        </TabsContent>

        <TabsContent value="identidade" forceMount className="data-[state=inactive]:hidden">
          <NomeELogo
            userId={userId}
            nomeSalvo={dados.nome}
            logoSalvo={dados.logoPath}
            aoSalvar={recarregar}
          />
        </TabsContent>

        <TabsContent value="banners" forceMount className="space-y-6 data-[state=inactive]:hidden">
          {painel && (
            <Banners
              userId={userId}
              banners={banners}
              salvos={dados.banners}
              salvando={salvando}
              onMudar={setBanners}
              onSalvar={salvarBanner}
              onExcluir={excluirBanner}
              onMover={moverBanner}
              painel={painel}
              painelMudou={painelMudou}
              onMudarPainel={setPainel}
              onSalvarPainel={salvarBannerComTexto}
              onMostrarPainel={mostrarBannerComTexto}
            />
          )}
        </TabsContent>

        <TabsContent
          value="carrosseis"
          forceMount
          className="space-y-6 data-[state=inactive]:hidden"
        >
          <Secao
            titulo="Títulos dos carrosséis"
            texto={`Até ${MAX_TITULO} caracteres. Vazio, a loja usa o título padrão.`}
          >
            {titulos &&
              titulosVisiveis(dados.blocos).map((t) => (
                <div
                  key={t.bloco}
                  className="grid gap-3 border-t border-[var(--line)] pt-4 first:border-t-0 first:pt-0 sm:grid-cols-2"
                >
                  <Campo label={`${t.nome}: título`}>
                    <input
                      className={INPUT}
                      value={titulos[t.bloco].titulo}
                      placeholder={t.padrao}
                      maxLength={MAX_TITULO}
                      onChange={(e) =>
                        setTitulos({
                          ...titulos,
                          [t.bloco]: { ...titulos[t.bloco], titulo: e.target.value },
                        })
                      }
                    />
                  </Campo>
                  <Campo label="Linha pequena em cima (opcional)">
                    <input
                      className={INPUT}
                      value={titulos[t.bloco].acima}
                      placeholder="Ex.: Para fechar o kit"
                      maxLength={MAX_TITULO}
                      onChange={(e) =>
                        setTitulos({
                          ...titulos,
                          [t.bloco]: { ...titulos[t.bloco], acima: e.target.value },
                        })
                      }
                    />
                  </Campo>
                </div>
              ))}
          </Secao>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              className={BTN_ACAO}
              onClick={() => void salvarCarrosseis()}
              disabled={salvando || !titulosMudaram}
            >
              {salvando ? "Salvando..." : "Salvar carrosséis"}
            </button>
            {erro ? (
              <p role="alert" className="font-sans text-[13px] text-[var(--danger)]">
                {erro}
              </p>
            ) : (
              titulosMudaram && (
                <p className="font-sans text-[12px] text-[var(--muted)]">
                  A loja só muda depois de "Salvar carrosséis".
                </p>
              )
            )}
          </div>
        </TabsContent>

        <TabsContent value="colecoes" forceMount className="data-[state=inactive]:hidden">
          <CapasDasColecoes userId={userId} />
        </TabsContent>

        <TabsContent value="cupons" forceMount className="data-[state=inactive]:hidden">
          <CuponsDeDesconto
            userId={userId}
            texto="A compradora digita o código na hora de finalizar a compra e vê o desconto antes de pagar. Vale só nos produtos, nunca no frete, e o uso conta quando o pagamento entra. Os cupons são os mesmos da Vitrine online: o código vale nas duas lojas e os usos somam juntos."
          />
        </TabsContent>
      </Tabs>
    </PaginaLogada>
  );
}

/** Botão de salvar de um banner só, com o aviso de mudança pendente e o erro dele. */
function SalvarUmBanner({
  mudou,
  novo,
  salvando,
  onSalvar,
}: {
  mudou: boolean;
  novo: boolean;
  salvando: boolean;
  onSalvar: () => Promise<string | null>;
}) {
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const salvar = async () => {
    setOcupado(true);
    const e = await onSalvar();
    setOcupado(false);
    setErro(e);
  };
  return (
    <div className="flex flex-wrap items-center gap-3 border-t border-[var(--line)] pt-3">
      <button
        type="button"
        className={BTN_ACAO}
        onClick={() => void salvar()}
        disabled={!mudou || salvando}
      >
        {ocupado ? "Salvando..." : "Salvar este banner"}
      </button>
      {erro ? (
        <p role="alert" className="font-sans text-[13px] text-[var(--danger)]">
          {erro}
        </p>
      ) : (
        mudou && (
          <p className="font-sans text-[12px] text-[var(--muted)]">
            {novo
              ? "Novo: só aparece na loja depois de salvar."
              : "Mudança ainda não salva: a loja segue como estava."}
          </p>
        )
      )}
    </div>
  );
}

/**
 * Banner com texto (30/11/2026): o primeiro slide do topo da loja, com chamada, texto,
 * imagem e o botão "Ver produtos". No banco é o painel de abertura (conteudo.chamada,
 * subchamada, capa_path, mostrar_painel), mas pra quem usa é um banner como os outros:
 * fica na mesma lista, com a mesma lixeira e o próprio "Salvar este banner".
 */
function BannerComTexto({
  userId,
  painel,
  mudou,
  salvando,
  onMudar,
  onSalvar,
  onExcluir,
}: {
  userId: string;
  painel: PainelDaLoja;
  mudou: boolean;
  salvando: boolean;
  onMudar: (p: PainelDaLoja) => void;
  onSalvar: () => Promise<string | null>;
  onExcluir: () => Promise<boolean>;
}) {
  const [subindo, setSubindo] = useState(false);
  const mudar = (m: Partial<PainelDaLoja>) => onMudar({ ...painel, ...m });
  const subir = async (arquivo: File) => {
    setSubindo(true);
    const r = await subirImagemDaLoja(userId, arquivo, "capa");
    setSubindo(false);
    if (r.error || !r.path)
      return toastErro(r.error ?? "A Pólia One não conseguiu subir a imagem agora.");
    mudar({ capaPath: r.path });
  };
  const semChamada = !painel.chamada.trim();

  return (
    <li className="space-y-3 rounded-xl border border-[var(--line)] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-sans text-[14px] font-medium text-[var(--ink)]">
          Banner com texto
          <span className="ml-2 font-normal text-[var(--ink-soft)]">
            sempre o primeiro, com o botão "Ver produtos"
          </span>
        </p>
        <div className="flex flex-wrap items-center justify-end gap-1">
          <ExcluirComConfirmacao
            rotulo="Excluir o banner com texto"
            pergunta="Excluir este banner da loja? Ele sai na hora."
            onConfirmar={onExcluir}
          />
        </div>
      </div>
      <div className="grid gap-6 sm:grid-cols-[auto_1fr] sm:items-start">
        <figure className="space-y-2">
          {painel.capaPath ? (
            <img
              src={urlDaImagemDaLoja(painel.capaPath)}
              alt="Imagem atual do banner com texto"
              className="h-24 w-40 rounded-lg border border-[var(--line)] object-contain"
            />
          ) : (
            <div className="flex h-24 w-40 items-center justify-center rounded-lg border border-dashed border-[var(--line)] px-2 text-center font-sans text-[11px] text-[var(--muted)]">
              Sem imagem
            </div>
          )}
          <figcaption className="flex flex-wrap items-center gap-2 font-sans text-[12px] text-[var(--ink-soft)]">
            Imagem ao lado do texto
            <EscolherImagem
              rotulo={painel.capaPath ? "Trocar" : "Subir"}
              ocupado={subindo}
              onArquivo={(f) => void subir(f)}
            />
            {painel.capaPath && !subindo && (
              <button
                type="button"
                className="min-h-11 px-1 font-medium text-[var(--secondary-text)] hover:underline"
                onClick={() => mudar({ capaPath: null })}
              >
                Tirar
              </button>
            )}
          </figcaption>
        </figure>
        <div className="space-y-3">
          <Campo
            label="Título"
            hint={`Até ${MAX_CHAMADA} caracteres.`}
            error={semChamada ? "Escreva o título, ou exclua este banner." : undefined}
          >
            <input
              className={INPUT}
              value={painel.chamada}
              maxLength={MAX_CHAMADA}
              onChange={(e) => mudar({ chamada: e.target.value })}
              placeholder="Ex.: Presentes personalizados para quem você ama"
            />
          </Campo>
          <Campo
            label="Texto embaixo do título (opcional)"
            hint={`Até ${MAX_SUBCHAMADA} caracteres.`}
          >
            <textarea
              className={`${INPUT} min-h-20`}
              value={painel.subchamada}
              maxLength={MAX_SUBCHAMADA}
              onChange={(e) => mudar({ subchamada: e.target.value })}
            />
          </Campo>
        </div>
      </div>
      <SalvarUmBanner
        mudou={mudou}
        novo={false}
        salvando={salvando || subindo}
        onSalvar={onSalvar}
      />
    </li>
  );
}

/**
 * Aberta ou Em breve (27/11/2026, Sil): com Em breve, o site mostra só o logo e a frase
 * e ninguém compra. O link de teste abre a loja inteira no navegador de quem tem ele.
 */
function AbertaOuEmBreve({
  emBreveSalvo,
  fraseSalva,
  endereco,
  token,
  aoSalvar,
}: {
  emBreveSalvo: boolean;
  fraseSalva: string;
  endereco: string;
  token: string;
  aoSalvar: () => Promise<unknown>;
}) {
  const nome = useId();
  const [emBreve, setEmBreve] = useState(emBreveSalvo);
  const [frase, setFrase] = useState(fraseSalva);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);
  const [confirmarTroca, setConfirmarTroca] = useState(false);
  const [trocando, setTrocando] = useState(false);

  useEffect(() => {
    setEmBreve(emBreveSalvo);
    setFrase(fraseSalva);
  }, [emBreveSalvo, fraseSalva]);

  const mudou = emBreve !== emBreveSalvo || frase.trim() !== fraseSalva.trim();
  const problema = problemaDaFraseEmBreve(frase);
  const link = linkDeTeste(endereco, token);

  const salvar = async () => {
    if (problema) return setErro(problema);
    setErro(null);
    setSalvando(true);
    const r = await salvarEmBreve(emBreve, frase);
    setSalvando(false);
    if (r.error) return setErro(r.error);
    toastSucesso(
      emBreve
        ? "Salvo. Em até 1 minuto o site mostra a página Em breve."
        : "Salvo. Em até 1 minuto a loja abre pra todo mundo.",
    );
    await aoSalvar();
  };

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 1500);
    } catch {
      toastErro("A Pólia One não conseguiu copiar. Selecione o link e copie à mão.");
    }
  };

  const trocar = async () => {
    setTrocando(true);
    const r = await trocarLinkDeTeste();
    setTrocando(false);
    setConfirmarTroca(false);
    if (r.error) return toastErro(r.error);
    toastSucesso("Link novo pronto. O de antes já não abre a loja.");
    await aoSalvar();
  };

  const opcao = (valor: boolean, titulo: string, texto: string) => (
    <label
      className={`flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border p-3 ${
        emBreve === valor
          ? "border-[var(--secondary-text)] bg-[var(--surface)]"
          : "border-[var(--line)] bg-[var(--bg)]"
      }`}
    >
      <input
        type="radio"
        name={nome}
        className="mt-1 h-4 w-4 accent-[var(--secondary-text)]"
        checked={emBreve === valor}
        onChange={() => setEmBreve(valor)}
      />
      <span>
        <span className="block font-sans text-[15px] font-semibold text-[var(--ink)]">
          {titulo}
        </span>
        <span className="block font-sans text-[13px] text-[var(--ink-soft)]">{texto}</span>
      </span>
    </label>
  );

  const LINK_TEXTO =
    "min-h-11 px-1 font-sans text-[13px] font-medium text-[var(--secondary-text)] hover:underline";

  return (
    <Secao
      titulo="Loja aberta ou Em breve"
      texto="Em breve fecha o site: quem entra vê só o logo, a frase e o Instagram da loja, e nenhum produto aparece nem pode ser comprado."
    >
      <fieldset className="grid gap-3 sm:grid-cols-2">
        <legend className="sr-only">Situação da loja</legend>
        {opcao(false, "Aberta", "Todo mundo vê os produtos e compra.")}
        {opcao(true, "Em breve", "O site mostra a página Em breve.")}
      </fieldset>

      <Campo
        label="Frase da página Em breve"
        hint={`Até ${MAX_FRASE_EM_BREVE} caracteres. Vazia, a página escreve "Em breve.".`}
        error={problema ?? undefined}
      >
        <textarea
          className={`${INPUT} min-h-20`}
          value={frase}
          maxLength={MAX_FRASE_EM_BREVE + 20}
          placeholder="Ex.: A loja abre em dezembro. Até lá, os bastidores ficam no Instagram."
          onChange={(e) => setFrase(e.target.value)}
        />
      </Campo>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          className={BTN_ACAO}
          onClick={() => void salvar()}
          disabled={salvando || !mudou || !!problema}
        >
          {salvando ? "Salvando..." : "Salvar"}
        </button>
        {erro && (
          <p role="alert" className="font-sans text-[13px] text-[var(--danger)]">
            {erro}
          </p>
        )}
        {mudou && !salvando && !erro && (
          <p className="font-sans text-[12px] text-[var(--muted)]">
            O site só muda depois de "Salvar".
          </p>
        )}
      </div>

      <div className="space-y-2 border-t border-[var(--line)] pt-4">
        <h3 className="font-sans text-[15px] font-semibold text-[var(--ink)]">Seu link de teste</h3>
        <p className="font-sans text-[13px] text-[var(--ink-soft)]">
          Com a loja em Em breve, este link abre a loja inteira no navegador onde for aberto, por 30
          dias, com uma faixa avisando que é prévia. Dá pra comprar de verdade por ele. Não mande
          pra ninguém: quem tiver o link vê a loja.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <input
            className={`${INPUT} min-w-0 flex-1 font-mono text-[13px]`}
            value={link}
            readOnly
            aria-label="Link de teste da loja"
            onFocus={(e) => e.currentTarget.select()}
          />
          <button type="button" className={BTN_MIUDO} onClick={() => void copiar()}>
            {copiado ? (
              <Check size={14} aria-hidden="true" />
            ) : (
              <Copy size={14} aria-hidden="true" />
            )}
            {copiado ? "Copiado" : "Copiar link"}
          </button>
          <a className={BTN_MIUDO} href={link} target="_blank" rel="noopener noreferrer">
            <ExternalLink size={14} aria-hidden="true" /> Abrir
          </a>
        </div>
        {confirmarTroca ? (
          <div
            className="flex flex-wrap items-center gap-3"
            role="group"
            aria-label="Confirmar troca do link"
          >
            <p className="font-sans text-[13px] text-[var(--ink)]">
              O link de agora para de abrir a loja, inclusive onde já foi aberto. Trocar?
            </p>
            <button
              type="button"
              className={BTN_MIUDO}
              onClick={() => void trocar()}
              disabled={trocando}
            >
              {trocando ? "Trocando..." : "Trocar o link"}
            </button>
            <button
              type="button"
              className={LINK_TEXTO}
              onClick={() => setConfirmarTroca(false)}
              disabled={trocando}
            >
              Cancelar
            </button>
          </div>
        ) : (
          <button type="button" className={LINK_TEXTO} onClick={() => setConfirmarTroca(true)}>
            Gerar um link novo
          </button>
        )}
      </div>
    </Secao>
  );
}

const MAX_NOME_LOJA = 80;

/**
 * Nome e logo da loja (24/11/2026, Sil): moram aqui, não em Configurações. O
 * Logo e cor de Configurações vale pro orçamento e pra Vitrine online.
 */
function NomeELogo({
  userId,
  nomeSalvo,
  logoSalvo,
  aoSalvar,
}: {
  userId: string;
  nomeSalvo: string;
  logoSalvo: string | null;
  aoSalvar: () => Promise<unknown>;
}) {
  const [nome, setNome] = useState(nomeSalvo);
  const [logo, setLogo] = useState<string | null>(logoSalvo);
  const [subindo, setSubindo] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    setNome(nomeSalvo);
    setLogo(logoSalvo);
  }, [nomeSalvo, logoSalvo]);

  const mudou = nome.trim() !== nomeSalvo || logo !== logoSalvo;
  const nomeVazio = !nome.trim();

  const subir = async (arquivo: File) => {
    setSubindo(true);
    const r = await subirImagemDaLoja(userId, arquivo, "logo");
    setSubindo(false);
    if (r.error || !r.path)
      return toastErro(r.error ?? "A Pólia One não conseguiu subir o logo agora.");
    setLogo(r.path);
  };

  const salvar = async () => {
    if (nomeVazio) return setErro("Escreva o nome da loja.");
    setErro(null);
    setSalvando(true);
    const r = await salvarIdentidadeDaLoja(userId, nome, logo, logoSalvo);
    setSalvando(false);
    if (r.error) return setErro(r.error);
    toastSucesso("Nome e logo salvos. A loja já mostra o que mudou.");
    await aoSalvar();
  };

  return (
    <Secao
      titulo="Nome e logo da loja"
      texto="Aparecem no topo e no rodapé do site da loja. São só desta loja: o logo de Configurações continua valendo pro orçamento e pra Vitrine online."
    >
      <div className="grid gap-6 sm:grid-cols-[auto_1fr] sm:items-start">
        <figure className="space-y-2">
          <div className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-lg border border-[var(--line)] bg-white">
            {logo ? (
              <img
                src={urlDaImagemDaLoja(logo)}
                alt="Logo atual da loja"
                className="h-full w-full object-contain"
              />
            ) : (
              <ImagePlus size={22} aria-hidden="true" className="text-[var(--muted)]" />
            )}
          </div>
          <figcaption className="flex flex-wrap items-center gap-2">
            <EscolherImagem
              rotulo={logo ? "Trocar logo" : "Subir logo"}
              ocupado={subindo}
              onArquivo={(f) => void subir(f)}
            />
            {logo && !subindo && (
              <button
                type="button"
                className="min-h-11 px-1 font-sans text-[13px] font-medium text-[var(--secondary-text)] hover:underline"
                onClick={() => setLogo(null)}
              >
                Tirar
              </button>
            )}
          </figcaption>
          <p className="font-sans text-[12px] text-[var(--muted)]">
            JPG, PNG ou WEBP até 5 MB. Sem logo, a loja escreve o nome.
          </p>
        </figure>
        <div className="space-y-3">
          <Campo
            label="Nome da loja"
            error={nomeVazio && mudou ? "Escreva o nome da loja." : undefined}
          >
            <input
              className={INPUT}
              value={nome}
              maxLength={MAX_NOME_LOJA}
              onChange={(e) => setNome(e.target.value)}
              placeholder="Ex.: Ateliê Florescer"
            />
          </Campo>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              className={BTN_ACAO}
              onClick={() => void salvar()}
              disabled={salvando || subindo || !mudou || nomeVazio}
            >
              {salvando ? "Salvando..." : "Salvar nome e logo"}
            </button>
            {erro && (
              <p role="alert" className="font-sans text-[13px] text-[var(--danger)]">
                {erro}
              </p>
            )}
          </div>
          {mudou && !salvando && (
            <p className="font-sans text-[12px] text-[var(--muted)]">
              A loja só muda depois de "Salvar nome e logo".
            </p>
          )}
        </div>
      </div>
    </Secao>
  );
}

/** Botão de arquivo acessível: o input fica escondido e o rótulo é o alvo. */
function EscolherImagem({
  rotulo,
  ocupado,
  onArquivo,
}: {
  rotulo: string;
  ocupado: boolean;
  onArquivo: (f: File) => void;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={input}
        id={id}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="sr-only"
        disabled={ocupado}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onArquivo(f);
          if (input.current) input.current.value = "";
        }}
      />
      <label htmlFor={id} className={`${BTN_MIUDO} ${ocupado ? "opacity-50" : "cursor-pointer"}`}>
        <ImagePlus size={14} aria-hidden="true" /> {ocupado ? "Subindo..." : rotulo}
      </label>
    </>
  );
}

function Banners({
  userId,
  banners,
  salvos,
  salvando,
  onMudar,
  onSalvar,
  onExcluir,
  onMover,
  painel,
  painelMudou,
  onMudarPainel,
  onSalvarPainel,
  onMostrarPainel,
}: {
  userId: string;
  banners: BannerNaTela[];
  salvos: BannerDaLoja[];
  salvando: boolean;
  onMudar: (b: BannerNaTela[]) => void;
  onSalvar: (i: number) => Promise<string | null>;
  onExcluir: (i: number) => Promise<boolean>;
  onMover: (i: number, d: -1 | 1) => Promise<void>;
  painel: PainelDaLoja;
  painelMudou: boolean;
  onMudarPainel: (p: PainelDaLoja) => void;
  onSalvarPainel: () => Promise<string | null>;
  onMostrarPainel: (mostrar: boolean) => Promise<boolean>;
}) {
  const [subindo, setSubindo] = useState<string | null>(null);

  const subir = async (chave: string, arquivo: File, aplicar: (path: string) => void) => {
    setSubindo(chave);
    const r = await subirImagemDaLoja(userId, arquivo, "banner");
    setSubindo(null);
    if (r.error || !r.path)
      return toastErro(r.error ?? "A Pólia One não conseguiu subir a imagem agora.");
    aplicar(r.path);
  };
  const mudar = (i: number, m: Partial<BannerDaLoja>) =>
    onMudar(banners.map((b, j) => (j === i ? { ...b, ...m } : b)));
  // As setas gravam na hora a ordem dos banners já salvos; banner novo fica no fim até salvar.
  const podeMover = (i: number, d: -1 | 1) => {
    const vizinho = banners[i + d];
    return (
      !!vizinho &&
      !salvando &&
      bannerEstaNoBanco(salvos, banners[i]) &&
      bannerEstaNoBanco(salvos, vizinho)
    );
  };

  return (
    <Secao
      titulo="Banners do topo"
      texto={`Até ${MAX_BANNERS_LOJA_MARCA}, passando sozinhos. Computador: imagem deitada, 1600 x 600 px. Celular (opcional): mais alta, 800 x 800 px. JPG, PNG ou WEBP até 5 MB.`}
    >
      {!banners.length && !painel.mostrar && (
        <p className="font-sans text-[13px] text-[var(--ink-soft)]">
          Sem nenhum banner de imagem, a loja mostra o banner com texto no topo, mesmo excluído.
        </p>
      )}
      <ol className="space-y-4">
        {painel.mostrar && (
          <BannerComTexto
            userId={userId}
            painel={painel}
            mudou={painelMudou}
            salvando={salvando}
            onMudar={onMudarPainel}
            onSalvar={onSalvarPainel}
            onExcluir={() => onMostrarPainel(false)}
          />
        )}
        {banners.map((b, i) => {
          const erroLink = problemaDoLink(b.link);
          const novo = !bannerEstaNoBanco(salvos, b);
          return (
            <li
              key={`${b.origem ?? "novo"}-${i}`}
              className="space-y-3 rounded-xl border border-[var(--line)] p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-sans text-[14px] font-medium text-[var(--ink)]">
                  Banner {i + 1}
                  {novo && <span className="ml-2 font-normal text-[var(--ink-soft)]">novo</span>}
                </p>
                <div className="flex flex-wrap items-center justify-end gap-1">
                  <button
                    type="button"
                    className={BTN_MIUDO}
                    onClick={() => void onMover(i, -1)}
                    disabled={!podeMover(i, -1)}
                    aria-label={`Subir o banner ${i + 1}`}
                  >
                    <ArrowUp size={14} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className={BTN_MIUDO}
                    onClick={() => void onMover(i, 1)}
                    disabled={!podeMover(i, 1)}
                    aria-label={`Descer o banner ${i + 1}`}
                  >
                    <ArrowDown size={14} aria-hidden="true" />
                  </button>
                  <ExcluirComConfirmacao
                    rotulo={`Excluir o banner ${i + 1}`}
                    pergunta={
                      novo
                        ? "Tirar este banner novo? Ele ainda não está na loja."
                        : "Excluir este banner da loja? Ele sai na hora."
                    }
                    onConfirmar={() => onExcluir(i)}
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-end gap-4">
                <figure className="space-y-2">
                  <img
                    src={urlDaImagemDaLoja(b.imagemPath)}
                    alt=""
                    className="h-24 w-64 max-w-full rounded-lg border border-[var(--line)] object-cover"
                  />
                  <figcaption className="flex items-center gap-2 font-sans text-[12px] text-[var(--ink-soft)]">
                    Computador
                    <EscolherImagem
                      rotulo="Trocar"
                      ocupado={subindo === `pc-${i}`}
                      onArquivo={(f) =>
                        void subir(`pc-${i}`, f, (p) => mudar(i, { imagemPath: p }))
                      }
                    />
                  </figcaption>
                </figure>
                <figure className="space-y-2">
                  {b.celularPath ? (
                    <img
                      src={urlDaImagemDaLoja(b.celularPath)}
                      alt=""
                      className="h-24 w-24 rounded-lg border border-[var(--line)] object-cover"
                    />
                  ) : (
                    <div className="flex h-24 w-24 items-center justify-center rounded-lg border border-dashed border-[var(--line)] px-2 text-center font-sans text-[11px] text-[var(--muted)]">
                      Usa a do computador
                    </div>
                  )}
                  <figcaption className="flex items-center gap-2 font-sans text-[12px] text-[var(--ink-soft)]">
                    Celular
                    <EscolherImagem
                      rotulo={b.celularPath ? "Trocar" : "Subir"}
                      ocupado={subindo === `cel-${i}`}
                      onArquivo={(f) =>
                        void subir(`cel-${i}`, f, (p) => mudar(i, { celularPath: p }))
                      }
                    />
                    {b.celularPath && (
                      <button
                        type="button"
                        className="min-h-11 px-1 font-medium text-[var(--secondary-text)] hover:underline"
                        onClick={() => mudar(i, { celularPath: null })}
                      >
                        Tirar
                      </button>
                    )}
                  </figcaption>
                </figure>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Campo
                  label="Link ao clicar (opcional)"
                  hint="Ex.: /categoria/natal ou /produtos"
                  error={erroLink ?? undefined}
                >
                  <input
                    className={INPUT}
                    value={b.link}
                    onChange={(e) => mudar(i, { link: e.target.value })}
                    maxLength={300}
                    placeholder="/produtos"
                  />
                </Campo>
                <Campo
                  label="O que o banner diz"
                  hint="Lido por quem usa leitor de tela. Escreva o texto da imagem."
                >
                  <input
                    className={INPUT}
                    value={b.alt}
                    onChange={(e) => mudar(i, { alt: e.target.value })}
                    maxLength={MAX_ALT}
                  />
                </Campo>
              </div>
              <SalvarUmBanner
                mudou={bannerMudou(salvos, b)}
                novo={novo}
                salvando={salvando || subindo !== null}
                onSalvar={() => onSalvar(i)}
              />
            </li>
          );
        })}
      </ol>
      {!painel.mostrar && (
        <button
          type="button"
          className="min-h-11 px-1 font-sans text-[13px] font-medium text-[var(--secondary-text)] hover:underline"
          onClick={() => void onMostrarPainel(true)}
          disabled={salvando}
        >
          Voltar o banner com texto
        </button>
      )}
      {banners.length < MAX_BANNERS_LOJA_MARCA && (
        <EscolherImagem
          rotulo={banners.length ? "Adicionar banner" : "Subir o primeiro banner"}
          ocupado={subindo === "novo"}
          onArquivo={(f) =>
            void subir("novo", f, (p) =>
              onMudar([
                ...banners,
                { imagemPath: p, celularPath: null, link: "", alt: "", origem: null },
              ]),
            )
          }
        />
      )}
      <p className="font-sans text-[12px] text-[var(--muted)]">
        Cada banner salva sozinho, no "Salvar este banner" dele. A lixeira e as setas valem na hora.
      </p>
    </Secao>
  );
}

function CapasDasColecoes({ userId }: { userId: string }) {
  const qc = useQueryClient();
  const colecoes = useColecoesDaLoja(userId);
  const [ocupada, setOcupada] = useState<string | null>(null);

  const trocar = async (c: ColecaoDaLoja, arquivo: File | null) => {
    setOcupada(c.id);
    let path: string | null = null;
    if (arquivo) {
      const up = await subirImagemDaLoja(userId, arquivo, "colecao");
      if (up.error || !up.path) {
        setOcupada(null);
        return toastErro(up.error ?? "A Pólia One não conseguiu subir a imagem agora.");
      }
      path = up.path;
    }
    const r = await trocarCapaDaColecao(c, path);
    setOcupada(null);
    if (r.error) return toastErro(r.error);
    toastSucesso(
      path ? `Capa de ${c.nome} trocada.` : `${c.nome} voltou pra foto do primeiro produto.`,
    );
    await qc.invalidateQueries({ queryKey: chaveColecoes(userId) });
  };

  return (
    <Secao
      titulo="Capas das coleções"
      texto="A imagem das bolinhas e dos cartões de Explore por coleção. Sem capa, a loja usa a foto do primeiro produto da coleção. Vale na hora, sem salvar."
    >
      {colecoes.isError ? (
        <BlockError
          message="A Pólia One não conseguiu ler as coleções."
          onRetry={() => colecoes.refetch()}
        />
      ) : colecoes.isLoading ? (
        <div className="h-24 animate-pulse rounded-xl bg-[var(--surface)] motion-reduce:animate-none" />
      ) : !colecoes.data?.length ? (
        <p className="font-sans text-[13px] text-[var(--ink-soft)]">
          Nenhuma coleção ainda. Crie em Produtos: abra um produto e, em "Coleção", escolha "+ Nova
          coleção".
        </p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {colecoes.data.map((c) => (
            <li
              key={c.id}
              className="flex items-center gap-3 rounded-xl border border-[var(--line)] p-3"
            >
              {c.capaPath ? (
                <img
                  src={urlDaImagemDaLoja(c.capaPath)}
                  alt=""
                  className="h-16 w-16 shrink-0 rounded-full border border-[var(--line)] object-cover"
                />
              ) : (
                <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full border border-dashed border-[var(--line)] text-center font-sans text-[10px] text-[var(--muted)]">
                  Foto do produto
                </div>
              )}
              <div className="min-w-0 space-y-1">
                <p className="truncate font-sans text-[14px] font-medium text-[var(--ink)]">
                  {c.nome}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <EscolherImagem
                    rotulo={c.capaPath ? "Trocar" : "Subir capa"}
                    ocupado={ocupada === c.id}
                    onArquivo={(f) => void trocar(c, f)}
                  />
                  {c.capaPath && (
                    <button
                      type="button"
                      className="min-h-11 px-1 font-sans text-[13px] font-medium text-[var(--secondary-text)] hover:underline"
                      onClick={() => void trocar(c, null)}
                      disabled={ocupada === c.id}
                    >
                      Tirar
                    </button>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Secao>
  );
}
