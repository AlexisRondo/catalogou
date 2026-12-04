import { describe, expect, it } from "vitest";
import { ehQuatroPorCinco, encaixeInteira, molduraInicial, moverMoldura } from "./ajuste-foto";

describe("molduraInicial", () => {
  it("quadrada: maior 4:5 que cabe, centrada na horizontal", () => {
    expect(molduraInicial(1000, 1000)).toEqual({ x: 100, y: 0, largura: 800, altura: 1000 });
  });
  it("mais estreita que 4:5: usa a largura toda, centrada na vertical", () => {
    expect(molduraInicial(900, 1200)).toEqual({ x: 0, y: 37.5, largura: 900, altura: 1125 });
  });
  it("paisagem: usa a altura toda", () => {
    expect(molduraInicial(1600, 900)).toEqual({ x: 440, y: 0, largura: 720, altura: 900 });
  });
  it("a altura nunca passa da foto (arredondamento: 3 × 0,8 / 0,8 dá 3,0000000000000004)", () => {
    expect(molduraInicial(6, 3)).toMatchObject({ y: 0, altura: 3 });
  });
});

describe("moverMoldura", () => {
  const m = molduraInicial(1000, 1000);
  it("move dentro da foto", () => {
    expect(moverMoldura(m, 50, 0, 1000, 1000)).toEqual({ ...m, x: 150 });
  });
  it("não sai pela esquerda nem pela direita", () => {
    expect(moverMoldura(m, -500, 0, 1000, 1000).x).toBe(0);
    expect(moverMoldura(m, 500, 0, 1000, 1000).x).toBe(200);
  });
  it("não sai por cima nem por baixo", () => {
    const alta = molduraInicial(900, 1200);
    expect(moverMoldura(alta, 0, -500, 900, 1200).y).toBe(0);
    expect(moverMoldura(alta, 0, 500, 900, 1200).y).toBe(75);
  });
});

describe("encaixeInteira", () => {
  it("quadrada: tela mais alta, foto centrada na vertical", () => {
    expect(encaixeInteira(1000, 1000)).toEqual({
      tela: { largura: 1000, altura: 1250 },
      foto: { x: 0, y: 125, largura: 1000, altura: 1000 },
    });
  });
  it("estreita: tela mais larga, foto centrada na horizontal", () => {
    expect(encaixeInteira(600, 1200)).toEqual({
      tela: { largura: 960, altura: 1200 },
      foto: { x: 180, y: 0, largura: 600, altura: 1200 },
    });
  });
});

describe("ehQuatroPorCinco", () => {
  it("aceita 4:5 e quase 4:5 (±0,01 absoluto na proporção 0,8)", () => {
    expect(ehQuatroPorCinco(800, 1000)).toBe(true);
    expect(ehQuatroPorCinco(800, 1012)).toBe(true);
  });
  it("recusa o que está longe", () => {
    expect(ehQuatroPorCinco(800, 1100)).toBe(false);
  });
  it("limite: 800×1013 (0,7897) já passa de 0,01 e recusa", () => {
    expect(ehQuatroPorCinco(800, 1013)).toBe(false);
  });
});
