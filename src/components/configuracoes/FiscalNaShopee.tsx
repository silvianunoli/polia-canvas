import { CSOSNS, ORIGENS, UNIDADES, type DadosFiscais } from "@/lib/dadosFiscais";
import type { FiscalShopee } from "@/lib/shopeePublicar";
import { CAMPO, NOTA, ROTULO } from "./AnunciarNoTiktok";

type Opcoes = ReadonlyArray<readonly [string, string]>;

/** Os dados fiscais que vão no anúncio da Shopee, e ficam guardados no produto. */
export function FiscalNaShopee({
  valor,
  onMudar,
  sugerido,
  obrigatorio = false,
}: {
  valor: DadosFiscais;
  onMudar: (v: DadosFiscais) => void;
  /** CFOP, CSOSN, origem e unidade vieram do último produto preenchido. */
  sugerido: boolean;
  obrigatorio?: boolean;
}) {
  const mudar = (chave: keyof FiscalShopee, v: string) => onMudar({ ...valor, [chave]: v });
  const texto = (chave: keyof FiscalShopee, rotulo: string, dica: string, max: number) => (
    <div>
      <label htmlFor={`fiscal-${chave}`} className={NOTA}>
        {rotulo}
      </label>
      <input
        id={`fiscal-${chave}`}
        inputMode="numeric"
        maxLength={max}
        className={CAMPO}
        aria-describedby={`fiscal-${chave}-dica`}
        value={valor[chave]}
        onChange={(e) => mudar(chave, e.target.value)}
      />
      <p id={`fiscal-${chave}-dica`} className={`${NOTA} mt-1`}>
        {dica}
      </p>
    </div>
  );
  const lista = (chave: keyof FiscalShopee, rotulo: string, opcoes: Opcoes) => (
    <div>
      <label htmlFor={`fiscal-${chave}`} className={NOTA}>
        {rotulo}
      </label>
      <select
        id={`fiscal-${chave}`}
        className={CAMPO}
        value={valor[chave]}
        onChange={(e) => mudar(chave, e.target.value)}
      >
        <option value="">Não preenchido</option>
        {opcoes.map(([v, nome]) => (
          <option key={v} value={v}>
            {nome}
          </option>
        ))}
      </select>
    </div>
  );
  const comCodigo = (o: Opcoes) => o.map(([v, n]) => [v, `${v}: ${n}`] as const);

  return (
    <fieldset className="space-y-3">
      <legend className={ROTULO}>Dados fiscais</legend>
      <p className={NOTA}>
        Vão para a Shopee no anúncio e ficam guardados no produto. A Shopee aceita todos ou nenhum
        {obrigatorio
          ? "."
          : ", e recusa o anúncio sem eles quando é ela quem emite a nota da loja."}{" "}
        Na dúvida sobre os códigos, confirme com a contabilidade.
      </p>
      {sugerido && (
        <p className={NOTA}>
          CFOP, CSOSN, origem e unidade vieram do último produto preenchido. Confira se valem para
          este.
        </p>
      )}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {texto("ncm", "NCM", "8 números.", 10)}
        {texto("cest", "CEST (se o produto tiver)", "7 números. Em branco vai como sem CEST.", 9)}
        {texto("cfopInterno", "CFOP no mesmo estado", "4 números, começa com 5.", 5)}
        {texto("cfopExterno", "CFOP para outro estado", "4 números, começa com 6.", 5)}
        {lista("csosn", "CSOSN", comCodigo(CSOSNS))}
        {lista("origem", "Origem", comCodigo(ORIGENS))}
        {lista(
          "unidade",
          "Unidade de medida",
          UNIDADES.map((u) => [u, u] as const),
        )}
      </div>
    </fieldset>
  );
}
