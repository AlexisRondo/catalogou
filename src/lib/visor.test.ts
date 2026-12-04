import { describe, expect, it } from "vitest";
import { ZOOM_MAX, fechaAoSoltar, limitarZoom, zoomEm } from "./visor";

describe("zoomEm", () => {
  it("mantém o ponto tocado parado na tela", () => {
    expect(zoomEm({ s: 1, x: 0, y: 0 }, 100, 200, 2)).toEqual({ s: 2, x: -100, y: -200 });
  });
});

describe("limitarZoom", () => {
  it("não passa de 4×", () => {
    expect(ZOOM_MAX).toBe(4);
    expect(limitarZoom({ s: 5, x: 0, y: 0 }, 400, 800).s).toBe(4);
  });
  it("abaixo de 1× volta à foto inteira, centrada", () => {
    expect(limitarZoom({ s: 0.5, x: 30, y: 30 }, 400, 800)).toEqual({ s: 1, x: 0, y: 0 });
  });
  it("com zoom, nunca deixa borda vazia", () => {
    expect(limitarZoom({ s: 2, x: 50, y: -2000 }, 400, 800)).toEqual({ s: 2, x: 0, y: -800 });
  });
});

describe("fechaAoSoltar", () => {
  it("fecha só depois de 90px para baixo", () => {
    expect(fechaAoSoltar(91)).toBe(true);
    expect(fechaAoSoltar(90)).toBe(false);
  });
});
