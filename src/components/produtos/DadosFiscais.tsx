import { Campo } from "@/components/ui/Campo";
import {
  CSOSNS,
  NATUREZAS,
  ORIGENS,
  UNIDADES,
  type DadosFiscais as Fiscal,
} from "@/lib/dadosFiscais";

const INPUT =
  "w-full rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-[14px] text-[var(--ink)] focus:border-[var(--secondary-text)] focus:outline-none";

const NO_MARKETPLACE = "Obrigatório nos marketplaces.";

/** Campos da nota fiscal. Fechado por padrão: quem não vende em marketplace passa direto. */
export function DadosFiscais({ valor, onMudar }: { valor: Fiscal; onMudar: (v: Fiscal) => void }) {
  const texto = (
    chave: Exclude<keyof Fiscal, "natureza">,
    rotulo: string,
    { dica, max = 20 }: { dica?: string; max?: number } = {},
  ) => (
    <Campo label={rotulo} hint={dica}>
      <input
        value={valor[chave]}
        maxLength={max}
        onChange={(e) => onMudar({ ...valor, [chave]: e.target.value })}
        className={INPUT}
      />
    </Campo>
  );

  const lista = (
    chave: "origem" | "csosn" | "unidade",
    rotulo: string,
    opcoes: ReadonlyArray<readonly [string, string]>,
  ) => (
    <Campo label={rotulo} hint={NO_MARKETPLACE}>
      <select
        value={valor[chave]}
        onChange={(e) => onMudar({ ...valor, [chave]: e.target.value })}
        className={INPUT}
      >
        <option value="">Não preenchido</option>
        {opcoes.map(([v, nome]) => (
          <option key={v} value={v}>
            {nome}
          </option>
        ))}
      </select>
    </Campo>
  );

  return (
    <details>
      <summary className="min-h-11 cursor-pointer text-[14px] font-medium text-[var(--ink)]">
        Dados fiscais (opcional)
      </summary>
      <p className="mb-4 text-[12.5px] text-[var(--muted)]">
        Não precisam ser preenchidos para salvar o produto. Para vender em marketplaces, como o
        TikTok Shop, NCM, natureza da operação, CST de PIS e COFINS, origem, CSOSN e unidade de
        medida são obrigatórios. A Shopee pede também os dois CFOP. Na dúvida sobre os códigos,
        confirme com a contabilidade.
      </p>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {texto("ncm", "NCM", { dica: `8 números. ${NO_MARKETPLACE}`, max: 10 })}
        {texto("cest", "CEST", { dica: "7 números, só para alguns produtos.", max: 9 })}
        {texto("cfopInterno", "CFOP no mesmo estado", {
          dica: "4 números, começa com 5. A Shopee pede.",
          max: 5,
        })}
        {texto("cfopExterno", "CFOP para outro estado", {
          dica: "4 números, começa com 6. A Shopee pede.",
          max: 5,
        })}
        {texto("exTipi", "Ex TIPI", { max: 3 })}
        <fieldset>
          <legend className="mb-1.5 text-[12px] font-medium text-[var(--ink-soft)]">
            Natureza da operação
          </legend>
          {NATUREZAS.map((n) => (
            <label
              key={n.valor}
              className="flex min-h-11 cursor-pointer items-center gap-2 text-[14px] text-[var(--ink)]"
            >
              <input
                type="checkbox"
                checked={valor.natureza.includes(n.valor)}
                onChange={(e) =>
                  onMudar({
                    ...valor,
                    natureza: e.target.checked
                      ? [...valor.natureza, n.valor]
                      : valor.natureza.filter((v) => v !== n.valor),
                  })
                }
                className="h-4 w-4 accent-[var(--secondary-text)]"
              />
              {n.rotulo}
            </label>
          ))}
          <p className="text-[12.5px] text-[var(--muted)]">{NO_MARKETPLACE}</p>
        </fieldset>
        {texto("pisCofins", "CST de PIS e COFINS", {
          dica: `2 números. ${NO_MARKETPLACE}`,
          max: 2,
        })}
        {lista(
          "origem",
          "Origem",
          ORIGENS.map(([v, n]) => [v, `${v}: ${n}`] as const),
        )}
        {lista(
          "csosn",
          "CSOSN",
          CSOSNS.map(([v, n]) => [v, `${v}: ${n}`] as const),
        )}
        {lista(
          "unidade",
          "Unidade de medida",
          UNIDADES.map((u) => [u, u] as const),
        )}
        {texto("recopi", "RECOPI", { max: 40 })}
        {texto("fci", "Número da Ficha de Conteúdo de Importação", { max: 40 })}
        {texto("aliquota", "Alíquota de imposto aproximada (%)", { max: 6 })}
        {texto("adicionais", "Dados adicionais do produto", { max: 500 })}
      </div>
    </details>
  );
}
