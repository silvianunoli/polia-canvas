import type { ReactNode } from "react";
import { Check, Plus, ShoppingBag } from "lucide-react";
import { Cartela, Janela, Label } from "@/components/site/ProdutoMock";
import { mensagemDoPedido, reais } from "@/lib/loja";
import { OFERTA_CATALOGO } from "@/lib/ofertaCatalogo";
import { precoDoExemplo, CALCULO_DE_EXEMPLO } from "@/components/landing/catalogo/calculoDeExemplo";
import type { LojaDeExemplo, ProdutoDeExemplo } from "@/components/landing/catalogo/conteudo";

/**
 * Telas da landing do catálogo virtual. Markup e não print, pelo mesmo motivo do
 * ProdutoMock: print desatualiza a cada deploy. Tudo o que aparece aqui existe na
 * loja real (src/routes/loja.*, components/loja), na configuração (/catalogo), em
 * Pedidos e na Calculadora. A loja é fictícia e vem do conteúdo da landing, então a
 * landing de outro segmento troca os produtos sem mexer nestas telas.
 *
 * A mensagem do pedido sai da função real (mensagemDoPedido): é o texto que a
 * cliente manda de verdade.
 */

type PropsDaLoja = { loja: LojaDeExemplo; className?: string };

const WHATSAPP_DE_EXEMPLO = "(11) 98888-0000";

const prazo = (dias: number) => `${dias} dias úteis`;

/** Foto quadrada de produto, com a dimensão escrita pra a página não pular. */
function FotoProduto({
  produto,
  prioridade = false,
}: {
  produto: ProdutoDeExemplo;
  prioridade?: boolean;
}) {
  return (
    <img
      src={produto.foto}
      alt=""
      width={360}
      height={360}
      loading={prioridade ? "eager" : "lazy"}
      decoding="async"
      className="aspect-square w-full bg-[var(--surface-pink)] object-cover"
    />
  );
}

function Monograma({ nome, className = "" }: { nome: string; className?: string }) {
  return (
    <span
      className={`grid flex-none place-items-center rounded-full bg-[var(--accent)] font-bold text-[var(--accent-ink)] ${className}`}
    >
      {nome.charAt(0)}
    </span>
  );
}

function Categorias({ nomes }: { nomes: string[] }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {nomes.map((c, i) => (
        <span
          key={c}
          className={`rounded-full px-2.5 py-1.5 text-[11px] leading-none ${
            i === 0
              ? "bg-[var(--ink)] text-[var(--bg)]"
              : "border border-[var(--line)] text-[var(--ink-soft)]"
          }`}
        >
          {c}
        </span>
      ))}
    </div>
  );
}

function GradeDeProdutos({
  loja,
  prioridade = false,
  className = "grid-cols-2",
}: {
  loja: LojaDeExemplo;
  prioridade?: boolean;
  className?: string;
}) {
  return (
    <div className={`grid gap-3 ${className}`}>
      {loja.produtos.map((p) => (
        <div key={p.nome} className="min-w-0">
          <div className="relative overflow-hidden rounded-lg">
            <FotoProduto produto={p} prioridade={prioridade} />
            {p.etiqueta && (
              <span className="absolute left-1.5 top-1.5 rounded-md bg-white px-1.5 py-1 text-[10px] font-semibold leading-none text-[var(--ink)]">
                {p.etiqueta}
              </span>
            )}
          </div>
          <p className="mt-2 truncate text-[12px] text-[var(--ink-soft)]">{p.nome}</p>
          <p className="text-[13px] font-semibold text-[var(--ink)]">{reais(p.preco)}</p>
        </div>
      ))}
    </div>
  );
}

function CampoLido({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <p className="min-w-0 rounded-lg border border-[var(--line)] px-3 py-2">
      <span className="block text-[11px] text-[var(--muted)]">{rotulo}</span>
      <span className="block truncate text-[13px] font-semibold text-[var(--ink)]">{valor}</span>
    </p>
  );
}

function BotaoFalso({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <p
      className={`rounded-xl border-[1.5px] border-[var(--ink)] bg-[var(--secondary)] px-4 py-3 text-center text-[14px] font-semibold text-[var(--secondary-ink)] ${className}`}
    >
      {children}
    </p>
  );
}

/* ───────────────────────────── o catálogo ───────────────────────────── */

