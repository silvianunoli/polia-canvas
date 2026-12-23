// Trazer do Mercado Livre o que "Criar produto novo" não trazia: descrição,
// medidas da embalagem e fotos (VND-46). Puro: sem rede nem banco.

export interface AnuncioCompletoMl {
  id?: string;
  attributes?: Array<{
    id?: string;
    value_name?: string | null;
    value_struct?: { number?: number; unit?: string } | null;
  }>;
  pictures?: Array<{ secure_url?: string; url?: string }>;
}

/** O cadastro da Pólia guarda até 5 fotos por produto (MAX_FOTOS_PRODUTO, em loja.ts). */
export const FOTOS_POR_PRODUTO = 5;
/** Tamanho e formatos que o bucket produtos-fotos aceita. */
export const FOTO_BYTES_MAX = 3 * 1024 * 1024;
export const FORMATOS_FOTO: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

const POR_UNIDADE: Record<string, number> = {
  kg: 1,
  g: 0.001,
  mg: 0.000001,
  cm: 1,
  mm: 0.1,
  m: 100,
};

/** "200 g" vira 0,2; "10 cm" vira 10. Sem unidade conhecida não chuta. */
function medida(
  anuncio: AnuncioCompletoMl,
  atributo: string,
  unidades: string[],
  maximo: number,
): number | null {
  const a = (anuncio.attributes ?? []).find((x) => x.id === atributo);
  const doTexto = /^\s*(\d+(?:[.,]\d+)?)\s*([a-z]+)\s*$/i.exec(a?.value_name ?? "");
  const numero = a?.value_struct?.number ?? (doTexto ? Number(doTexto[1].replace(",", ".")) : NaN);
  const unidade = (a?.value_struct?.unit ?? doTexto?.[2] ?? "").toLowerCase();
  if (!unidades.includes(unidade) || !(numero > 0)) return null;
  const valor = Math.round(numero * POR_UNIDADE[unidade] * 1000) / 1000;
  return valor > 0 && valor <= maximo ? valor : null;
}

export type MedidasDoProduto = {
  peso_kg: number | null;
  altura_cm: number | null;
  largura_cm: number | null;
  comprimento_cm: number | null;
};

/** Embalagem que a vendedora informou no anúncio, nos limites do cadastro da Pólia. */
export function medidasDoAnuncio(a: AnuncioCompletoMl): MedidasDoProduto {
  const cm = (id: string) => medida(a, id, ["cm", "mm", "m"], 200);
  return {
    peso_kg: medida(a, "SELLER_PACKAGE_WEIGHT", ["kg", "g", "mg"], 100),
    altura_cm: cm("SELLER_PACKAGE_HEIGHT"),
    largura_cm: cm("SELLER_PACKAGE_WIDTH"),
    comprimento_cm: cm("SELLER_PACKAGE_LENGTH"),
  };
}

/** Só endereço https da rede de imagens do Mercado Livre: o servidor vai baixar. */
export function fotosDoAnuncio(a: AnuncioCompletoMl): string[] {
  const urls = (a.pictures ?? []).flatMap((p) => {
    try {
      const u = new URL(p.secure_url || p.url || "");
      u.protocol = "https:";
      return /(^|\.)mlstatic\.com$/.test(u.hostname) && !u.port ? [u.toString()] : [];
    } catch {
      return [];
    }
  });
  return [...new Set(urls)].slice(0, FOTOS_POR_PRODUTO);
}
