import type { CategoriaRevista, DadosRevista, ProdutoRevista } from "./vitrine";

export type EntradaRevistas = {
  loja: Pick<DadosRevista["loja"], "colecao_titulo" | "capa_destaques_foto_id" | "capa_novidades_foto_id">;
  categorias: CategoriaRevista[];
  produtos: ProdutoRevista[];
};
type TipoRevista = "destaques" | "novidades" | "categoria";
export type RevistaLoja = { slug: string; tipo: TipoRevista; categoriaId: string | null; titulo: string; produtoIds: string[]; capa: string | null };

// Regra de negócio fixa (revista.md 1.1 e 1.3): ordem das revistas e endereços.
export function slugDeRevista(nome: string): string {
  const slug = nome.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+/, "").slice(0, 60).replace(/-+$/, "");
  return slug || "revista";
}

function capaDa(produtos: ProdutoRevista[], fotoId: string | null): string | null {
  if (fotoId) {
    for (const p of produtos) for (const c of p.cores) for (const f of c.fotos) if (f.id === fotoId) return f.caminho;
  }
  return produtos.find((p) => p.capa_caminho)?.capa_caminho ?? null;
}

export function montarRevistas({ loja, categorias, produtos }: EntradaRevistas): RevistaLoja[] {
  // ordem não é única (padrão 0): o id desempata, para painel e vitrine darem sempre os mesmos endereços e a mesma ordem.
  const porOrdem = (a: { ordem: number; id: string }, b: { ordem: number; id: string }) => a.ordem - b.ordem || a.id.localeCompare(b.id);
  const ordenadas = [...categorias].sort(porOrdem);
  const posicao = new Map(ordenadas.map((c, i) => [c.id, i]));
  const naOrdemDaLoja = (a: ProdutoRevista, b: ProdutoRevista) =>
    (posicao.get(a.categoria_id) ?? ordenadas.length) - (posicao.get(b.categoria_id) ?? ordenadas.length) || porOrdem(a, b);
  const monta = (tipo: TipoRevista, categoriaId: string | null, titulo: string, itens: ProdutoRevista[], fotoId: string | null) => ({
    tipo, categoriaId, titulo, produtoIds: itens.map((p) => p.id), capa: capaDa(itens, fotoId),
  });

  const novidades = produtos.filter((p) => p.novidade)
    .sort((a, b) => (b.publicado_em ?? "").localeCompare(a.publicado_em ?? "") || naOrdemDaLoja(a, b));
  const lista: RevistaLoja[] = [
    { slug: "destaques", ...monta("destaques", null, loja.colecao_titulo ?? "Destaques", produtos.filter((p) => p.destaque).sort(naOrdemDaLoja), loja.capa_destaques_foto_id) },
    { slug: "novidades", ...monta("novidades", null, "Novidades", novidades, loja.capa_novidades_foto_id) },
  ];
  const usados = new Set(["destaques", "novidades"]);
  for (const c of ordenadas) {
    const itens = produtos.filter((p) => p.categoria_id === c.id).sort(porOrdem);
    if (!itens.length) continue;
    const base = slugDeRevista(c.nome);
    let slug = base;
    for (let n = 2; usados.has(slug); n++) slug = `${base}-${n}`;
    usados.add(slug);
    lista.push({ slug, ...monta("categoria", c.id, c.nome, itens, c.capa_foto_id) });
  }
  return lista.filter((r) => r.produtoIds.length);
}

export function proximaRevista(revistas: RevistaLoja[], slug: string): RevistaLoja | null {
  if (revistas.length < 2) return null;
  const i = revistas.findIndex((r) => r.slug === slug);
  return revistas[(i + 1) % revistas.length];
}

export function revistaDaCategoria(revistas: RevistaLoja[], produto: Pick<ProdutoRevista, "categoria_id">): RevistaLoja | null {
  return revistas.find((r) => r.tipo === "categoria" && r.categoriaId === produto.categoria_id) ?? null;
}

export type Pagina = { tipo: "capa"; titulo: string; total: number; foto: string | null } | { tipo: "produto"; produtoId: string } | { tipo: "final" };

// Regra de negócio fixa (revista.md 1.2): capa → produtos na ordem da revista → página final.
export function montarPaginas(revista: RevistaLoja): Pagina[] {
  return [
    { tipo: "capa", titulo: revista.titulo, total: revista.produtoIds.length, foto: revista.capa },
    ...revista.produtoIds.map((produtoId): Pagina => ({ tipo: "produto", produtoId })),
    { tipo: "final" },
  ];
}

// Índice da página do produto; -1 se ele não está na revista.
export function paginaDoProduto(paginas: Pagina[], produtoId: string): number {
  return paginas.findIndex((p) => p.tipo === "produto" && p.produtoId === produtoId);
}
