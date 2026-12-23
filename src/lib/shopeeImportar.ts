// O que "Criar produto novo" traz da Shopee além de nome, preço e quantidade:
// descrição, peso, medidas e fotos (VND-47). Puro: sem rede nem banco.

import type { ItemApiShopee } from "../../supabase/functions/_shared/shopee.ts";

/** O cadastro da Pólia guarda até 5 fotos por produto (MAX_FOTOS_PRODUTO, em loja.ts). */
const FOTOS_POR_PRODUTO = 5;
/** Tamanho e formatos que o bucket produtos-fotos aceita. */
export const FOTO_BYTES_MAX = 3 * 1024 * 1024;
export const FORMATOS_FOTO: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};
const DESCRICAO_MAX = 10_000;

/** Fora do limite do cadastro fica vazio: melhor ela preencher do que o frete sair errado. */
function medida(v: unknown, maximo: number): number | null {
  const n = Math.round(Number(v) * 1000) / 1000;
  return Number.isFinite(n) && n > 0 && n <= maximo ? n : null;
}

/** A Shopee já responde em quilos e centímetros. */
export function medidasDoItem(item: ItemApiShopee) {
  return {
    peso_kg: medida(item.weight, 100),
    altura_cm: medida(item.dimension?.package_height, 200),
    largura_cm: medida(item.dimension?.package_width, 200),
    comprimento_cm: medida(item.dimension?.package_length, 200),
  };
}

export function descricaoDoItem(item: ItemApiShopee): string {
  const texto =
    item.description?.trim() ||
    (item.description_info?.extended_description?.field_list ?? [])
      .filter((c) => c.field_type === "text" && c.text?.trim())
      .map((c) => c.text!.trim())
      .join("\n\n");
  return texto.slice(0, DESCRICAO_MAX);
}

// Redes de imagem da Shopee. A de teste usa os mesmos domínios de base.
const REDES = /(^|\.)(susercontent\.com|shopeesz\.com|shopeemobile\.com|shopee\.(sg|com\.br))$/;

/** Só endereço https da rede de imagens da Shopee: é o servidor que vai baixar. */
export function fotosDoItem(item: ItemApiShopee): string[] {
  const urls = (item.image?.image_url_list ?? []).flatMap((bruta) => {
    try {
      const u = new URL(bruta);
      if (u.protocol === "http:") u.protocol = "https:";
      return u.protocol === "https:" && !u.port && !u.username && REDES.test(u.hostname)
        ? [u.toString()]
        : [];
    } catch {
      return [];
    }
  });
  return [...new Set(urls)].slice(0, FOTOS_POR_PRODUTO);
}
