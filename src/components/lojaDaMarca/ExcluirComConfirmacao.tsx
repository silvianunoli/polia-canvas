import { useState } from "react";
import { Trash2 } from "lucide-react";
import { BTN_MIUDO } from "@/lib/botoes";

/**
 * Lixeira que exclui de verdade (30/11/2026, Sil: "eu continuo sem conseguir excluir os
 * banners que já estão no ar"). Antes a lixeira só tirava o banner da tela e a exclusão
 * dependia de "Salvar banners", lá embaixo; as capas das coleções e os cupons valem na
 * hora, então a Sil saía achando que tinha excluído. Agora pergunta e grava na hora.
 */
export function ExcluirComConfirmacao({
  rotulo,
  pergunta,
  onConfirmar,
}: {
  /** Nome acessível da lixeira, ex.: "Excluir o banner 1". */
  rotulo: string;
  pergunta: string;
  /** Grava a exclusão; devolve false quando não deu certo (a pergunta continua aberta). */
  onConfirmar: () => Promise<boolean>;
}) {
  const [aberta, setAberta] = useState(false);
  const [ocupado, setOcupado] = useState(false);

  if (!aberta)
    return (
      <button
        type="button"
        className={BTN_MIUDO}
        onClick={() => setAberta(true)}
        aria-label={rotulo}
      >
        <Trash2 size={14} aria-hidden="true" />
      </button>
    );

  const confirmar = async () => {
    setOcupado(true);
    const ok = await onConfirmar();
    setOcupado(false);
    if (ok) setAberta(false);
  };

  return (
    <div role="group" aria-label={rotulo} className="flex flex-wrap items-center gap-2">
      <p className="font-sans text-[13px] text-[var(--ink)]">{pergunta}</p>
      <button
        type="button"
        className={`${BTN_MIUDO} text-[var(--danger)]`}
        onClick={() => void confirmar()}
        disabled={ocupado}
      >
        <Trash2 size={14} aria-hidden="true" /> {ocupado ? "Excluindo..." : "Excluir"}
      </button>
      <button
        type="button"
        className="min-h-11 px-1 font-sans text-[13px] font-medium text-[var(--secondary-text)] hover:underline"
        onClick={() => setAberta(false)}
        disabled={ocupado}
      >
        Cancelar
      </button>
    </div>
  );
}
