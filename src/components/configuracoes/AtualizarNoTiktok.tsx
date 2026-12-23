import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { BTN_ACAO, BTN_ACAO_CONTORNO } from "@/lib/botoes";
import {
  atualizarAnuncioTiktok,
  desligarAnuncioTiktok,
  prepararAtualizacaoTiktok,
  type AtualizacaoPreparada,
} from "@/lib/tiktokShopPublicar.functions";
import { problemasDaAtualizacao, type Partes } from "@/lib/tiktokShopAtualizar";
import { CAMPO, NOTA, ROTULO } from "./AnunciarNoTiktok";

// Atualiza um anúncio já enviado (VND-09). Só o que ela marca é substituído.

const moeda = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const numero = (t: string) => (t.trim() ? Number(t.trim().replace(",", ".")) : NaN);
const TEXTO = "font-sans text-[14px] text-[var(--ink-soft)]";

export function AtualizarNoTiktok({
  produtoId,
  voltar,
}: {
  produtoId: string;
  voltar: () => void;
}) {
  const inicial = useQuery({
    queryKey: ["tiktok-atualizar", produtoId],
    queryFn: () => prepararAtualizacaoTiktok({ data: { produtoId } }),
    staleTime: Infinity,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });
  const [confirmando, setConfirmando] = useState(false);
  const desligar = useMutation({
    mutationFn: () => desligarAnuncioTiktok({ data: { produtoId } }),
    onSuccess: (r) => {
      if (r.ok) voltar();
    },
  });

  if (inicial.isLoading)
    return (
      <p role="status" className={TEXTO}>
        Buscando o anúncio no TikTok...
      </p>
    );
  if (!inicial.data?.ok)
    return (
      <div role="alert" className="space-y-4">
        <p className="font-sans text-[14px] text-[var(--danger)]">
          {inicial.data && !inicial.data.ok
            ? inicial.data.error
            : "A Pólia One não conseguiu buscar o anúncio agora."}
        </p>
        <div className="flex flex-wrap gap-3">
          <button type="button" className={BTN_ACAO} onClick={() => inicial.refetch()}>
            Tentar de novo
          </button>
          <button type="button" className={BTN_ACAO_CONTORNO} onClick={voltar}>
            Escolher outro produto
          </button>
          {inicial.data && !inicial.data.ok && inicial.data.sumiu && (
            <button
              type="button"
              className={BTN_ACAO_CONTORNO}
              disabled={desligar.isPending}
              onClick={() => (confirmando ? desligar.mutate() : setConfirmando(true))}
            >
              {confirmando ? "Confirmar: desligar" : "Desligar anúncio"}
            </button>
          )}
        </div>
        {inicial.data && !inicial.data.ok && inicial.data.sumiu && (
          <p className={NOTA}>
            "Desligar anúncio" é só para anúncio apagado no TikTok. A Pólia deixa de sincronizar
            estoque e pedidos deste anúncio, e o produto volta a poder ser enviado. Nada muda na
            loja.
          </p>
        )}
        {(desligar.isError || desligar.data?.ok === false) && (
          <p className="font-sans text-[13px] text-[var(--danger)]">
            A Pólia One não conseguiu desligar agora. Tenta de novo.
          </p>
        )}
      </div>
    );
  return <Formulario produtoId={produtoId} inicial={inicial.data.atualizacao} voltar={voltar} />;
}

