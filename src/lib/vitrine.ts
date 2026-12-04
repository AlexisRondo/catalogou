import { cacheLife, cacheTag } from "next/cache";
import { criarClienteAnonimo } from "@/lib/supabase/anonimo";
import type { StatusPublico } from "@/lib/status";
import type { Database } from "@/lib/supabase/tipos";

export type VarianteRevista = { id: string; tamanho: string; status: StatusPublico; quantidade: number | null; ordem: number };
export type FotoRevista = { id: string; caminho: string; ordem: number };
export type CorRevista = { id: string; nome: string; hex: string; ordem: number; fotos: FotoRevista[]; variantes: VarianteRevista[] };
export type ProdutoRevista = {
  id: string; categoria_id: string; nome: string; descricao: string; preco_centavos: number;
  destaque: boolean; novidade: boolean; ordem: number; capa_caminho: string | null; publicado_em: string | null; cores: CorRevista[];
};
export type CategoriaRevista = { id: string; nome: string; ordem: number; capa_foto_id: string | null };
export type DadosRevista = {
  loja: {
    id: string; slug: string; nome: string; whatsapp: string; informacoes: string; logo_caminho: string | null;
    cor_destaque: string; pedido_minimo_tipo: string | null; pedido_minimo_valor: number | null; assistente_ligada: boolean;
    colecao_titulo: string | null; capa_destaques_foto_id: string | null; capa_novidades_foto_id: string | null;
  };
  categorias: CategoriaRevista[];
  produtos: ProdutoRevista[];
};

type Anonimo = ReturnType<typeof criarClienteAnonimo>;
type Tabela = "vitrine_categorias" | "vitrine_produtos" | "vitrine_cores" | "vitrine_fotos" | "vitrine_variantes";

// Repetição real (5 tabelas): o PostgREST corta em 1000 linhas por resposta, então lê em páginas ordenadas por id.
async function lerTudo<T extends Tabela>(supabase: Anonimo, tabela: T, lojaId: string) {
  type Linha = Database["public"]["Views"][T]["Row"];
  const tudo: Linha[] = [];
  for (let de = 0; ; de += 1000) {
    // O tipo genérico de .from() não aceita o nome da tabela como variável; o resultado é re-tipado por Linha.
    const consulta = supabase.from(tabela as "vitrine_cores").select("*").eq("loja_id", lojaId).order("id").range(de, de + 999);
    const { data, error } = await consulta;
    if (error) throw new Error(`Falha ao ler ${tabela}: ${error.message}`);
    tudo.push(...(data as unknown as Linha[]));
    if (data.length < 1000) return tudo;
  }
}

const porOrdem = <T extends { ordem: number }>(a: T, b: T) => a.ordem - b.ordem;

// Serviço externo + fronteira: leitura pública só pelas views, com cliente sem sessão, em cache por loja (5 min)
// e invalidada pelas ações do painel/admin (tags vitrine:<loja_id> e vitrine-slug:<slug>).
export async function carregarRevista(slug: string): Promise<DadosRevista | null> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 300, expire: 3600 });
  cacheTag(`vitrine-slug:${slug}`);

  const supabase = criarClienteAnonimo();
  const { data: loja, error } = await supabase
    .from("vitrine_lojas")
    .select("id, slug, nome, whatsapp, informacoes, logo_caminho, cor_destaque, pedido_minimo_tipo, pedido_minimo_valor, assistente_ligada, colecao_titulo, capa_destaques_foto_id, capa_novidades_foto_id")
    .eq("slug", slug)
    .maybeSingle();
  if (error) throw new Error(`Falha ao ler a loja: ${error.message}`);
  if (!loja) return null;
  cacheTag(`vitrine:${loja.id}`);

  const [categorias, produtos, cores, fotos, variantes] = await Promise.all([
    lerTudo(supabase, "vitrine_categorias", loja.id),
    lerTudo(supabase, "vitrine_produtos", loja.id),
    lerTudo(supabase, "vitrine_cores", loja.id),
    lerTudo(supabase, "vitrine_fotos", loja.id),
    lerTudo(supabase, "vitrine_variantes", loja.id),
  ]);

  const fotosDaCor = Map.groupBy(fotos, (f) => f.cor_id);
  const variantesDaCor = Map.groupBy(variantes, (v) => v.cor_id);
  const coresDoProduto = Map.groupBy(cores, (c) => c.produto_id);
  const ordemCategoria = new Map(categorias.map((c) => [c.id, c.ordem]));

  const lista: ProdutoRevista[] = produtos.map((p) => ({
    id: p.id, categoria_id: p.categoria_id, nome: p.nome, descricao: p.descricao, preco_centavos: p.preco_centavos,
    destaque: p.destaque, novidade: p.novidade === true, ordem: p.ordem, capa_caminho: p.capa_caminho, publicado_em: p.publicado_em,
    cores: (coresDoProduto.get(p.id) ?? []).sort(porOrdem).map((c) => ({
      id: c.id, nome: c.nome, hex: c.hex, ordem: c.ordem,
      fotos: (fotosDaCor.get(c.id) ?? []).map((f) => ({ id: f.id, caminho: f.caminho, ordem: f.ordem })).sort(porOrdem),
      variantes: (variantesDaCor.get(c.id) ?? []).map((v) => ({
        id: v.id, tamanho: v.tamanho, status: v.status as StatusPublico, quantidade: v.quantidade, ordem: v.ordem,
      })).sort(porOrdem),
    })),
  }));
  lista.sort((a, b) => (ordemCategoria.get(a.categoria_id) ?? 0) - (ordemCategoria.get(b.categoria_id) ?? 0) || a.ordem - b.ordem);

  return {
    loja: { ...loja, assistente_ligada: loja.assistente_ligada === true },
    categorias: categorias.map((c) => ({ id: c.id, nome: c.nome, ordem: c.ordem, capa_foto_id: c.capa_foto_id })).sort(porOrdem),
    produtos: lista,
  };
}
