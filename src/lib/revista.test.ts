import { describe, expect, it } from "vitest";
import { montarPaginas, montarRevistas, paginaDoProduto, proximaRevista, revistaDaCategoria, slugDeRevista, type RevistaLoja } from "./revista";
import type { ProdutoRevista } from "./vitrine";

function produto(id: string, categoria_id: string, extra: Partial<ProdutoRevista> = {}): ProdutoRevista {
  return {
    id, categoria_id, nome: `Produto ${id}`, descricao: "", preco_centavos: 1000, destaque: false, novidade: false,
    ordem: 0, capa_caminho: `loja/${id}/capa.webp`, publicado_em: null, cores: [], ...extra,
  };
}

describe("montarPaginas", () => {
  const revista: RevistaLoja = { slug: "vestidos", tipo: "categoria", categoriaId: "c1", titulo: "Vestidos", produtoIds: ["b", "a", "c"], capa: "loja/b/capa.webp" };

  it("dá capa, produtos na ordem da revista e final; a capa tem título, total e a foto da revista", () => {
    expect(montarPaginas(revista)).toEqual([
      { tipo: "capa", titulo: "Vestidos", total: 3, foto: "loja/b/capa.webp" },
      { tipo: "produto", produtoId: "b" },
      { tipo: "produto", produtoId: "a" },
      { tipo: "produto", produtoId: "c" },
      { tipo: "final" },
    ]);
  });

  it("paginaDoProduto dá o índice da página e -1 para produto ausente", () => {
    const paginas = montarPaginas(revista);
    expect(paginaDoProduto(paginas, "a")).toBe(2);
    expect(paginaDoProduto(paginas, "zzz")).toBe(-1);
  });
});

const cat = (id: string, nome: string, ordem: number, capa_foto_id: string | null = null) => ({ id, nome, ordem, capa_foto_id });
const loja = { colecao_titulo: null, capa_destaques_foto_id: null, capa_novidades_foto_id: null };
const comFoto = (id: string, categoria: string, fotoId: string, extra: Partial<ProdutoRevista> = {}) =>
  produto(id, categoria, { cores: [{ id: `cor-${id}`, nome: "Azul", hex: "#000", ordem: 0, fotos: [{ id: fotoId, caminho: `loja/${id}/${fotoId}.webp`, ordem: 0 }], variantes: [] }], ...extra });

describe("slugDeRevista", () => {
  it("normaliza nomes", () => {
    expect(slugDeRevista("Conjuntos de Short")).toBe("conjuntos-de-short");
    expect(slugDeRevista("Calças & Saias")).toBe("calcas-saias");
    expect(slugDeRevista("  Moda--Praia ")).toBe("moda-praia");
    expect(slugDeRevista("✨")).toBe("revista");
  });

  it("corta em 60 caracteres sem hífen no fim", () => {
    const slug = slugDeRevista(`${"a".repeat(59)} b`);
    expect(slug).toBe("a".repeat(59));
    expect(slugDeRevista("a".repeat(80))).toHaveLength(60);
  });
});

