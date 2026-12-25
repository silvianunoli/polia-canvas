import { useState } from "react";
import { hojeISO } from "@/lib/data.functions";
import { toastErro, toastSucesso } from "@/lib/toast";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { ConfirmarAcao } from "@/components/ui/ConfirmarAcao";
import { TOKEN_BRIDGE_V3 } from "@/lib/uiTokenBridge";
import { BTN_ACAO, BTN_ACAO_CONTORNO } from "@/lib/botoes";
import { fmt, fmtData } from "@/components/produtos/tipos";
import { rotuloDaTaxaDaVenda } from "@/lib/pagamentoPedido";
import { CANAL_LABEL, lucroDaVenda, valorRecebidoDaVenda } from "@/lib/vendas";
import { cancelarVenda, receberVenda, type VendaLinha } from "./dados";

const STATUS_LABEL = {
  recebida: "Recebida",
  a_receber: "A receber",
  cancelada: "Cancelada",
} as const;

/**
 * Detalhe de uma venda: marcar como recebida ou cancelar. Painel lateral no
 * computador, tela cheia no celular. Só o miolo rola: os botões ficam sempre
 * à vista, mesmo com nome de anúncio comprido vindo de marketplace.
 */
export function ModalVenda({
  venda,
  onClose,
  onMudou,
}: {
  venda: VendaLinha;
  onClose: () => void;
  onMudou: () => void;
}) {
  const [recebendo, setRecebendo] = useState(false);
  const [confirmarCancelar, setConfirmarCancelar] = useState(false);
  const [cancelando, setCancelando] = useState(false);
  const lucro = lucroDaVenda(venda);

  const receber = async () => {
    setRecebendo(true);
    const { error } = await receberVenda(venda.id, hojeISO());
    setRecebendo(false);
    if (error) {
      console.error("venda_receber", error);
      toastErro("A Pólia One não conseguiu marcar como recebida. Tenta de novo.");
      return;
    }
    toastSucesso("Venda recebida e lançada no Financeiro.");
    onMudou();
  };

  const cancelar = async () => {
    setCancelando(true);
    const { error } = await cancelarVenda(venda.id);
    setCancelando(false);
    if (error) {
      console.error("venda_cancelar", error);
      toastErro("A Pólia One não conseguiu cancelar a venda. Nada mudou, tenta de novo.");
      return;
    }
    setConfirmarCancelar(false);
    toastSucesso("Venda cancelada. O estoque e o Financeiro voltaram.");
    onMudou();
  };

  const linhas: [string, string][] = [
    ["Data", fmtData(venda.data)],
    ["Por onde", CANAL_LABEL[venda.canal]],
    ["Cliente", venda.clienteNome ?? "sem cliente"],
    ["Situação", STATUS_LABEL[venda.status]],
  ];

  return (
    <>
      <Sheet
        open
        onOpenChange={(next) => {
          if (!next) onClose();
        }}
      >
        <SheetContent
          side="right"
          aria-describedby={undefined}
          className="polia-v3 flex w-full flex-col gap-0 border-[var(--line)] bg-white p-0 text-[var(--ink)] shadow-none sm:max-w-md"
          style={TOKEN_BRIDGE_V3}
        >
          <SheetTitle className="font-cabinet shrink-0 px-6 pb-4 pr-14 pt-6 text-[24px] leading-tight tracking-[-0.02em] text-[var(--ink)]">
            Venda de {fmtData(venda.data)}
          </SheetTitle>

          <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-6">
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[14px]">
              {linhas.map(([rotulo, valor]) => (
                <div key={rotulo} className="contents">
                  <dt className="text-[var(--muted)]">{rotulo}</dt>
                  <dd className="text-[var(--ink)]">{valor}</dd>
                </div>
              ))}
            </dl>

            <ul className="mt-4 border-t border-[var(--line)] pt-3 text-[14px]">
              {venda.itens.map((i, idx) => (
                <li key={idx} className="flex justify-between gap-3 py-1">
                  <span className="min-w-0 break-words text-[var(--ink)]">
                    {i.quantidade}x {i.produtoNome}
                    {i.variacao ? ` · ${i.variacao}` : ""}
                  </span>
                  <span className="shrink-0 whitespace-nowrap tabular-nums text-[var(--ink-soft)]">
                    {fmt(i.quantidade * i.precoUnitario)}
                  </span>
                </li>
              ))}
            </ul>

            <dl className="mt-3 border-t border-[var(--line)] pt-3 text-[14px]">
              {venda.desconto > 0 && <Linha rotulo="Desconto" valor={`-${fmt(venda.desconto)}`} />}
              {venda.frete > 0 && <Linha rotulo="Frete cobrado" valor={fmt(venda.frete)} />}
              <Linha rotulo="Total" valor={fmt(venda.total)} forte />
              {/* Venda cancelada não paga taxa: o dinheiro não entra. */}
              {venda.status !== "cancelada" && venda.taxaCanal > 0 && (
                <Linha
                  rotulo={rotuloDaTaxaDaVenda(venda.canal, venda.taxaOrigem)}
                  valor={`-${fmt(venda.taxaCanal)}`}
                />
              )}
              {venda.status !== "cancelada" && (venda.custoEnvio ?? 0) > 0 && (
                <Linha rotulo="Frete do envio" valor={`-${fmt(venda.custoEnvio ?? 0)}`} />
              )}
              {venda.status !== "cancelada" && (
                <Linha
                  rotulo={
                    venda.status === "recebida"
                      ? "Entrou no Financeiro"
                      : "Vai entrar no Financeiro"
                  }
                  valor={fmt(valorRecebidoDaVenda(venda))}
                />
              )}
              {venda.status !== "cancelada" && (
                <Linha
                  rotulo="A marca lucrou"
                  valor={lucro == null ? "sem custo cadastrado" : fmt(lucro)}
                />
              )}
            </dl>

            {venda.observacao && (
              <p className="mt-3 break-words text-[13px] text-[var(--ink-soft)]">
                {venda.observacao}
              </p>
            )}
          </div>

          <div className="shrink-0 border-t border-[var(--line)] px-6 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
            {venda.status === "a_receber" && (
              <button
                type="button"
                onClick={receber}
                disabled={recebendo}
                className={`${BTN_ACAO} mb-2 min-h-11 w-full`}
              >
                {recebendo ? "Salvando…" : "Marcar como recebida"}
              </button>
            )}
            <div className="flex items-center justify-between gap-3">
              {venda.status !== "cancelada" && (
                <button
                  type="button"
                  onClick={() => setConfirmarCancelar(true)}
                  className="inline-flex min-h-11 items-center whitespace-nowrap px-1 text-[14px] font-medium text-[var(--danger)] hover:underline"
                >
                  Cancelar venda
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className={`${BTN_ACAO_CONTORNO} ml-auto min-h-11`}
              >
                Fechar
              </button>
            </div>
          </div>
        </SheetContent>
      </Sheet>

      <ConfirmarAcao
        open={confirmarCancelar}
        onOpenChange={(open) => {
          if (!open) setConfirmarCancelar(false);
        }}
        titulo="Cancelar esta venda?"
        descricao="Os itens voltam pro estoque e o lançamento sai do Financeiro. A venda continua na lista como cancelada."
        textoConfirmar="Cancelar venda"
        textoCancelar="Manter venda"
        textoCarregando="Cancelando…"
        onConfirmar={cancelar}
        carregando={cancelando}
      />
    </>
  );
}

function Linha({ rotulo, valor, forte }: { rotulo: string; valor: string; forte?: boolean }) {
  return (
    <div className="flex justify-between gap-3 py-0.5">
      <dt className="text-[var(--muted)]">{rotulo}</dt>
      <dd className={forte ? "font-semibold text-[var(--ink)]" : "text-[var(--ink)]"}>{valor}</dd>
    </div>
  );
}
