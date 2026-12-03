import { Bell, Check, ShoppingBag } from "lucide-react";
import { Cartela, Janela, Label } from "@/components/site/ProdutoMock";
import { descontoDoDePor, mensagemDoPedido, reais } from "@/lib/loja";

/**
 * Telas da Vitrine online usadas na landing /vitrine-online (GRW-108, 02/12/2026).
 * Na landing o recurso se chama "Catálogo online" (Sil, 02/12/2026): os rótulos
 * daqui seguem a página, não o menu do sistema, que ainda diz "Vitrine online".
 *
 * Markup e não print, pelo mesmo motivo do ProdutoMock: print desatualiza a cada
 * deploy e não acompanha token. Tudo aqui existe na loja real (src/routes/loja.*,
 * components/loja) e na tela de configuração (/catalogo): aviso no topo, banner,
 * categorias, etiqueta de pronta entrega, preço de-por com selo, paleta com até 3
 * cores, sinal, cupom e a mensagem do pedido.
 *
 * Uma marca fictícia só, a Ana Aquarelas, com os produtos dos outros mocks do site
 * (caderno A5 a R$ 49, kit de 3 a R$ 147). O pedido de exemplo fecha a conta:
 * R$ 196 de subtotal, cupom de 10%, R$ 176,40 de total e 50% de sinal.
 *
 * As fotos são blocos de cor dos tokens: a página não inventa foto de produto.
 * A mensagem do WhatsApp sai da função real (mensagemDoPedido), então o texto é o
 * que a cliente manda de verdade.
 */

const LOJA = "Ana Aquarelas";
const ENDERECO = "one.usepolia.com.br/loja/ana-aquarelas";
const SINAL_PCT = 50;
const PRAZO = "5 dias úteis";
const CUPOM = { codigo: "AQUARELA10", pct: 10 };
const CORES_DO_KIT = "Cores 812 Hibisco + 806 Off White";

const round2 = (v: number) => Math.round(v * 100) / 100;

type ProdutoExemplo = {
  nome: string;
  preco: number;
  /** Preço de venda riscado, quando o produto está em promoção. */
  de?: number;
  /** Bloco de cor no lugar da foto. */
  tom: string;
  etiqueta?: string;
};

const PRODUTOS: ProdutoExemplo[] = [
  {
    nome: "Caderno de aquarela A5",
    preco: 49,
    tom: "bg-[var(--accent)]",
    etiqueta: "Pronta entrega",
  },
  { nome: "Kit 3 cadernos A5", preco: 147, tom: "bg-[var(--secondary-light)]" },
  { nome: "Agenda 2027 pintada à mão", preco: 71.2, de: 89, tom: "bg-[var(--surface-pink)]" },
  { nome: "Marcador de página", preco: 12, tom: "bg-[var(--cat-admin)]" },
];

/** A paleta da loja de exemplo: só tokens, nunca hex solto. */
const PALETA = [
  "bg-[var(--cat-vendas)]",
  "bg-[var(--bg)]",
  "bg-[var(--secondary)]",
  "bg-[var(--accent)]",
  "bg-[var(--secondary-light)]",
  "bg-[var(--ink-soft)]",
];

const ITENS_DO_PEDIDO = [
  { nome: "Kit 3 cadernos A5", variacao: CORES_DO_KIT, quantidade: 1, preco: 147 },
  { nome: "Caderno de aquarela A5", variacao: "Cor da foto", quantidade: 1, preco: 49 },
];
const SUBTOTAL = ITENS_DO_PEDIDO.reduce((s, i) => s + i.preco * i.quantidade, 0);
const DESCONTO = round2((SUBTOTAL * CUPOM.pct) / 100);
const TOTAL = round2(SUBTOTAL - DESCONTO);
const SINAL = round2((TOTAL * SINAL_PCT) / 100);

/** Preço como a loja mostra: de riscado e por, ou o preço sozinho. */
function PrecoLoja({ produto, grande = false }: { produto: ProdutoExemplo; grande?: boolean }) {
  const desconto = descontoDoDePor(produto.de ?? null, produto.preco);
  const tamanho = grande ? "text-[20px]" : "text-[12.5px]";
  if (!desconto || !produto.de) {
    return (
      <span className={`${tamanho} font-semibold text-[var(--ink)]`}>{reais(produto.preco)}</span>
    );
  }
  return (
    <span className="flex flex-wrap items-baseline gap-x-1.5">
      <s className={`${grande ? "text-[14px]" : "text-[11px]"} text-[var(--muted)]`}>
        {reais(produto.de)}
      </s>
      <span className={`${tamanho} font-semibold text-[var(--ink)]`}>{reais(produto.preco)}</span>
    </span>
  );
}

