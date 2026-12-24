import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  fichaVazia,
  lerFichaAnuncio,
  type DadosParaPreencher,
  type RespostaComum,
} from "./fichaAnuncio";
import { lerDetalhes } from "./lojaDaMarca";

// O que a Pólia já sabe para preencher a ficha de um marketplace (VND-49). Tudo aqui é
// ajuda: falha de leitura vira campo em branco, nunca impede o anúncio.

const TABELA = "anuncio_respostas" as never;

const lista = (v: unknown): RespostaComum[] =>
  Array.isArray(v)
    ? v.filter((r): r is RespostaComum => !!r && typeof r === "object" && typeof r.id === "string")
    : [];

export async function dadosParaPreencher(p: {
  userId: string;
  canal: string;
  produtoId: string;
  categoriaId: string;
}): Promise<DadosParaPreencher> {
  const ler = () =>
    supabaseAdmin
      .from(TABELA)
      .select("respostas")
      .eq("user_id", p.userId)
      .eq("canal", p.canal)
      .eq("categoria_id", p.categoriaId);
  try {
    const [produto, perfil, doProduto, daCategoria] = await Promise.all([
      supabaseAdmin
        .from("produtos")
        .select("ficha_anuncio, detalhes_loja" as never)
        .eq("user_id", p.userId)
        .eq("id", p.produtoId)
        .maybeSingle(),
      supabaseAdmin.from("profiles").select("business_name").eq("id", p.userId).maybeSingle(),
      ler().eq("produto_id", p.produtoId).maybeSingle(),
      ler()
        .neq("produto_id", p.produtoId)
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);
    const cadastro = produto.data as { ficha_anuncio?: unknown; detalhes_loja?: unknown } | null;
    const respostas = (r: { data: unknown }) =>
      lista((r.data as { respostas?: unknown } | null)?.respostas);
    return {
      ficha: lerFichaAnuncio(cadastro?.ficha_anuncio),
      detalhes: lerDetalhes(cadastro?.detalhes_loja),
      marcaPadrao: (perfil.data as { business_name?: string | null } | null)?.business_name ?? "",
      doProduto: respostas(doProduto),
      daCategoria: respostas(daCategoria),
    };
  } catch (e) {
    console.error("ficha_anuncio_ler", e);
    return { ficha: fichaVazia(), detalhes: [], marcaPadrao: "", doProduto: [], daCategoria: [] };
  }
}

/** A categoria que ela escolheu da última vez para este produto neste canal. */
export async function categoriaGuardada(
  userId: string,
  canal: string,
  produtoId: string,
): Promise<{ id: string; nome: string } | null> {
  const { data } = await supabaseAdmin
    .from(TABELA)
    .select("categoria_id, categoria_nome")
    .eq("user_id", userId)
    .eq("canal", canal)
    .eq("produto_id", produtoId)
    .maybeSingle();
  const c = data as { categoria_id: string; categoria_nome: string | null } | null;
  return c ? { id: c.categoria_id, nome: c.categoria_nome || "Categoria do último envio" } : null;
}

/** Depois de conferida a ficha. Quem chama já conferiu que o produto é da dona. */
export async function guardarRespostas(p: {
  userId: string;
  canal: string;
  produtoId: string;
  categoria: { id: string; nome?: string };
  respostas: RespostaComum[];
}): Promise<void> {
  const { error } = await supabaseAdmin.from(TABELA).upsert(
    {
      user_id: p.userId,
      produto_id: p.produtoId,
      canal: p.canal,
      categoria_id: p.categoria.id,
      categoria_nome: p.categoria.nome ?? null,
      respostas: p.respostas.filter((r) => r.valorId || r.texto?.trim()),
      updated_at: new Date().toISOString(),
    } as never,
    { onConflict: "produto_id,canal" },
  );
  if (error) console.error("ficha_anuncio_guardar", error);
}
