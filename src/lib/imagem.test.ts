import { describe, expect, it } from "vitest";
import { dimensoesAlvo, extensaoDaImagem } from "./imagem";

describe("dimensoesAlvo", () => {
  it("reduz paisagem mantendo proporção", () => {
    expect(dimensoesAlvo(4000, 3000, 1600)).toEqual({ largura: 1600, altura: 1200 });
  });
  it("reduz retrato mantendo proporção", () => {
    expect(dimensoesAlvo(3000, 4000, 1600)).toEqual({ largura: 1200, altura: 1600 });
  });
  it("nunca amplia", () => {
    expect(dimensoesAlvo(800, 600, 1600)).toEqual({ largura: 800, altura: 600 });
  });
  it("nunca fica com lado zero", () => {
    expect(dimensoesAlvo(1601, 1, 1600)).toEqual({ largura: 1600, altura: 1 });
  });
});

describe("extensaoDaImagem", () => {
  it("mapeia os tipos aceitos", () => {
    expect(extensaoDaImagem("image/webp")).toBe("webp");
    expect(extensaoDaImagem("image/jpeg")).toBe("jpg");
  });
  it("recusa outros tipos", () => {
    expect(extensaoDaImagem("image/png")).toBeNull();
    expect(extensaoDaImagem("")).toBeNull();
  });
});