function SeloDesconto({ produto }: { produto: ProdutoExemplo }) {
  const desconto = descontoDoDePor(produto.de ?? null, produto.preco);
  if (!desconto) return null;
  return (
    <span className="rounded-md bg-[var(--ink)] px-1.5 py-0.5 text-[10px] font-semibold leading-none text-[var(--bg)]">
      -{desconto}%
    </span>
  );
}

/* ───────────────────────────── a vitrine ───────────────────────────── */

/** Topo da landing: a loja como a cliente vê no celular. */
export function MockVitrineCelular({ className = "" }: { className?: string }) {
  return (
    <div
      role="img"
      aria-label={`Catálogo online da marca ${LOJA} aberto no celular: aviso de prazo no topo, logo, banner, filtro por categoria e quatro produtos com preço, um em pronta entrega e um em promoção com 20% de desconto.`}
      className={`mx-auto w-full max-w-[300px] overflow-hidden rounded-[28px] border-[1.5px] border-[var(--ink)] bg-white ${className}`}
    >
      <div aria-hidden="true">
        <p className="bg-[var(--ink)] px-3 py-1.5 text-center text-[10.5px] text-[var(--bg)]">
          Encomendas prontas em {PRAZO}
        </p>
        <div className="flex items-center justify-between gap-2 border-b border-[var(--line)] px-3.5 py-2.5">
          <span className="flex min-w-0 items-center gap-2">
            <span className="grid h-7 w-7 flex-none place-items-center rounded-full bg-[var(--secondary)] text-[12px] font-bold text-[var(--secondary-ink)]">
              A
            </span>
            <span className="truncate text-[13px] font-semibold text-[var(--ink)]">{LOJA}</span>
          </span>
          <span className="relative flex-none">
            <ShoppingBag className="h-[18px] w-[18px] text-[var(--ink)]" strokeWidth={1.7} />
            <span className="absolute -right-1.5 -top-1.5 grid h-3.5 w-3.5 place-items-center rounded-full bg-[var(--ink)] text-[9px] font-semibold leading-none text-[var(--bg)]">
              2
            </span>
          </span>
        </div>

        <div className="px-3.5 pt-3">
          <div className="flex h-[76px] flex-col justify-end rounded-xl bg-[var(--surface-pink)] p-3">
            <p className="text-[13px] font-semibold leading-tight text-[var(--ink)]">
              Coleção nova
            </p>
            <span className="mt-1.5 flex gap-1">
              <i className="h-1 w-4 rounded-full bg-[var(--ink)]" />
              <i className="h-1 w-1 rounded-full bg-white" />
              <i className="h-1 w-1 rounded-full bg-white" />
            </span>
          </div>

          <div className="mt-3 flex gap-1.5">
            {["Todos", "Cadernos", "Agendas"].map((c, i) => (
              <span
                key={c}
                className={`rounded-full px-2.5 py-1 text-[10.5px] leading-none ${
                  i === 0
                    ? "bg-[var(--ink)] text-[var(--bg)]"
                    : "border border-[var(--line)] text-[var(--ink-soft)]"
                }`}
              >
                {c}
              </span>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 p-3.5">
          {PRODUTOS.map((p) => (
            <div key={p.nome} className="min-w-0">
              <div className={`relative aspect-square rounded-lg ${p.tom}`}>
                {p.etiqueta && (
                  <span className="absolute left-1.5 top-1.5 rounded-md bg-white px-1.5 py-0.5 text-[9.5px] font-semibold leading-none text-[var(--ink)]">
                    {p.etiqueta}
                  </span>
                )}
                <span className="absolute right-1.5 top-1.5">
                  <SeloDesconto produto={p} />
                </span>
              </div>
              <p className="mt-1.5 truncate text-[11.5px] text-[var(--ink-soft)]">{p.nome}</p>
              <PrecoLoja produto={p} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** A mesma loja no computador, com a cara da marca: aviso, logo, banner, chamada e paleta. */
export function MockCaraDaMarca({ className }: { className?: string }) {
  return (
    <Janela
      url={ENDERECO}
      label={`Topo do catálogo da marca ${LOJA}: aviso de prazo, logo e nome da loja, banner da coleção, a chamada escrita pela dona e a faixa com as cores da paleta.`}
      className={className}
    >
      <p className="-mx-4 -mt-4 bg-[var(--ink)] px-4 py-1.5 text-center text-[11px] text-[var(--bg)] md:-mx-5 md:-mt-5">
        Encomendas prontas em {PRAZO}
      </p>
      <div className="mt-4 flex items-center gap-2.5">
        <span className="grid h-9 w-9 flex-none place-items-center rounded-full bg-[var(--secondary)] text-[14px] font-bold text-[var(--secondary-ink)]">
          A
        </span>
        <span className="text-[14px] font-semibold text-[var(--ink)]">{LOJA}</span>
      </div>
      <div className="mt-4 flex h-[104px] flex-col justify-end rounded-xl bg-[var(--surface-pink)] p-4">
        <p className="text-[16px] font-semibold leading-tight text-[var(--ink)]">Coleção nova</p>
        <span className="mt-2 flex items-center gap-1.5">
          <i className="h-1 w-5 rounded-full bg-[var(--ink)]" />
          <i className="h-1 w-1 rounded-full bg-white" />
          <i className="h-1 w-1 rounded-full bg-white" />
          <span className="ml-1 text-[10.5px] text-[var(--ink-soft)]">banner 1 de 3</span>
        </span>
      </div>
      <p className="mt-4 text-[17px] font-semibold leading-[1.25] tracking-[-0.01em] text-[var(--ink)]">
        Cadernos pintados à mão, um por um.
      </p>
      <p className="mt-1 text-[12.5px] leading-[1.5] text-[var(--ink-soft)]">
        Escolha a capa, a cor e o tamanho. O seu fica pronto em {PRAZO}.
      </p>
      <div className="mt-4 flex h-2.5 overflow-hidden rounded-full">
        {PALETA.map((cor) => (
          <i key={cor} className={`flex-1 ${cor}`} />
        ))}
      </div>
    </Janela>
  );
}

/* ───────────────────────────── o produto ───────────────────────────── */

/** Página de um produto: galeria, preço de-por, sinal e a escolha de até 2 cores. */
export function MockProdutoVitrine({ className }: { className?: string }) {
  const agenda = PRODUTOS[2];
  const sinal = round2((agenda.preco * SINAL_PCT) / 100);
  return (
    <Cartela
      label={`Página da ${agenda.nome} no catálogo: quatro fotos, preço de ${reais(agenda.de ?? agenda.preco)} por ${reais(agenda.preco)}, sinal de ${reais(sinal)} pra começar, feita sob encomenda, com duas cores escolhidas na paleta da loja.`}
      className={className}
    >
      <div className="grid grid-cols-[1fr_44px] gap-2">
        <div className={`aspect-[4/3] rounded-xl ${agenda.tom}`} />
        <div className="flex flex-col gap-2">
          {[
            agenda.tom,
            "bg-[var(--secondary-light)]",
            "bg-[var(--accent)]",
            "bg-[var(--cat-admin)]",
          ].map((tom, i) => (
            <span
              key={tom}
              className={`flex-1 rounded-md ${tom} ${i === 0 ? "ring-[1.5px] ring-[var(--ink)]" : ""}`}
            />
          ))}
        </div>
      </div>

      <div className="mt-4">
        <Label>{LOJA}</Label>
      </div>
      <p className="mt-1 text-[16px] font-semibold leading-tight text-[var(--ink)]">
        {agenda.nome}
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <PrecoLoja produto={agenda} grande />
        <SeloDesconto produto={agenda} />
      </div>
      <p className="mt-2 inline-block rounded-md bg-[var(--secondary-light)] px-2 py-1 text-[11.5px] text-[var(--ink)]">
        Comece com {reais(sinal)} de sinal
      </p>
      <p className="mt-2 text-[11.5px] text-[var(--muted)]">Feito sob encomenda</p>

      <p className="mt-4 text-[12px] font-semibold text-[var(--ink)]">Escolha até 2 cores</p>
      <p className="mt-0.5 text-[11.5px] text-[var(--ink-soft)]">{CORES_DO_KIT}</p>
      <div className="mt-2 flex gap-2">
        {PALETA.map((cor, i) => (
          <span
            key={cor}
            className={`relative h-7 w-7 rounded-full border border-[var(--line)] ${cor} ${
              i < 2 ? "ring-[1.5px] ring-[var(--ink)] ring-offset-2 ring-offset-white" : ""
            }`}
          >
            {i < 2 && (
              <b className="absolute -right-1.5 -top-1.5 grid h-3.5 w-3.5 place-items-center rounded-full bg-[var(--ink)] text-[9px] font-semibold leading-none text-[var(--bg)]">
                {i + 1}
              </b>
            )}
          </span>
        ))}
      </div>

      <p className="mt-4 flex items-center justify-center gap-2 rounded-xl border-[1.5px] border-[var(--ink)] bg-[var(--secondary)] px-4 py-2.5 text-[13px] font-semibold text-[var(--secondary-ink)]">
        <ShoppingBag className="h-4 w-4" strokeWidth={1.7} />
        Adicionar ao carrinho
      </p>
    </Cartela>
  );
}

/* ─────────────────────── preço, promoção e prazo ─────────────────────── */

/** O que responde a pergunta antes de ela chegar: promoção, pronta entrega, cupom e os selos da loja. */
export function MockPrecoPrazo({ className }: { className?: string }) {
  const agenda = PRODUTOS[2];
  const caderno = PRODUTOS[0];
  return (
    <Cartela
      label={`Recorte do catálogo: a agenda em promoção de ${reais(agenda.de ?? agenda.preco)} por ${reais(agenda.preco)}, o caderno em pronta entrega, um produto com preço sob consulta, o cupom ${CUPOM.codigo} e os selos de prazo, sinal e entrega da loja.`}
      className={className}
    >
      <ul className="flex list-none flex-col">
        <li className="flex items-center gap-3 border-b border-dashed border-[var(--line)] pb-3">
          <span className={`h-11 w-11 flex-none rounded-lg ${agenda.tom}`} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13px] font-semibold text-[var(--ink)]">
              {agenda.nome}
            </span>
            <PrecoLoja produto={agenda} />
          </span>
          <SeloDesconto produto={agenda} />
        </li>
        <li className="flex items-center gap-3 border-b border-dashed border-[var(--line)] py-3">
          <span className={`h-11 w-11 flex-none rounded-lg ${caderno.tom}`} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13px] font-semibold text-[var(--ink)]">
              {caderno.nome}
            </span>
            <PrecoLoja produto={caderno} />
          </span>
          <span className="flex-none rounded-md border border-[var(--line)] px-1.5 py-0.5 text-[10px] font-semibold leading-none text-[var(--ink)]">
            Pronta entrega
          </span>
        </li>
        <li className="flex items-center gap-3 py-3">
          <span className="h-11 w-11 flex-none rounded-lg bg-[var(--cat-vendas)]" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13px] font-semibold text-[var(--ink)]">
              Aquarela sob medida
            </span>
            <span className="text-[12.5px] text-[var(--ink-soft)]">Preço sob consulta</span>
          </span>
        </li>
      </ul>

      <p className="rounded-md bg-[var(--secondary-light)] px-3 py-2 text-[12px] text-[var(--ink)]">
        Cupom <b className="font-semibold">{CUPOM.codigo}</b> · {CUPOM.pct}% de desconto
      </p>

      <ul className="mt-3 grid list-none grid-cols-1 gap-1.5 sm:grid-cols-3 md:grid-cols-1 lg:grid-cols-3">
        {[
          { titulo: `Pronto em ${PRAZO}`, texto: "depois da confirmação" },
          { titulo: `Sinal de ${SINAL_PCT}%`, texto: "pra começar o pedido" },
          { titulo: "Entrega", texto: "Correios ou retirada" },
        ].map((s) => (
          <li key={s.titulo} className="rounded-lg border border-[var(--line)] px-2.5 py-2">
            <b className="block text-[11.5px] font-semibold leading-tight text-[var(--ink)]">
              {s.titulo}
            </b>
            <span className="text-[10.5px] text-[var(--muted)]">{s.texto}</span>
          </li>
        ))}
      </ul>
    </Cartela>
  );
}

/* ─────────────────────────── carrinho e pedido ─────────────────────────── */

/** O carrinho da loja: itens, cupom aplicado, total, sinal e os dois campos que a cliente preenche. */
export function MockCarrinhoVitrine({ className }: { className?: string }) {
  return (
    <Cartela
      label={`Carrinho do catálogo com o kit de três cadernos em duas cores e um caderno A5: subtotal de ${reais(SUBTOTAL)}, cupom ${CUPOM.codigo} de ${reais(DESCONTO)}, total de ${reais(TOTAL)} e sinal de ${reais(SINAL)}. A cliente preenche só nome e WhatsApp e confirma.`}
      className={className}
    >
      <Label>Seu carrinho</Label>
      <ul className="mt-2 flex list-none flex-col">
        {ITENS_DO_PEDIDO.map((i) => (
          <li
            key={i.nome}
            className="flex items-start justify-between gap-3 border-b border-dashed border-[var(--line)] py-2.5"
          >
            <span className="min-w-0">
              <b className="block truncate text-[13px] font-semibold text-[var(--ink)]">{i.nome}</b>
              <span className="block truncate text-[11.5px] text-[var(--muted)]">{i.variacao}</span>
            </span>
            <span className="flex-none text-[12.5px] text-[var(--ink-soft)]">
              {i.quantidade} × {reais(i.preco)}
            </span>
          </li>
        ))}
      </ul>

      <p className="mt-3 flex items-center gap-2 rounded-md bg-[var(--secondary-light)] px-3 py-2 text-[12px] text-[var(--ink)]">
        <Check className="h-3.5 w-3.5 flex-none" strokeWidth={2.2} />
        <span>
          <b className="font-semibold">{CUPOM.codigo}</b> · {CUPOM.pct}% de desconto
        </span>
      </p>

      <div className="mt-3 flex flex-col gap-1 text-[12.5px] text-[var(--ink-soft)]">
        <p className="flex justify-between">
          <span>Subtotal</span>
          <span>{reais(SUBTOTAL)}</span>
        </p>
        <p className="flex justify-between">
          <span>Cupom</span>
          <span>- {reais(DESCONTO)}</span>
        </p>
        <p className="flex justify-between text-[14px] font-semibold text-[var(--ink)]">
          <span>Total</span>
          <span>{reais(TOTAL)}</span>
        </p>
        <p className="flex justify-between">
          <span>Sinal de {SINAL_PCT}% pra começar</span>
          <span>{reais(SINAL)}</span>
        </p>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2">
        {[
          { rotulo: "Nome", valor: "Marina Costa" },
          { rotulo: "WhatsApp", valor: "(11) 98888-0000" },
        ].map((c) => (
          <p key={c.rotulo} className="rounded-lg border border-[var(--line)] px-2.5 py-1.5">
            <span className="block text-[10px] text-[var(--muted)]">{c.rotulo}</span>
            <span className="block truncate text-[12px] text-[var(--ink)]">{c.valor}</span>
          </p>
        ))}
      </div>
      <p className="mt-3 rounded-xl border-[1.5px] border-[var(--ink)] bg-[var(--secondary)] px-4 py-2.5 text-center text-[13px] font-semibold text-[var(--secondary-ink)]">
        Confirmar pedido
      </p>
    </Cartela>
  );
}

/** Texto da mensagem com os trechos entre asteriscos em negrito, como o WhatsApp mostra. */
function MensagemDoWhatsapp({ texto }: { texto: string }) {
  return (
    <>
      {texto.split("\n").map((linha, i) => {
        const negrito = linha.length > 2 && linha.startsWith("*") && linha.endsWith("*");
        return (
          <span key={i} className="block min-h-[0.6em]">
            {negrito ? <b className="font-semibold">{linha.slice(1, -1)}</b> : linha}
          </span>
        );
      })}
    </>
  );
}

/**
 * O pedido como chega no WhatsApp da loja. O texto é o da função real
 * (mensagemDoPedido): o catálogo escreve a mensagem e a cliente toca em enviar.
 */
export function MockPedidoWhatsapp({ className }: { className?: string }) {
  const mensagem = mensagemDoPedido(
    { nome: LOJA, sinalPercentual: SINAL_PCT },
    ITENS_DO_PEDIDO,
    { nome: "Marina Costa", whatsapp: "(11) 98888-0000" },
    { codigo: CUPOM.codigo, desconto: DESCONTO },
  );
  return (
    <Cartela
      label={`Mensagem do pedido no WhatsApp da loja ${LOJA}: nome e WhatsApp da cliente, os dois itens com as cores escolhidas, o cupom, o total de ${reais(TOTAL)} e o sinal de ${reais(SINAL)}.`}
      className={className}
    >
      <Label>WhatsApp da loja · mensagem da Marina</Label>
      <p className="mt-3 max-w-[340px] rounded-xl rounded-tl-sm bg-[var(--secondary-light)] px-3.5 py-3 text-[12.5px] leading-[1.5] text-[var(--ink)]">
        <MensagemDoWhatsapp texto={mensagem} />
      </p>
      <p className="mt-3 text-[11.5px] leading-[1.5] text-[var(--muted)]">
        O catálogo escreve a mensagem. A cliente só toca em enviar.
      </p>
    </Cartela>
  );
}

/* ───────────────────────────── do seu lado ───────────────────────────── */

/** O que a dona vê: o aviso do pedido novo, o pedido anotado e o botão que abre e fecha a loja. */
export function MockPedidoAnotado({ className }: { className?: string }) {
  return (
    <Cartela
      label={`Pólia One da dona da marca: aviso de pedido novo da Marina Costa, de ${reais(TOTAL)}, o pedido anotado com os itens, as cores e a entrega em ${PRAZO}, e o botão de loja aberta ligado.`}
      className={className}
    >
      <p className="flex items-center gap-2.5 rounded-xl bg-[var(--surface)] px-3 py-2.5">
        <span className="grid h-8 w-8 flex-none place-items-center rounded-full bg-white">
          <Bell className="h-4 w-4 text-[var(--ink)]" strokeWidth={1.7} />
        </span>
        <span className="min-w-0">
          <b className="block text-[12.5px] font-semibold text-[var(--ink)]">Pedido novo da loja</b>
          <span className="block truncate text-[11.5px] text-[var(--ink-soft)]">
            Marina Costa · {reais(TOTAL)}
          </span>
        </span>
      </p>

      <div className="mt-3 rounded-xl border border-[var(--line)] p-3">
        <div className="flex items-center justify-between gap-2">
          <Label>Pedido · Marina Costa</Label>
          <span className="rounded-md bg-[var(--line)] px-2 py-1 text-[10.5px] leading-none text-[var(--ink-soft)]">
            A fazer
          </span>
        </div>
        <ul className="mt-2 flex list-none flex-col gap-1">
          {ITENS_DO_PEDIDO.map((i) => (
            <li key={i.nome} className="text-[12.5px] leading-[1.4] text-[var(--ink)]">
              {i.quantidade} × {i.nome}
              <span className="block text-[11.5px] text-[var(--muted)]">{i.variacao}</span>
            </li>
          ))}
        </ul>
        <p className="mt-2 border-t border-dashed border-[var(--line)] pt-2 text-[12px] text-[var(--ink-soft)]">
          {reais(TOTAL)} · entrega em {PRAZO} · WhatsApp (11) 98888-0000
        </p>
      </div>

      <p className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-[var(--line)] px-3 py-2.5">
        <span className="text-[12.5px] font-semibold text-[var(--ink)]">Loja aberta</span>
        <span className="flex h-5 w-9 flex-none items-center justify-end rounded-full bg-[var(--secondary)] px-0.5">
          <i className="h-4 w-4 rounded-full bg-white" />
        </span>
      </p>
    </Cartela>
  );
}

/* ─────────────────── duas telas que a página mostra uma vez só ─────────────────── */

/** O lado da dona: onde ela dá a cara da marca à loja (logo, cor, banners, ícone e aviso). */
export function MockConfigDaLoja({ className }: { className?: string }) {
  const linha =
    "flex items-center justify-between gap-3 border-b border-dashed border-[var(--line)] py-3";
  const rotulo = "text-[12.5px] text-[var(--ink-soft)]";
  return (
    <Cartela
      label={`Tela do Catálogo online na Pólia One, onde a dona monta a loja: o logo da ${LOJA}, a cor de destaque escolhida, três banners de cinco, o ícone da aba, o aviso do topo e o endereço da loja.`}
      className={className}
    >
      <Label>Catálogo online · a sua loja</Label>
      <div className={linha}>
        <span className={rotulo}>Logo</span>
        <span className="flex items-center gap-2">
          <span className="grid h-8 w-8 place-items-center rounded-full bg-[var(--secondary)] text-[13px] font-bold text-[var(--secondary-ink)]">
            A
          </span>
          <span className="text-[12.5px] font-semibold text-[var(--ink)]">{LOJA}</span>
        </span>
      </div>
      <div className={linha}>
        <span className={rotulo}>Cor de destaque</span>
        <span className="flex gap-2">
          {[
            "bg-[var(--secondary)]",
            "bg-[var(--accent)]",
            "bg-[var(--cat-vendas)]",
            "bg-[var(--ink-soft)]",
          ].map((cor, i) => (
            <i
              key={cor}
              className={`h-5 w-5 rounded-full ${cor} ${
                i === 0 ? "ring-[1.5px] ring-[var(--ink)] ring-offset-2 ring-offset-white" : ""
              }`}
            />
          ))}
        </span>
      </div>
      <div className={linha}>
        <span className={rotulo}>Banner rotativo</span>
        <span className="flex items-center gap-1.5">
          {["bg-[var(--surface-pink)]", "bg-[var(--secondary-light)]", "bg-[var(--accent)]"].map(
            (cor) => (
              <i key={cor} className={`h-6 w-11 rounded ${cor}`} />
            ),
          )}
          <span className="ml-1 text-[11px] text-[var(--muted)]">3 de 5</span>
        </span>
      </div>
      <div className={linha}>
        <span className={rotulo}>Ícone da aba</span>
        <span className="grid h-6 w-6 place-items-center rounded-md bg-[var(--secondary)] text-[10px] font-bold text-[var(--secondary-ink)]">
          A
        </span>
      </div>
      <div className="py-3">
        <span className={`block ${rotulo}`}>Aviso no topo da loja</span>
        <span className="mt-1.5 block rounded-lg border border-[var(--line)] px-2.5 py-1.5 text-[12px] text-[var(--ink)]">
          Encomendas prontas em {PRAZO}
        </span>
      </div>
      <p className="truncate rounded-md bg-[var(--bg)] px-2.5 py-1.5 text-[11.5px] text-[var(--ink-soft)]">
        {ENDERECO}
      </p>
    </Cartela>
  );
}

/**
 * A tela que a cliente vê depois de confirmar (PedidoRecebido, em
 * components/loja/CarrinhoDialog.tsx): o pedido já está salvo, e o resumo vai pro
 * WhatsApp da loja num toque. As duas frases são as da tela real.
 */
export function MockPedidoEnviado({ className }: { className?: string }) {
  return (
    <Cartela
      label={`Tela do catálogo depois da confirmação: o aviso de que o pedido já chegou na loja ${LOJA}, o resumo com o total de ${reais(TOTAL)} e o sinal de ${reais(SINAL)}, e os botões de mandar o pedido no WhatsApp e de copiar a mensagem.`}
      className={className}
    >
      <p className="text-[18px] font-semibold tracking-[-0.01em] text-[var(--ink)]">
        Quase lá, Marina.
      </p>
      <p className="mt-1.5 text-[12.5px] leading-[1.5] text-[var(--ink-soft)]">
        O pedido já chegou na loja {LOJA}. Agora mande a mensagem abaixo no WhatsApp da loja pra
        combinar o pagamento e a entrega.
      </p>
      <div className="mt-3 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2.5 text-[12px] leading-[1.5] text-[var(--ink)]">
        <b className="block font-semibold">Pedido pela loja da {LOJA}</b>
        <span className="block text-[var(--ink-soft)]">2 itens · cupom {CUPOM.codigo}</span>
        <b className="block font-semibold">Total: {reais(TOTAL)}</b>
        <span className="block text-[var(--ink-soft)]">
          Sinal de {SINAL_PCT}% pra começar: {reais(SINAL)}
        </span>
      </div>
      <p className="mt-3 rounded-xl border-[1.5px] border-[var(--ink)] bg-[var(--secondary)] px-4 py-2.5 text-center text-[13px] font-semibold text-[var(--secondary-ink)]">
        Mandar o pedido no WhatsApp
      </p>
      <p className="mt-2 rounded-xl border-[1.5px] border-[var(--ink)] px-4 py-2.5 text-center text-[13px] font-semibold text-[var(--ink)]">
        Copiar mensagem
      </p>
    </Cartela>
  );
}
