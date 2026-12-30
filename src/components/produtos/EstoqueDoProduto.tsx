// Seção "Variações e estoque" do cadastro (VND-03, ONE-288): variações com preço
// próprio, com ou sem controle de estoque. Quantidade de variação que
// já existe só muda pela aba Estoque, que deixa o movimento no histórico. SKU e
// EAN ficam no bloco Códigos (CodigosDoProduto).

import { Trash2 } from "lucide-react";
import { Campo } from "@/components/ui/Campo";
import { BTN_MIUDO } from "@/lib/botoes";
import { vazia, type EstadoEstoque, type VariacaoEditavel } from "./useEstoqueDoProduto";

const INPUT =
  "w-full rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-[14px] text-[var(--ink)] focus:border-[var(--secondary-text)] focus:outline-none";

export function EstoqueDoProduto({
  estado,
  onMudar,
  carregando,
  tipo,
}: {
  estado: EstadoEstoque;
  onMudar: (e: EstadoEstoque) => void;
  carregando: boolean;
  tipo: string;
}) {
  const mudarVariacao = (chave: string, m: Partial<VariacaoEditavel>) =>
    onMudar({
      ...estado,
      variacoes: estado.variacoes.map((v) => (v.chave === chave ? { ...v, ...m } : v)),
    });

  return (
    <fieldset className="mb-4 rounded-xl border border-[var(--line)] p-4">
      <legend className="px-1 text-[12px] text-[var(--muted)]">Variações e estoque</legend>
      <label className="flex min-h-11 cursor-pointer items-center gap-3 text-[14px] text-[var(--ink)]">
        <input
          type="checkbox"
          checked={estado.temVariacoes}
          onChange={(e) => onMudar({ ...estado, temVariacoes: e.target.checked })}
          className="h-4 w-4 accent-[var(--secondary-text)]"
        />
        Tem variação (cor, tamanho, versão)
      </label>
      <label className="flex min-h-11 cursor-pointer items-center gap-3 text-[14px] text-[var(--ink)]">
        <input
          type="checkbox"
          checked={estado.controla}
          onChange={(e) => onMudar({ ...estado, controla: e.target.checked })}
          className="h-4 w-4 accent-[var(--secondary-text)]"
        />
        Controlar estoque deste produto
      </label>
      {!estado.controla && tipo !== "fisico" && (
        <p className="text-[12px] text-[var(--muted)]">
          Serviço e produto digital normalmente não precisam.
        </p>
      )}

      {carregando && <p className="mt-2 text-[13px] text-[var(--muted)]">Carregando…</p>}

      {!carregando && !estado.temVariacoes && estado.variacoes.some((v) => v.id) && (
        <p className="text-[12px] text-[var(--danger)]">
          Ao salvar, as variações cadastradas saem do produto.
        </p>
      )}

      {!carregando && !estado.temVariacoes && estado.controla && (
        <div className="mt-2 grid grid-cols-2 gap-3">
          {estado.padrao.id ? (
            <p className="col-span-2 text-[13px] text-[var(--ink-soft)]">
              {estado.padrao.saldo ?? 0} no estoque. Pra mudar a quantidade, use a aba Estoque.
            </p>
          ) : (
            <Campo label="Quantidade agora">
              <input
                type="number"
                inputMode="numeric"
                min="0"
                step="1"
                value={estado.padrao.inicial}
                onChange={(e) =>
                  onMudar({ ...estado, padrao: { ...estado.padrao, inicial: e.target.value } })
                }
                className={INPUT}
                placeholder="0"
              />
            </Campo>
          )}
          <Campo label="Estoque mínimo" hint="abaixo disso, aparece como estoque baixo">
            <input
              type="number"
              inputMode="numeric"
              min="0"
              step="1"
              value={estado.padrao.minimo}
              onChange={(e) =>
                onMudar({ ...estado, padrao: { ...estado.padrao, minimo: e.target.value } })
              }
              className={INPUT}
              placeholder="0"
            />
          </Campo>
        </div>
      )}

      {!carregando && estado.temVariacoes && (
        <ul className="mt-2 flex flex-col gap-3">
          <li className="text-[12.5px] text-[var(--muted)]">
            Preço vazio segue o preço de venda do produto.
          </li>
          {estado.variacoes.map((v, idx) => (
            <li
              key={v.chave}
              className="grid grid-cols-2 items-end gap-2 rounded-lg bg-[var(--surface)] p-3 sm:grid-cols-[minmax(0,1fr)_112px_44px]"
            >
              <Campo label={`Variação ${idx + 1}`}>
                <input
                  value={v.variacao}
                  maxLength={80}
                  onChange={(e) => mudarVariacao(v.chave, { variacao: e.target.value })}
                  className={INPUT}
                  placeholder="ex: azul"
                />
              </Campo>
              <Campo label="Preço (R$)">
                <input
                  inputMode="decimal"
                  value={v.preco}
                  onChange={(e) => mudarVariacao(v.chave, { preco: e.target.value })}
                  className={INPUT}
                />
              </Campo>
              <button
                type="button"
                disabled={estado.variacoes.length === 1}
                onClick={() =>
                  onMudar({
                    ...estado,
                    variacoes: estado.variacoes.filter((x) => x.chave !== v.chave),
                  })
                }
                aria-label={`Remover variação ${idx + 1}`}
                className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-[var(--muted)] hover:bg-white hover:text-[var(--ink)] disabled:opacity-40"
              >
                <Trash2 size={16} aria-hidden="true" />
              </button>
              {estado.controla && (
                <div className="col-span-2 grid grid-cols-2 items-end gap-2 sm:col-span-3">
                  {v.id ? (
                    <p className="pb-2 text-[13px] text-[var(--ink-soft)]">
                      {v.saldo ?? 0} no estoque
                    </p>
                  ) : (
                    <Campo label="Quantidade agora">
                      <input
                        type="number"
                        inputMode="numeric"
                        min="0"
                        step="1"
                        value={v.inicial}
                        onChange={(e) => mudarVariacao(v.chave, { inicial: e.target.value })}
                        className={INPUT}
                        placeholder="0"
                      />
                    </Campo>
                  )}
                  <Campo label="Mínimo">
                    <input
                      type="number"
                      inputMode="numeric"
                      min="0"
                      step="1"
                      value={v.minimo}
                      onChange={(e) => mudarVariacao(v.chave, { minimo: e.target.value })}
                      className={INPUT}
                      placeholder="0"
                    />
                  </Campo>
                </div>
              )}
            </li>
          ))}
          <li>
            <button
              type="button"
              onClick={() => onMudar({ ...estado, variacoes: [...estado.variacoes, vazia()] })}
              className={`${BTN_MIUDO} bg-white`}
            >
              + Variação
            </button>
          </li>
        </ul>
      )}
    </fieldset>
  );
}
