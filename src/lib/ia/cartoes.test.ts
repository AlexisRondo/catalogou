import { describe, expect, it } from "vitest";
import { montarCartao } from "./cartoes";
import { cor, fixture, prod, v } from "./fixture.test-apoio";

const comFotos = prod("p9", "Saia Fotos", [
  { ...cor("c9", "Verde", [v("v9", "P", "disponivel")]), fotos: [{ id: "f1", caminho: "l1/p9/c9/a.webp", ordem: 0 }, { id: "f2", caminho: "l1/p9/c9/b.webp", ordem: 1 }] },
]);
const { produtos } = fixture([comFotos]);

describe("montarCartao", () => {
  it("produto inexistente → null", () => {
    expect(montarCartao(produtos, { produtoId: "zz", corId: null, tamanho: null })).toBeNull();
  });

  it("corId desconhecido → primeira cor", () => {
    expect(montarCartao(produtos, { produtoId: "p1", corId: "zz", tamanho: null })?.cor.id).toBe("c1");
  });

  it("tamanho existente na cor → a variante", () => {
    const c = montarCartao(produtos, { produtoId: "p1", corId: "c1", tamanho: "40" });
    expect(c?.variante?.tamanho).toBe("40");
    expect(c?.variante?.id).toBe("v2");
  });

  it("tamanho inexistente → variante null", () => {
    expect(montarCartao(produtos, { produtoId: "p1", corId: "c1", tamanho: "99" })?.variante).toBeNull();
  });

  it("foto é a primeira da cor, ou null", () => {
    expect(montarCartao(produtos, { produtoId: "p9", corId: "c9", tamanho: null })?.foto).toBe("l1/p9/c9/a.webp");
    expect(montarCartao(produtos, { produtoId: "p1", corId: "c1", tamanho: null })?.foto).toBeNull();
  });
});
