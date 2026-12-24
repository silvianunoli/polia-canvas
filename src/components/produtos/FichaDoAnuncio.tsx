import { X } from "lucide-react";
import { Campo } from "@/components/ui/Campo";
import { BTN_MIUDO } from "@/lib/botoes";
import { EXTRAS_MAX, type EnvioDoProduto, type FichaAnuncio as Ficha } from "@/lib/fichaAnuncio";

const INPUT =
  "w-full rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-[14px] text-[var(--ink)] focus:border-[var(--secondary-text)] focus:outline-none";
const SUBTITULO = "mb-1.5 text-[12px] font-medium text-[var(--ink-soft)]";
const NOTA = "text-[12.5px] text-[var(--muted)]";

/** O que os marketplaces pedem (VND-49). Fechada por padrão: tudo é opcional. */
export function FichaDoAnuncio({
  valor,
  onMudar,
  marcaPadrao,
  envio,
  onMudarEnvio,
}: {
  valor: Ficha;
  onMudar: (v: Ficha) => void;
  /** Nome do negócio, usado quando a marca fica em branco. */
  marcaPadrao: string | null;
  /** null: a Loja da marca já tem o pacote e o prazo. */
  envio: EnvioDoProduto | null;
  onMudarEnvio: (v: EnvioDoProduto) => void;
}) {
  const campo = (
    chave: Exclude<keyof Ficha, "extras">,
    rotulo: string,
    { dica, exemplo, numero }: { dica?: string; exemplo?: string; numero?: boolean } = {},
  ) => (
    <Campo label={rotulo} hint={dica}>
      <input
        value={valor[chave]}
        maxLength={120}
        inputMode={numero ? "decimal" : undefined}
        placeholder={exemplo}
        onChange={(e) => onMudar({ ...valor, [chave]: e.target.value })}
        className={INPUT}
      />
    </Campo>
  );
  const campoEnvio = (chave: keyof EnvioDoProduto, rotulo: string) =>
    envio && (
      <Campo label={rotulo}>
        <input
          value={envio[chave]}
          maxLength={10}
          inputMode="decimal"
          onChange={(e) => onMudarEnvio({ ...envio, [chave]: e.target.value })}
          className={INPUT}
        />
      </Campo>
    );
  const mudarExtra = (n: number, novo: Partial<Ficha["extras"][number]>) =>
    onMudar({ ...valor, extras: valor.extras.map((e, i) => (i === n ? { ...e, ...novo } : e)) });

  return (
    <details>
      <summary className="min-h-11 cursor-pointer text-[14px] font-medium text-[var(--ink)]">
        Ficha do anúncio (opcional)
      </summary>
      <p className={`mb-4 ${NOTA}`}>
        Os marketplaces pedem esses dados. Preenchidos aqui, eles já aparecem em "Anunciar produto".
      </p>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {campo("marca", "Marca", {
          dica: marcaPadrao ? `Em branco, vai "${marcaPadrao}".` : undefined,
        })}
        {campo("modelo", "Modelo", { exemplo: "ex: Pontilhado A5" })}
        {campo("material", "Material", { exemplo: "ex: Cerâmica" })}
        {campo("cor", "Cor", { exemplo: "ex: Amarelo" })}
        {campo("unidades", "Unidades por embalagem", {
          numero: true,
          dica: "1 para peça avulsa, 3 para um kit com três.",
        })}
      </div>

      <fieldset className="mt-4">
        <legend className={SUBTITULO}>Medidas da peça, sem a embalagem (cm)</legend>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {campo("alturaCm", "Altura", { numero: true })}
          {campo("larguraCm", "Largura", { numero: true })}
          {campo("comprimentoCm", "Comprimento", { numero: true })}
        </div>
      </fieldset>

      {envio && (
        <fieldset className="mt-4">
          <legend className={SUBTITULO}>Pacote pronto para envio</legend>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {campoEnvio("pesoKg", "Peso (kg)")}
            {campoEnvio("alturaCm", "Altura (cm)")}
            {campoEnvio("larguraCm", "Largura (cm)")}
            {campoEnvio("comprimentoCm", "Comprimento (cm)")}
          </div>
          <p className={`mt-1 ${NOTA}`}>
            Pese e meça já embalado: o frete sai daqui. 200 gramas é 0,2.
          </p>
          <div className="mt-4 sm:max-w-[240px]">
            {campoEnvio("prazo", "Prazo de produção (dias úteis)")}
          </div>
        </fieldset>
      )}

      <fieldset className="mt-4">
        <legend className={SUBTITULO}>Outras características</legend>
        <p className={`mb-2 ${NOTA}`}>
          Use o nome que aparece no marketplace, como "Quantidade de folhas" ou "Capacidade em
          volume".
        </p>
        <ul className="space-y-2">
          {valor.extras.map((e, n) => (
            <li key={n} className="flex gap-2">
              <input
                aria-label={`Característica ${n + 1}`}
                placeholder="ex: Quantidade de folhas"
                maxLength={120}
                value={e.nome}
                onChange={(ev) => mudarExtra(n, { nome: ev.target.value })}
                className={INPUT}
              />
              <input
                aria-label={`Valor da característica ${n + 1}`}
                placeholder="ex: 80"
                maxLength={120}
                value={e.valor}
                onChange={(ev) => mudarExtra(n, { valor: ev.target.value })}
                className={INPUT}
              />
              <button
                type="button"
                aria-label={`Tirar a característica ${n + 1}`}
                onClick={() =>
                  onMudar({ ...valor, extras: valor.extras.filter((_, i) => i !== n) })
                }
                className="flex min-h-11 min-w-11 items-center justify-center text-[var(--muted)] hover:text-[var(--ink)]"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
        {valor.extras.length < EXTRAS_MAX && (
          <button
            type="button"
            className={`${BTN_MIUDO} mt-2`}
            onClick={() =>
              onMudar({ ...valor, extras: [...valor.extras, { nome: "", valor: "" }] })
            }
          >
            Adicionar característica
          </button>
        )}
      </fieldset>
    </details>
  );
}
