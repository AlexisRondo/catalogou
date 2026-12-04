import { describe, expect, it } from "vitest";
import { validarEntrada } from "./entrada";

const ID = "a0000000-0000-4000-8000-000000000001";
const V1 = "50000000-0000-4000-8000-000000000001";
const base = { slug: "loja-teste", conversaId: ID, mensagem: "  vestido  ", carrinho: [] as unknown[] };

describe("validarEntrada", () => {
  it("aceita entrada válida e tira os espaços das pontas", () => {
    const e = validarEntrada(base);
    expect(e).toMatchObject({ slug: "loja-teste", conversaId: ID, mensagem: "vestido" });
    expect(e?.carrinho.size).toBe(0);
  });
  it("aceita 500 caracteres, recusa 501 e vazio", () => {
    expect(validarEntrada({ ...base, mensagem: "a".repeat(500) })).not.toBeNull();
    expect(validarEntrada({ ...base, mensagem: "a".repeat(501) })).toBeNull();
    expect(validarEntrada({ ...base, mensagem: "   " })).toBeNull();
  });
  it("recusa tipos errados", () => {
    expect(validarEntrada(null)).toBeNull();
    expect(validarEntrada({ ...base, mensagem: 1 })).toBeNull();
    expect(validarEntrada({ ...base, carrinho: "x" })).toBeNull();
  });
  it("recusa slug e conversaId inválidos", () => {
    expect(validarEntrada({ ...base, slug: "AB" })).toBeNull();
    expect(validarEntrada({ ...base, conversaId: "abc" })).toBeNull();
  });
  it("recusa carrinho com 61 itens", () => {
    const itens = Array.from({ length: 61 }, () => ({ varianteId: V1, quantidade: 1 }));
    expect(validarEntrada({ ...base, carrinho: itens })).toBeNull();
    expect(validarEntrada({ ...base, carrinho: itens.slice(0, 60) })).not.toBeNull();
  });
  it("recusa quantidade 0, 1.5, 21 e variante inválida", () => {
    expect(validarEntrada({ ...base, carrinho: [{ varianteId: V1, quantidade: 0 }] })).toBeNull();
    expect(validarEntrada({ ...base, carrinho: [{ varianteId: V1, quantidade: 1.5 }] })).toBeNull();
    expect(validarEntrada({ ...base, carrinho: [{ varianteId: V1, quantidade: 21 }] })).toBeNull();
    expect(validarEntrada({ ...base, carrinho: [{ varianteId: "x", quantidade: 1 }] })).toBeNull();
    expect(validarEntrada({ ...base, carrinho: [null] })).toBeNull();
  });
  it("soma linhas repetidas com teto 20", () => {
    const e = validarEntrada({ ...base, carrinho: [{ varianteId: V1, quantidade: 15 }, { varianteId: V1, quantidade: 10 }] });
    expect(e?.carrinho.get(V1)).toBe(20);
  });
  it("ignora campo a mais", () => {
    expect(validarEntrada({ ...base, extra: 1 })).not.toBeNull();
  });
});
