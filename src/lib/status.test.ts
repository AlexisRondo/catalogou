import { describe, expect, it } from "vitest";
import { maxNoCarrinho, semEstoque, statusDoProdutoSemEstoque, statusPorEstoque, textoStatus } from "./status";

describe("textoStatus", () => {
  it("escreve os 5 textos do MASTER 5.1", () => {
    expect(textoStatus("disponivel", null)).toBe("Disponível");
    expect(textoStatus("ultimas", 3)).toBe("Últimas 3 unidades");
    expect(textoStatus("ultimas", 1)).toBe("Última unidade");
    expect(textoStatus("ultimas", null)).toBe("Últimas unidades");
    expect(textoStatus("esgotado", null)).toBe("Esgotado");
    expect(textoStatus("volta_em_breve", null)).toBe("Volta em breve");
  });
});

describe("statusPorEstoque", () => {
  it("segue as faixas do CLAUDE.md, como a view pública", () => {
    expect(statusPorEstoque(5, false)).toEqual({ status: "disponivel", quantidade: null });
    expect(statusPorEstoque(4, true)).toEqual({ status: "ultimas", quantidade: 4 });
    expect(statusPorEstoque(0, true)).toEqual({ status: "volta_em_breve", quantidade: null });
    expect(statusPorEstoque(0, false)).toEqual({ status: "esgotado", quantidade: null });
  });
});

describe("semEstoque", () => {
  it("vale para esgotado e volta em breve", () => {
    expect(semEstoque("esgotado")).toBe(true);
    expect(semEstoque("volta_em_breve")).toBe(true);
    expect(semEstoque("ultimas")).toBe(false);
    expect(semEstoque("disponivel")).toBe(false);
  });
});

describe("maxNoCarrinho", () => {
  it("limita por status", () => {
    expect(maxNoCarrinho("ultimas", 4)).toBe(4);
    expect(maxNoCarrinho("ultimas", 1)).toBe(1);
    expect(maxNoCarrinho("disponivel", null)).toBe(20);
    expect(maxNoCarrinho("esgotado", null)).toBe(0);
    expect(maxNoCarrinho("volta_em_breve", null)).toBe(0);
  });
});

describe("statusDoProdutoSemEstoque", () => {
  it("só vale quando nenhuma variante tem estoque", () => {
    expect(statusDoProdutoSemEstoque([{ status: "esgotado" }, { status: "esgotado" }])).toBe("esgotado");
    expect(statusDoProdutoSemEstoque([{ status: "esgotado" }, { status: "volta_em_breve" }])).toBe("volta_em_breve");
    expect(statusDoProdutoSemEstoque([{ status: "esgotado" }, { status: "ultimas" }])).toBeNull();
    expect(statusDoProdutoSemEstoque([{ status: "disponivel" }])).toBeNull();
  });
});