function Formulario({
  produtoId,
  inicial,
  voltar,
}: {
  produtoId: string;
  inicial: AtualizacaoPreparada;
  voltar: () => void;
}) {
  const [partes, setPartes] = useState<Partes>({
    preco: false,
    texto: false,
    fotos: false,
    pacote: false,
  });
  const [titulo, setTitulo] = useState(inicial.titulo);
  const [descricao, setDescricao] = useState(inicial.descricao);
  const [precos, setPrecos] = useState(
    (inicial.precos ?? []).map((p) => ({
      ...p,
      texto: p.novo ? p.novo.toFixed(2).replace(".", ",") : "",
    })),
  );
  const [tentou, setTentou] = useState(false);
  const valores = partes.preco
    ? precos.map((p) => ({ skuExternoId: p.skuExternoId, preco: numero(p.texto) }))
    : [];
  const faltas = problemasDaAtualizacao({
    partes,
    titulo,
    descricao,
    fotos: inicial.fotos.length,
    pacote: inicial.pacote,
    precos: valores.map((v) => v.preco),
  });
  const enviar = useMutation({
    mutationFn: () =>
      atualizarAnuncioTiktok({
        data: {
          produtoId,
          titulo,
          descricao: partes.texto ? descricao : "",
          partes,
          precos: valores,
        },
      }),
  });
  const erro = enviar.isError
    ? "A Pólia One não conseguiu atualizar agora. Tenta de novo."
    : enviar.data && !enviar.data.ok
      ? enviar.data.error
      : null;
  const noAr = inicial.modo === "LISTING";
  const { pesoKg, alturaCm, larguraCm, comprimentoCm } = inicial.pacote;

  if (enviar.data?.ok)
    return (
      <div className="space-y-4" role="status">
        <p className="font-cabinet text-[20px] text-[var(--ink)]">Anúncio atualizado</p>
        <p className={TEXTO}>
          {!noAr
            ? "O rascunho recebeu as mudanças e continua como rascunho."
            : partes.texto || partes.fotos || partes.pacote
              ? `${partes.preco ? "O preço vale na hora. " : ""}O restante passa pela análise do TikTok, e a versão atual segue no ar até lá.`
              : "O preço novo vale na hora."}
        </p>
        <button type="button" className={BTN_ACAO} onClick={voltar}>
          Voltar para a lista
        </button>
      </div>
    );

  const marcar = (parte: keyof Partes, rotulo: string, desligada = false) => (
    <label className="flex min-h-11 items-center gap-2 font-sans text-[14px] text-[var(--ink)]">
      <input
        type="checkbox"
        className="h-4 w-4 accent-[var(--secondary-text)]"
        checked={partes[parte]}
        disabled={desligada}
        onChange={(e) => setPartes((p) => ({ ...p, [parte]: e.target.checked }))}
      />
      {rotulo}
    </label>
  );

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
      <div className="space-y-1">
        <p className="font-sans text-[14px] text-[var(--ink)]">{inicial.tituloNoTiktok}</p>
        <p className={NOTA}>
          {noAr ? "No ar na loja." : "Rascunho no TikTok."} O que for marcado substitui o que está
          lá.
        </p>
      </div>
      <fieldset disabled={enviar.isPending} className="space-y-6">
        <div>
          {marcar("preco", "Preço", !inicial.precos)}
          {!inicial.precos && (
            <p className={NOTA}>
              A Pólia não conseguiu casar as variações do anúncio com as do cadastro. Ajuste o preço
              na Central do Vendedor.
            </p>
          )}
          {partes.preco &&
            precos.map((p, n) => (
              <div key={p.skuExternoId} className="mt-2">
                <label htmlFor={`novo-preco-${n}`} className={NOTA}>
                  {p.variacao ? `${p.variacao}: ` : ""}
                  preço novo (R$){p.atual != null && `. No TikTok hoje: ${moeda(p.atual)}`}
                </label>
                <input
                  id={`novo-preco-${n}`}
                  inputMode="decimal"
                  className={CAMPO}
                  value={p.texto}
                  onChange={(e) =>
                    setPrecos((atual) =>
                      atual.map((x, k) => (k === n ? { ...x, texto: e.target.value } : x)),
                    )
                  }
                />
              </div>
            ))}
        </div>

        <div className="space-y-2">
          {marcar("texto", "Título e descrição")}
          {partes.texto && (
            <>
              <label htmlFor="novo-titulo" className={ROTULO}>
                Título
              </label>
              <input
                id="novo-titulo"
                className={CAMPO}
                maxLength={300}
                value={titulo}
                onChange={(e) => setTitulo(e.target.value)}
              />
              <label htmlFor="nova-descricao" className={ROTULO}>
                Descrição
              </label>
              <textarea
                id="nova-descricao"
                rows={6}
                className={`${CAMPO} py-2`}
                value={descricao}
                onChange={(e) => setDescricao(e.target.value)}
              />
            </>
          )}
        </div>

        <div>
          {marcar("fotos", `Fotos do cadastro (${inicial.fotos.length})`, !inicial.fotos.length)}
          {partes.fotos && (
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
          )}
        </div>

        <div>
          {marcar("pacote", "Peso e medidas do pacote")}
          {partes.pacote && pesoKg != null && (
            <p className={NOTA}>
              Do cadastro: {String(pesoKg).replace(".", ",")} kg, {alturaCm} x {larguraCm} x{" "}
              {comprimentoCm} cm.
            </p>
          )}
        </div>
      </fieldset>

      {tentou && faltas.length > 0 && (
        <ul role="alert" className="font-sans text-[13px] text-[var(--danger)]">
          {faltas.map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
      )}
      {erro && (
        <p role="alert" className="font-sans text-[13px] text-[var(--danger)]">
          {erro}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <button type="submit" className={BTN_ACAO} disabled={enviar.isPending}>
          {enviar.isPending ? "Atualizando..." : "Atualizar no TikTok"}
        </button>
        <button
          type="button"
          className={BTN_ACAO_CONTORNO}
          disabled={enviar.isPending}
          onClick={voltar}
        >
          Escolher outro produto
        </button>
      </div>
    </form>
  );
}
