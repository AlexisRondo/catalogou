import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { montarRevistas, type RevistaLoja } from "@/lib/revista";
import type { ProdutoRevista } from "@/lib/vitrine";
import type { Database } from "@/lib/supabase/tipos";

const QUATORZE_DIAS = 14 * 24 * 60 * 60 * 1000;
const porOrdem = (a: { ordem: number; id: string }, b: { ordem: number; id: string }) => a.ordem - b.ordem || a.id.localeCompare(b.id);

export type FotoCapa = { id: string; caminho: string };

// Serviço externo + fronteira: lê com o cliente da dona (RLS) e monta as revistas com a mesma regra da vitrine pública.
export async function carregarRevistasPainel(
  supabase: SupabaseClient<Database>, lojaId: string,
): Promise<{ revistas: RevistaLoja[]; fotos: Map<string, FotoCapa[]> }> {
  const [loja, categorias, produtos] = await Promise.all([
    supabase.from("lojas").select("colecao_titulo, capa_destaques_foto_id, capa_novidades_foto_id").eq("id", lojaId).single(),
    supabase.from("categorias").select("id, nome, ordem, capa_foto_id").eq("loja_id", lojaId),
    supabase
      .from("produtos")
      .select("id, categoria_id, nome, descricao, preco_centavos, destaque, ordem, publicado_em, cores(id, nome, hex, ordem, fotos(id, caminho, ordem))")
      .eq("loja_id", lojaId).eq("status", "publicado"),
  ]);
  if (loja.error || categorias.error || produtos.error) throw new Error("Não foi possível carregar as revistas.");

  const limite = Date.now() - QUATORZE_DIAS;
  const ordemCategoria = new Map(categorias.data.map((c) => [c.id, c.ordem]));
  const lista: ProdutoRevista[] = produtos.data.map((p) => {
    // Cor sem foto fica de fora, como na vitrine.
    const cores = [...p.cores].filter((c) => c.fotos.length > 0).sort(porOrdem).map((c) => ({
      id: c.id, nome: c.nome, hex: c.hex, ordem: c.ordem, variantes: [],
      fotos: [...c.fotos].sort(porOrdem).map((f) => ({ id: f.id, caminho: f.caminho, ordem: f.ordem })),
    }));
    return {
      id: p.id, categoria_id: p.categoria_id, nome: p.nome, descricao: p.descricao, preco_centavos: p.preco_centavos,
      destaque: p.destaque, ordem: p.ordem, publicado_em: p.publicado_em,
      novidade: p.publicado_em !== null && new Date(p.publicado_em).getTime() >= limite,
      capa_caminho: cores[0]?.fotos[0]?.caminho ?? null, cores,
    };
  });
  lista.sort((a, b) => (ordemCategoria.get(a.categoria_id) ?? 0) - (ordemCategoria.get(b.categoria_id) ?? 0) || a.ordem - b.ordem);

  const revistas = montarRevistas({ loja: loja.data, categorias: categorias.data, produtos: lista });
  const porId = new Map(lista.map((p) => [p.id, p]));
  const fotos = new Map<string, FotoCapa[]>(revistas.map((r) => [
    r.slug,
    r.produtoIds.flatMap((id) => porId.get(id)!.cores.flatMap((c) => c.fotos.map((f) => ({ id: f.id, caminho: f.caminho })))),
  ]));
  return { revistas, fotos };
}