describe("montarRevistas", () => {
  it("ordena Destaques, Novidades e categorias; omite revista vazia; produto aparece em todas", () => {
    const revistas = montarRevistas({
      loja: { ...loja, colecao_titulo: "Verão 27" },
      categorias: [cat("c2", "Calças", 1), cat("c1", "Vestidos", 0), cat("c3", "Vazia", 2)],
      produtos: [
        produto("a", "c1", { destaque: true, novidade: true, ordem: 1, publicado_em: "2026-01-01" }),
        produto("b", "c1", { novidade: true, ordem: 0, publicado_em: "2026-02-01" }),
        produto("c", "c2"),
      ],
    });
    expect(revistas.map((r) => [r.slug, r.tipo, r.titulo, r.categoriaId, r.produtoIds])).toEqual([
      ["destaques", "destaques", "Verão 27", null, ["a"]],
      ["novidades", "novidades", "Novidades", null, ["b", "a"]],
      ["vestidos", "categoria", "Vestidos", "c1", ["b", "a"]],
      ["calcas", "categoria", "Calças", "c2", ["c"]],
    ]);
  });

  it("título padrão de Destaques", () => {
    const r = montarRevistas({ loja, categorias: [], produtos: [produto("a", "c1", { destaque: true })] });
    expect(r[0].titulo).toBe("Destaques");
  });

  it("resolve colisões de endereço", () => {
    const slugs = (nomes: string[]) =>
      montarRevistas({
        loja,
        categorias: nomes.map((n, i) => cat(`c${i}`, n, i)),
        produtos: nomes.map((_, i) => produto(`p${i}`, `c${i}`)),
      }).map((r) => r.slug);
    expect(slugs(["Vestidos", "Vestidos", "Novidades"])).toEqual(["vestidos", "vestidos-2", "novidades-2"]);
    expect(slugs(["✨", "Ç!"])).toEqual(["revista", "c"]);
    expect(slugs(["✨", "✨"])).toEqual(["revista", "revista-2"]);
  });

  it("empate de ordem desempata pelo id: endereços e ordem iguais qualquer que seja a ordem de entrada (painel e vitrine)", () => {
    const categorias = [cat("c2", "Vestidos", 0), cat("c1", "Vestidos", 0)];
    const produtos = [
      produto("p4", "c2", { destaque: true, novidade: true, publicado_em: "2026-03-01" }),
      produto("p3", "c2", { destaque: true }),
      produto("p2", "c1", { destaque: true, novidade: true, publicado_em: "2026-03-01" }),
      produto("p1", "c1", { destaque: true }),
    ];
    const resumo = (c: typeof categorias, p: typeof produtos) =>
      montarRevistas({ loja, categorias: c, produtos: p }).map((r) => [r.slug, r.categoriaId, r.produtoIds]);
    const esperado = [
      ["destaques", null, ["p1", "p2", "p3", "p4"]],
      ["novidades", null, ["p2", "p4"]],
      ["vestidos", "c1", ["p1", "p2"]],
      ["vestidos-2", "c2", ["p3", "p4"]],
    ];
    expect(resumo(categorias, produtos)).toEqual(esperado);
    expect(resumo([...categorias].reverse(), [...produtos].reverse())).toEqual(esperado);
  });

  describe("capa", () => {
    const base = (capa: string | null) => ({
      loja,
      categorias: [cat("c1", "Vestidos", 0, capa), cat("c2", "Calças", 1)],
      produtos: [produto("a", "c1", { capa_caminho: "loja/a/capa.webp" }), comFoto("b", "c1", "fb"), comFoto("z", "c2", "fz")],
    });
    const capaDe = (capa: string | null) => montarRevistas(base(capa)).find((r) => r.slug === "vestidos")!.capa;

    it("usa a foto escolhida quando ela é de um produto da revista", () => {
      expect(capaDe("fb")).toBe("loja/b/fb.webp");
    });
    it("foto de produto fora da revista ou inexistente cai no primeiro produto com capa", () => {
      expect(capaDe("fz")).toBe("loja/a/capa.webp");
      expect(capaDe("nao-existe")).toBe("loja/a/capa.webp");
      expect(capaDe(null)).toBe("loja/a/capa.webp");
    });
    it("sem foto nenhuma, capa nula", () => {
      const r = montarRevistas({ loja, categorias: [cat("c1", "Vestidos", 0)], produtos: [produto("a", "c1", { capa_caminho: null })] });
      expect(r[0].capa).toBeNull();
    });
    it("Destaques e Novidades usam as fotos da loja", () => {
      const r = montarRevistas({
        loja: { ...loja, capa_destaques_foto_id: "fb", capa_novidades_foto_id: "fb" },
        categorias: [cat("c1", "Vestidos", 0)],
        produtos: [produto("a", "c1", { destaque: true, novidade: true }), comFoto("b", "c1", "fb", { destaque: true, novidade: true, ordem: 1 })],
      });
      expect(r.map((x) => x.capa)).toEqual(["loja/b/fb.webp", "loja/b/fb.webp", "loja/a/capa.webp"]);
    });
  });
});

describe("navegação entre revistas", () => {
  const r = (slug: string, tipo: RevistaLoja["tipo"], categoriaId: string | null): RevistaLoja =>
    ({ slug, tipo, categoriaId, titulo: slug, produtoIds: [], capa: null });
  const lista = [r("destaques", "destaques", null), r("novidades", "novidades", null), r("vestidos", "categoria", "c1")];

  it("proximaRevista segue a lista, volta ao início e dá null com uma só", () => {
    expect(proximaRevista(lista, "destaques")?.slug).toBe("novidades");
    expect(proximaRevista(lista, "vestidos")?.slug).toBe("destaques");
    expect(proximaRevista([lista[0]], "destaques")).toBeNull();
  });

  it("revistaDaCategoria devolve só a revista de categoria", () => {
    expect(revistaDaCategoria(lista, { categoria_id: "c1" })?.slug).toBe("vestidos");
    expect(revistaDaCategoria(lista, { categoria_id: "outra" })).toBeNull();
  });
});