/** Topo da landing: o catálogo como a cliente vê no celular. */
export function MockCatalogoCelular({ loja, className = "" }: PropsDaLoja) {
  return (
    <div
      role="img"
      aria-label={`Catálogo virtual da marca ${loja.nome} aberto no celular, com categorias, carrinho e quatro produtos com foto e preço.`}
      className={`w-full overflow-hidden rounded-[32px] border-[6px] border-[var(--ink)] bg-white ${className}`}
    >
      <div aria-hidden="true">
        <p className="bg-[var(--surface-pink)] px-3 py-2 text-center text-[11px] text-[var(--ink)]">
          Encomendas prontas em {prazo(loja.pedido.prazoDias)}
        </p>
        <div className="flex items-center justify-between gap-2 px-4 py-3">
          <span className="flex min-w-0 items-center gap-2">
            <Monograma nome={loja.nome} className="h-8 w-8 text-[13px]" />
            <span className="truncate text-[14px] font-semibold text-[var(--ink)]">
              {loja.nome}
            </span>
          </span>
          <span className="relative flex-none">
            <ShoppingBag className="h-5 w-5 text-[var(--ink)]" strokeWidth={1.7} />
            <span className="absolute -right-1.5 -top-1.5 grid h-4 w-4 place-items-center rounded-full bg-[var(--ink)] text-[10px] font-semibold leading-none text-[var(--bg)]">
              1
            </span>
          </span>
        </div>
        <div className="px-4 pb-4">
          <p className="mb-3 text-[19px] font-semibold leading-[1.2] tracking-[-0.01em] text-[var(--ink)]">
            {loja.chamada}
          </p>
          <Categorias nomes={loja.categorias} />
          <div className="mt-4">
            <GradeDeProdutos loja={loja} prioridade />
          </div>
        </div>
      </div>
    </div>
  );
}

/** O mesmo catálogo no computador, com a cara da marca. */
export function MockCatalogoComputador({ loja, className }: PropsDaLoja) {
  return (
    <Janela
      url={loja.endereco}
      label={`Catálogo da marca ${loja.nome} no computador: logo, aviso de prazo, categorias e os produtos com foto e preço.`}
      className={className}
    >
      <p className="-mx-4 -mt-4 bg-[var(--surface-pink)] px-4 py-2 text-center text-[12px] text-[var(--ink)] md:-mx-5 md:-mt-5">
        Encomendas prontas em {prazo(loja.pedido.prazoDias)}
      </p>
      <div className="mt-4 flex items-center justify-between gap-3">
        <span className="flex min-w-0 items-center gap-2.5">
          <Monograma nome={loja.nome} className="h-9 w-9 text-[14px]" />
          <span className="truncate text-[15px] font-semibold text-[var(--ink)]">{loja.nome}</span>
        </span>
        <ShoppingBag className="h-5 w-5 flex-none text-[var(--ink)]" strokeWidth={1.7} />
      </div>
      <p className="mb-4 mt-5 max-w-[20ch] text-[clamp(20px,2.2vw,28px)] font-semibold leading-[1.15] tracking-[-0.015em] text-[var(--ink)]">
        {loja.chamada}
      </p>
      <Categorias nomes={loja.categorias} />
      <div className="mt-4">
        <GradeDeProdutos loja={loja} className="grid-cols-2 sm:grid-cols-4" />
      </div>
    </Janela>
  );
}

/** Onde a dona dá a cara da marca ao catálogo (tela /catalogo). */
export function MockIdentidade({ loja, className }: PropsDaLoja) {
  const linha =
    "flex min-h-[52px] items-center justify-between gap-3 border-b border-dashed border-[var(--line)] py-2 last:border-b-0";
  const cores = [
    "bg-[var(--accent)]",
    "bg-[var(--secondary)]",
    "bg-[var(--cat-vendas)]",
    "bg-[var(--ink-soft)]",
  ];
  return (
    <Cartela
      label={`Tela da Pólia One onde a dona da marca ${loja.nome} personaliza o catálogo: logo, cor de destaque, capa e endereço do link.`}
      className={className}
    >
      <Label>A cara da sua marca</Label>
      <div className="mt-2 text-[13px] text-[var(--ink-soft)]">
        <div className={linha}>
          Logo
          <span className="flex items-center gap-2 font-semibold text-[var(--ink)]">
            <Monograma nome={loja.nome} className="h-8 w-8 text-[13px]" />
            {loja.nome}
          </span>
        </div>
        <div className={linha}>
          Cor de destaque
          <span className="flex gap-2.5 pr-1">
            {cores.map((cor, i) => (
              <i
                key={cor}
                className={`h-6 w-6 rounded-full ${cor} ${
                  i === 0 ? "ring-[1.5px] ring-[var(--ink)] ring-offset-2 ring-offset-white" : ""
                }`}
              />
            ))}
          </span>
        </div>
        <div className={linha}>
          Capa
          <img
            src={loja.produtos[0].foto}
            alt=""
            width={96}
            height={40}
            loading="lazy"
            decoding="async"
            className="h-10 w-24 rounded-md object-cover"
          />
        </div>
      </div>
      <p className="mt-3 truncate rounded-md bg-[var(--bg)] px-3 py-2.5 text-[12px] text-[var(--ink-soft)]">
        {loja.endereco}
      </p>
    </Cartela>
  );
}

