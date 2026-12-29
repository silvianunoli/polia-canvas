import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { BTN_ACAO, BTN_ACAO_CONTORNO } from "@/lib/botoes";
import { numeroDigitado as numero } from "@/lib/numeroDigitado";
import {
  atualizarAnuncioShopee,
  desligarAnuncioShopee,
  prepararAtualizacaoShopee,
  type AtualizacaoPreparada,
} from "@/lib/shopeePublicar.functions";
import { problemasDaAtualizacao, type Partes } from "@/lib/shopeePublicar";
import { CAMPO, NOTA, ROTULO } from "./AnunciarNoTiktok";
import { FiscalNaShopee } from "./FiscalNaShopee";

// Atualiza um anúncio da Shopee já ligado (VND-47). Só o que ela marca é substituído.

const moeda = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const TEXTO = "font-sans text-[14px] text-[var(--ink-soft)]";

export function AtualizarNaShopee({
  produtoId,
  voltar,
}: {
  produtoId: string;
  voltar: () => void;
}) {
  const inicial = useQuery({
    queryKey: ["shopee-atualizar", produtoId],
    queryFn: () => prepararAtualizacaoShopee({ data: { produtoId } }),
    staleTime: Infinity,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });
  const [confirmando, setConfirmando] = useState(false);
  const desligar = useMutation({
    mutationFn: () => desligarAnuncioShopee({ data: { produtoId } }),
    onSuccess: (r) => {
      if (r.ok) voltar();
    },
  });

  if (inicial.isLoading)
    return (
      <p role="status" className={TEXTO}>
        Buscando o anúncio na Shopee...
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
            "Desligar anúncio" é só para anúncio apagado na Shopee. A Pólia esquece a ligação e o
            produto volta a poder ser anunciado. Nada muda na loja.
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
    fiscal: false,
  });
  const [fiscal, setFiscal] = useState(inicial.fiscal);
  const [titulo, setTitulo] = useState(inicial.titulo);
  const [descricao, setDescricao] = useState(inicial.descricao);
  const [precos, setPrecos] = useState(
    inicial.precos.map((p) => ({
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
    fiscal,
    limites: inicial.limites,
    precos: valores.map((v) => v.preco),
  });
  const enviar = useMutation({
    mutationFn: () =>
      atualizarAnuncioShopee({
        data: {
          produtoId,
          titulo,
          descricao: partes.texto ? descricao : "",
          partes,
          precos: valores,
          ...(partes.fiscal ? { fiscal } : {}),
        },
      }),
  });
  const erro = enviar.isError
    ? "A Pólia One não conseguiu atualizar agora. Tenta de novo."
    : enviar.data && !enviar.data.ok
      ? enviar.data.error
      : null;
  const { noAr } = inicial;
  const { pesoKg, alturaCm, larguraCm, comprimentoCm } = inicial.pacote;

  if (enviar.data?.ok)
    return (
      <div className="space-y-4" role="status">
        <p className="font-cabinet text-[20px] text-[var(--ink)]">Anúncio atualizado</p>
        <p className={TEXTO}>
          {noAr
            ? "O anúncio continua no ar, com as mudanças."
            : "O anúncio recebeu as mudanças e continua pausado."}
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
        <p className="font-sans text-[14px] text-[var(--ink)]">{inicial.tituloNaShopee}</p>
        <p className={NOTA}>
          {noAr ? "No ar na loja." : "Pausado na Shopee."} O que for marcado substitui o que está
          lá.
        </p>
      </div>
      <fieldset disabled={enviar.isPending} className="space-y-6">
        <div>
          {marcar("preco", "Preço", !inicial.precos.length)}
          {!inicial.precos.length && (
            <p className={NOTA}>
              A Pólia não achou variação deste anúncio ligada ao cadastro. Confira em Ligar
              anúncios.
            </p>
          )}
          {partes.preco &&
            precos.map((p, n) => (
              <div key={p.skuExternoId} className="mt-2">
                <label htmlFor={`novo-preco-${n}`} className={NOTA}>
                  {p.variacao ? `${p.variacao}: preço` : "Preço"} novo (R$)
                  {p.atual != null && `. Na Shopee hoje: ${moeda(p.atual)}`}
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
                maxLength={inicial.limites.titulo[1]}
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
              {comprimentoCm} cm. Vale para o anúncio inteiro, com todas as variações.
            </p>
          )}
        </div>

        <div>
          {marcar("fiscal", "Dados fiscais")}
          {partes.fiscal && (
            <FiscalNaShopee
              valor={fiscal}
              onMudar={setFiscal}
              sugerido={inicial.fiscalSugerido}
              obrigatorio
            />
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
          {enviar.isPending ? "Atualizando..." : "Atualizar na Shopee"}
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
