// Bloco "Códigos" do cadastro: SKU e EAN do produto e de cada variação. Opcionais;
// os botões preenchem só o que está vazio e nada é gravado antes do "Salvar produto".

import { useState } from "react";
import { Campo } from "@/components/ui/Campo";
import { BTN_MIUDO } from "@/lib/botoes";
import {
  chaveDoSku,
  completarCodigos,
  eanInterno,
  eanValido,
  limparEan,
  SKU_MAX,
  type Codigos,
} from "@/lib/codigosProduto";
import { lerCodigosEmUso, type VariacaoComCodigos } from "./codigosDados";

const INPUT =
  "w-full rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-[14px] text-[var(--ink)] focus:border-[var(--secondary-text)] focus:outline-none";

const erroDoEan = (ean: string) =>
  ean.trim() && !eanValido(ean) ? "Esse EAN não confere." : undefined;

export function CodigosDoProduto({
  userId,
  nome,
  valor,
  onMudar,
  variacoes,
  onMudarVariacao,
}: {
  userId: string;
  nome: string;
  valor: Codigos;
  onMudar: (v: Codigos) => void;
  variacoes: VariacaoComCodigos[];
  onMudarVariacao: (chave: string, codigos: Codigos) => void;
}) {
  const [gerando, setGerando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  const todos = [valor, ...variacoes];
  const faltaSku = todos.some((c) => !c.sku.trim());
  const faltaEan = todos.some((c) => !c.ean.trim());
  const semNome = !nome.trim();

  const gerar = async (qual: "sku" | "ean") => {
    setGerando(true);
    setAviso(null);
    const uso = await lerCodigosEmUso(userId);
    setGerando(false);
    if (!uso) {
      setAviso("A Pólia One não conseguiu gerar agora. Tenta de novo.");
      return;
    }
    // O que está digitado e ainda não foi salvo também conta como usado.
    for (const c of todos) {
      if (c.sku.trim()) uso.skus.add(chaveDoSku(c.sku));
      if (c.ean.trim()) uso.eans.add(limparEan(c.ean));
    }
    const r = completarCodigos({ nome, ...valor }, variacoes, uso, {
      sku: qual === "sku",
      ean: qual === "ean",
    });
    onMudar(r.produto);
    for (const v of r.variacoes) onMudarVariacao(v.chave, { sku: v.sku, ean: v.ean });
  };

  return (
    <div className="space-y-4">
      <p className="text-[12.5px] text-[var(--muted)]">
        Opcionais. O SKU é o código que a marca usa para achar o produto. O EAN é o número do código
        de barras. A Pólia One gera os que estiverem vazios.
      </p>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Campo label="Código (SKU)">
          <input
            value={valor.sku}
            maxLength={SKU_MAX}
            onChange={(e) => onMudar({ ...valor, sku: e.target.value })}
            className={INPUT}
            placeholder="ex: CAN-LUA"
          />
        </Campo>
        <Campo label="EAN (código de barras)" error={erroDoEan(valor.ean)}>
          <input
            value={valor.ean}
            maxLength={20}
            inputMode="numeric"
            onChange={(e) => onMudar({ ...valor, ean: e.target.value })}
            className={INPUT}
            placeholder="8, 12, 13 ou 14 números"
          />
        </Campo>
      </div>

      {variacoes.length > 0 && (
        <ul className="flex flex-col gap-3" aria-label="Códigos das variações">
          {variacoes.map((v, i) => {
            const rotulo = v.nome.trim() || `Variação ${i + 1}`;
            return (
              <li
                key={v.chave}
                className="grid grid-cols-1 gap-3 rounded-lg bg-[var(--surface)] p-3 sm:grid-cols-2"
              >
                <Campo label={`SKU de ${rotulo}`}>
                  <input
                    value={v.sku}
                    maxLength={SKU_MAX}
                    onChange={(e) => onMudarVariacao(v.chave, { sku: e.target.value, ean: v.ean })}
                    className={INPUT}
                  />
                </Campo>
                <Campo label={`EAN de ${rotulo}`} error={erroDoEan(v.ean)}>
                  <input
                    value={v.ean}
                    maxLength={20}
                    inputMode="numeric"
                    onChange={(e) => onMudarVariacao(v.chave, { sku: v.sku, ean: e.target.value })}
                    className={INPUT}
                  />
                </Campo>
              </li>
            );
          })}
        </ul>
      )}

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => void gerar("sku")}
          disabled={gerando || !faltaSku || semNome}
          className={`${BTN_MIUDO} bg-white disabled:opacity-50`}
        >
          Gerar SKU
        </button>
        <button
          type="button"
          onClick={() => void gerar("ean")}
          disabled={gerando || !faltaEan}
          className={`${BTN_MIUDO} bg-white disabled:opacity-50`}
        >
          Gerar EAN
        </button>
      </div>
      {semNome && faltaSku && (
        <p className="text-[12.5px] text-[var(--muted)]">
          O SKU sai do nome: preencha o nome do produto para gerar.
        </p>
      )}
      {aviso && (
        <p role="alert" className="text-[12.5px] text-[var(--danger)]">
          {aviso}
        </p>
      )}
      <p className="text-[12.5px] text-[var(--muted)]">
        {todos.some((c) => eanInterno(c.ean)) ? "Este produto tem EAN de uso interno. " : ""}O EAN
        gerado aqui começa com 2 e serve para etiqueta e controle da marca. Marketplaces e nota
        fiscal pedem o EAN oficial, emitido pela GS1 Brasil. Quem já tem o oficial pode colar no
        campo.
      </p>
    </div>
  );
}