/** Cadastro de um produto, com as quatro fotos e a categoria (tela /produtos). */
export function MockCadastroProduto({ loja, className }: PropsDaLoja) {
  const [principal] = loja.produtos;
  const vagas = OFERTA_CATALOGO.fotosPorProduto - 1;
  return (
    <Cartela
      label={`Cadastro de produtos na Pólia One: ${principal.nome} com espaço para quatro fotos e a categoria ${loja.categorias[1]}, e a lista dos outros produtos com o preço.`}
      className={className}
    >
      <Label>Produtos</Label>
      <div className="mt-3 grid grid-cols-4 gap-2">
        <div className="overflow-hidden rounded-lg">
          <FotoProduto produto={principal} />
        </div>
        {Array.from({ length: vagas }, (_, i) => (
          <span
            key={i}
            className="grid aspect-square place-items-center rounded-lg border border-dashed border-[var(--cat-admin)] text-[var(--muted)]"
          >
            <Plus className="h-4 w-4" strokeWidth={1.7} />
          </span>
        ))}
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <CampoLido rotulo="Nome" valor={principal.nome} />
        <CampoLido rotulo="Categoria" valor={loja.categorias[1]} />
      </div>
      <ul className="mt-3 flex list-none flex-col">
        {loja.produtos.slice(1).map((p) => (
          <li
            key={p.nome}
            className="flex items-center gap-3 border-t border-dashed border-[var(--line)] py-2.5 last:pb-0"
          >
            <span className="w-9 flex-none overflow-hidden rounded-md">
              <FotoProduto produto={p} />
            </span>
            <span className="min-w-0 flex-1 truncate text-[13px] text-[var(--ink)]">{p.nome}</span>
            <span className="text-[13px] font-semibold text-[var(--ink)]">{reais(p.preco)}</span>
          </li>
        ))}
      </ul>
    </Cartela>
  );
}

const CORES_DO_PRODUTO = [
  "bg-[var(--bg)]",
  "bg-[var(--cat-vendas)]",
  "bg-[var(--secondary)]",
  "bg-[var(--cat-admin)]",
];

/** Página do produto: opções de cor, prazo e o botão do carrinho. */
export function MockProdutoSobEncomenda({ loja, className }: PropsDaLoja) {
  const [p] = loja.produtos;
  const { cor, outrasCores, prazoDias } = loja.pedido;
  return (
    <Cartela
      label={`Página do produto ${p.nome} no catálogo: foto, preço de ${reais(p.preco)}, cor ${cor} escolhida entre ${outrasCores.length + 1}, feito sob encomenda e pronto em ${prazo(prazoDias)}.`}
      className={className}
    >
      <img
        src={p.foto}
        alt=""
        width={480}
        height={360}
        loading="lazy"
        decoding="async"
        className="aspect-[4/3] w-full rounded-xl object-cover"
      />
      <div className="mt-4 flex items-baseline justify-between gap-3">
        <p className="text-[17px] font-semibold text-[var(--ink)]">{p.nome}</p>
        <p className="text-[17px] font-semibold text-[var(--ink)]">{reais(p.preco)}</p>
      </div>
      <p className="mt-1 text-[13px] text-[var(--ink-soft)]">
        Feito sob encomenda · pronto em {prazo(prazoDias)}
      </p>
      <p className="mt-4 text-[13px] text-[var(--ink-soft)]">
        Cor: <b className="font-semibold text-[var(--ink)]">{cor}</b>
      </p>
      <div className="mt-2 flex gap-3">
        {[cor, ...outrasCores].map((nome, i) => (
          <i
            key={nome}
            className={`h-8 w-8 rounded-full border border-[var(--line)] ${CORES_DO_PRODUTO[i % CORES_DO_PRODUTO.length]} ${
              i === 0 ? "ring-[1.5px] ring-[var(--ink)] ring-offset-2 ring-offset-white" : ""
            }`}
          />
        ))}
      </div>
      <BotaoFalso className="mt-5">Adicionar ao carrinho</BotaoFalso>
    </Cartela>
  );
}

