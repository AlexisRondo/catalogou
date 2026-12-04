import { describe, expect, it } from "vitest";
import { completaAoSoltar, deveCompletar, progressoArraste } from "./movimento";

describe("progressoArraste", () => {
  it("é proporcional à largura e sempre positivo", () => {
    expect(progressoArraste(-100, 400)).toBe(0.25);
    expect(progressoArraste(100, 400)).toBe(0.25);
  });
  it("limita em 1 e protege largura zero", () => {
    expect(progressoArraste(-900, 400)).toBe(1);
    expect(progressoArraste(10, 0)).toBe(0);
  });
});

describe("deveCompletar", () => {
  it("passa de 35% completa; 35% exato não", () => {
    expect(deveCompletar(0.36, 0)).toBe(true);
    expect(deveCompletar(0.35, 0)).toBe(false);
  });
  it("velocidade acima de 0,5 px/ms completa; 0,5 exato não", () => {
    expect(deveCompletar(0.05, 0.51)).toBe(true);
    expect(deveCompletar(0.05, 0.5)).toBe(false);
  });
});

describe("completaAoSoltar (dx do arraste, largura da página, velocidade assinada)", () => {
  it("arrasta para a esquerda e solta rápido para a esquerda: vira", () => {
    expect(completaAoSoltar(-80, 336, -0.8)).toBe(true);
  });
  it("arrasta para a esquerda e dá flick para a direita: cancela (não vira)", () => {
    expect(completaAoSoltar(-80, 336, 0.8)).toBe(false);
  });
  it("passou de 35% completa pela distância, com o dedo parado ou não", () => {
    expect(completaAoSoltar(-200, 336, 0)).toBe(true);
    expect(completaAoSoltar(-200, 336, 0.8)).toBe(true);
  });
  it("curto e lento não vira", () => {
    expect(completaAoSoltar(-50, 336, -0.1)).toBe(false);
  });
});