/** O carrinho da loja, com os dois campos que a cliente preenche. */
export function MockCarrinho({ loja, className }: PropsDaLoja) {
  const itens = [
    { produto: loja.produtos[0], detalhe: loja.pedido.cor, quantidade: 1 },
    { produto: loja.produtos[2], detalhe: "Lavanda", quantidade: 2 },
  ];
  const total = itens.reduce((s, i) => s + i.produto.preco * i.quantidade, 0);
  return (
    <Cartela
      label={`Carrinho do catálogo com 1 ${itens[0].produto.nome} e 2 ${itens[1].produto.nome}, total de ${reais(total)}, e os campos de nome e WhatsApp da cliente.`}
      className={className}
    >
      <Label>Seu carrinho</Label>
      <ul className="mt-2 flex list-none flex-col">
        {itens.map(({ produto, detalhe, quantidade }) => (
          <li
            key={produto.nome}
            className="flex items-center gap-3 border-b border-dashed border-[var(--line)] py-3"
          >
            <span className="w-12 flex-none overflow-hidden rounded-md">
              <FotoProduto produto={produto} />
            </span>
            <span className="min-w-0 flex-1">
              <b className="block truncate text-[14px] font-semibold text-[var(--ink)]">
                {produto.nome}
              </b>
              <span className="block truncate text-[12px] text-[var(--muted)]">{detalhe}</span>
            </span>
            <span className="flex-none text-[13px] text-[var(--ink-soft)]">
              {quantidade} × {reais(produto.preco)}
            </span>
          </li>
        ))}
      </ul>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <CampoLido rotulo="Nome" valor={loja.pedido.cliente} />
        <CampoLido rotulo="WhatsApp" valor={WHATSAPP_DE_EXEMPLO} />
      </div>
      <BotaoFalso className="mt-3">Confirmar pedido · {reais(total)}</BotaoFalso>
    </Cartela>
  );
}

/* ───────────────────────────── as mensagens ───────────────────────────── */

const CONVERSAS = [
  { nome: "Carla", hora: "09:12" },
  { nome: "Bia", hora: "10:40" },
  { nome: "Renata", hora: "13:05" },
  { nome: "Júlia", hora: "18:27" },
  { nome: "Patrícia", hora: "22:51" },
];

/** A caixa de entrada com as perguntas de todo dia, uma por conversa. */
export function CaixaDeEntrada({
  perguntas,
  className = "",
}: {
  perguntas: string[];
  className?: string;
}) {
  return (
    <div className={`rounded-[24px] border border-[var(--line)] bg-white p-2 ${className}`}>
      <p
        aria-hidden="true"
        className="flex items-center justify-between px-3 pb-3 pt-3 text-[15px] font-semibold text-[var(--ink)] md:px-4"
      >
        Conversas
        <span className="rounded-full bg-[var(--secondary-light)] px-2.5 py-1.5 text-[12px] leading-none">
          {perguntas.length} não lidas
        </span>
      </p>
      <ul className="list-none">
        {perguntas.map((p, i) => {
          const { nome, hora } = CONVERSAS[i % CONVERSAS.length];
          return (
            <li
              key={p}
              className="flex items-center gap-3 border-t border-[var(--line)] px-3 py-3.5 md:px-4"
            >
              <span
                aria-hidden="true"
                className={`grid h-11 w-11 flex-none place-items-center rounded-full text-[15px] font-semibold text-[var(--ink)] ${
                  i % 2 ? "bg-[var(--surface-pink)]" : "bg-[var(--secondary-light)]"
                }`}
              >
                {nome.charAt(0)}
              </span>
              <span className="min-w-0 flex-1">
                <span aria-hidden="true" className="block text-[13px] text-[var(--muted)]">
                  {nome}
                </span>
                <span className="block text-[16px] font-semibold leading-[1.35] text-[var(--ink)]">
                  “{p}”
                </span>
              </span>
              <span aria-hidden="true" className="flex-none text-[12px] text-[var(--muted)]">
                {hora}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

const HORAS_DA_CONVERSA = ["10:02", "10:31", "11:15", "14:48", "17:20"];

/** "Sem a Pólia One": a venda inteira em perguntas soltas, espalhadas pelo dia. */
export function ConversaSolta({ mensagens }: { mensagens: string[] }) {
  return (
    <ul className="flex h-full list-none flex-col items-start justify-between gap-4">
      {mensagens.map((m, i) => (
        <li key={m}>
          <span className="block rounded-2xl rounded-bl-sm border border-[var(--line)] bg-white px-4 py-3 text-[17px] leading-[1.4] text-[var(--ink)] lg:px-5 lg:py-4 lg:text-[19px]">
            {m}
          </span>
          <span aria-hidden="true" className="ml-1 mt-1.5 block text-[12px] text-[var(--muted)]">
            {HORAS_DA_CONVERSA[i % HORAS_DA_CONVERSA.length]}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Texto da mensagem com os trechos entre asteriscos em negrito, como o WhatsApp mostra. */
function MensagemDoWhatsapp({ texto }: { texto: string }) {
  return texto.split("\n").map((linha, i) => {
    const negrito = linha.length > 2 && linha.startsWith("*") && linha.endsWith("*");
    return (
      <span key={i} className="block min-h-[0.6em]">
        {negrito ? <b className="font-semibold">{linha.slice(1, -1)}</b> : linha}
      </span>
    );
  });
}

/** "Com a Pólia One": um pedido só, completo, e a mensagem que chega no WhatsApp. */
export function MockPedidoOrganizado({ loja, className }: PropsDaLoja) {
  const [p] = loja.produtos;
  const { cliente, cor, prazoDias } = loja.pedido;
  const linhas = [
    ["Quantidade", "1"],
    ["Cor", cor],
    ["Prazo", prazo(prazoDias)],
  ];
  const mensagem = mensagemDoPedido(
    { nome: loja.nome, sinalPercentual: 0 },
    [{ nome: p.nome, variacao: cor, quantidade: 1, preco: p.preco }],
    { nome: cliente, whatsapp: WHATSAPP_DE_EXEMPLO },
  );
  return (
    <div
      role="img"
      aria-label={`Pedido ilustrativo organizado: 1 ${p.nome}, cor ${cor}, prazo de ${prazo(prazoDias)}, total de ${reais(p.preco)}. Embaixo, a mensagem do mesmo pedido no WhatsApp da loja.`}
      className={className}
    >
      <div aria-hidden="true">
        <div className="rounded-2xl border border-[var(--line)] bg-white p-5">
          <div className="flex items-center gap-4">
            <span className="w-16 flex-none overflow-hidden rounded-lg">
              <FotoProduto produto={p} />
            </span>
            <div className="min-w-0">
              <p className="text-[13px] text-[var(--muted)]">Pedido de {cliente}</p>
              <p className="text-[18px] font-semibold leading-tight text-[var(--ink)]">{p.nome}</p>
            </div>
          </div>
          <div className="mt-4">
            {linhas.map(([nome, valor]) => (
              <p
                key={nome}
                className="flex justify-between border-t border-dashed border-[var(--line)] py-2.5 text-[15px] text-[var(--ink-soft)]"
              >
                {nome}
                <b className="font-semibold text-[var(--ink)]">{valor}</b>
              </p>
            ))}
            <p className="flex items-baseline justify-between border-t border-[var(--ink)] pt-3 text-[15px] font-semibold text-[var(--ink)]">
              Total
              <span className="font-cabinet text-[26px] font-bold leading-none">
                {reais(p.preco)}
              </span>
            </p>
          </div>
        </div>
        <div className="ml-8 mt-3 rounded-2xl rounded-tr-sm bg-white px-4 py-3 text-[14px] leading-[1.5] text-[var(--ink)]">
          <span className="mb-1 block text-[12px] text-[var(--muted)]">No seu WhatsApp</span>
          {/* Espaço que não quebra: "R$" nunca fica sozinho no fim da linha. */}
          <MensagemDoWhatsapp texto={mensagem.replaceAll("R$ ", "R$\u00a0")} />
        </div>
      </div>
    </div>
  );
}

/** Aviso de pedido, em cima do celular do topo. */
export function AvisoDePedido({ loja, className = "" }: PropsDaLoja) {
  const [p] = loja.produtos;
  return (
    <div
      aria-hidden="true"
      className={`flex items-center gap-3 rounded-2xl border border-[var(--line)] bg-white p-3 pr-4 ${className}`}
    >
      <span className="grid h-10 w-10 flex-none place-items-center rounded-full bg-[var(--secondary)]">
        <Check className="h-5 w-5 text-[var(--secondary-ink)]" strokeWidth={2.2} />
      </span>
      <span className="text-[13px] leading-[1.35] text-[var(--ink-soft)]">
        <b className="block text-[14px] font-semibold text-[var(--ink)]">Pedido novo da loja</b>
        {p.nome}, {loja.pedido.cor.toLowerCase()} · {reais(p.preco)}
      </span>
    </div>
  );
}

/* ───────────────────────────── do lado da dona ───────────────────────────── */

/** O quadro de Pedidos: o que falta fazer, o que está em produção, o que já foi. */
export function MockPedidosDaSemana({ loja, className }: PropsDaLoja) {
  const pedidos = [
    {
      produto: loja.produtos[0],
      cliente: loja.pedido.cliente,
      quando: "entrega sexta",
      andamento: "A fazer",
      tom: "bg-[var(--line)]",
    },
    {
      produto: loja.produtos[3],
      cliente: "Bianca Reis",
      quando: "entrega quinta",
      andamento: "Em produção",
      tom: "bg-[var(--secondary-light)]",
    },
    {
      produto: loja.produtos[2],
      cliente: "Renata Alves",
      quando: "entregue ontem",
      andamento: "Entregue",
      tom: "bg-[var(--surface-pink)]",
    },
  ];
  return (
    <Cartela
      label={`Pedidos na Pólia One: ${pedidos
        .map((p) => `${p.produto.nome} de ${p.cliente}, ${p.andamento.toLowerCase()}`)
        .join("; ")}.`}
      className={className}
    >
      <Label>Pedidos · esta semana</Label>
      <ul className="mt-2 flex list-none flex-col">
        {pedidos.map((p) => (
          <li
            key={p.cliente}
            className="flex items-center gap-3 border-b border-dashed border-[var(--line)] py-3 last:border-b-0 last:pb-0"
          >
            <span className="w-11 flex-none overflow-hidden rounded-md">
              <FotoProduto produto={p.produto} />
            </span>
            <span className="min-w-0 flex-1">
              <b className="block truncate text-[14px] font-semibold text-[var(--ink)]">
                {p.cliente}
              </b>
              <span className="block truncate text-[12px] text-[var(--muted)]">
                {p.produto.nome}
              </span>
              <span className="block truncate text-[12px] text-[var(--muted)]">{p.quando}</span>
            </span>
            <span
              className={`flex-none rounded-md px-2.5 py-1.5 text-[12px] leading-none text-[var(--ink)] ${p.tom}`}
            >
              {p.andamento}
            </span>
          </li>
        ))}
      </ul>
    </Cartela>
  );
}

/** A Calculadora com os custos da peça e o preço que sai da conta. */
export function MockCalculadora({ loja, className }: PropsDaLoja) {
  const c = CALCULO_DE_EXEMPLO;
  const preco = reais(precoDoExemplo());
  const custos = [
    ["Matéria-prima / insumos", reais(c.materia)],
    ["Embalagem", reais(c.embalagem)],
    ["Outros custos diretos", reais(c.outros)],
    ["Taxa de maquininha", `${c.taxaPct}%`],
    ["Quanto quer lucrar", `${c.lucroPct}%`],
  ];
  return (
    <Cartela
      label={`Calculadora da Pólia One com os custos do produto ${loja.produtos[0].nome}: matéria-prima, embalagem, outros custos, taxa da maquininha e quanto quer lucrar. Preço sugerido de ${preco}.`}
      className={className}
    >
      <Label>Calculadora · {loja.produtos[0].nome}</Label>
      <div className="mt-2 text-[14px] text-[var(--ink-soft)]">
        {custos.map(([nome, valor]) => (
          <p
            key={nome}
            className="flex justify-between gap-3 border-b border-dashed border-[var(--line)] py-2.5"
          >
            {nome}
            <b className="font-semibold text-[var(--ink)]">{valor}</b>
          </p>
        ))}
      </div>
      <p className="mt-4 flex items-baseline justify-between gap-3 rounded-xl bg-[var(--surface)] px-4 py-3.5 text-[14px] text-[var(--ink)]">
        Preço sugerido
        <span className="font-cabinet text-[28px] font-bold leading-none">{preco}</span>
      </p>
    </Cartela>
  );
}
