import { describe, expect, it } from "vitest";
import { faltaParaPublicar, paraRepor, resumirCor, selosDaCor, type VarianteResumo } from "./estoque-resumo";

const v = (estoque: number, voltaEmBreve = false, tamanho = "M"): VarianteResumo => ({ id: `${tamanho}-${estoque}`, tamanho, estoque, voltaEmBreve });

describe("resumirCor", () => {
  it("conta peças, acabando (1 a 4), esgotados e volta em breve", () => {
    expect(resumirCor([v(3), v(7), v(0, true), v(2), v(0), v(9)])).toEqual({
      pecas: 21, acabando: 2, esgotados: 1, voltaEmBreve: 1, esgotada: false,
    });
  });

  it("cor sem nenhuma peça fica esgotada", () => {
    expect(resumirCor([v(0, true), v(0, true)])).toEqual({ pecas: 0, acabando: 0, esgotados: 0, voltaEmBreve: 2, esgotada: true });
  });

  it("sem variantes não é esgotada", () => {
    expect(resumirCor([])).toEqual({ pecas: 0, acabando: 0, esgotados: 0, voltaEmBreve: 0, esgotada: false });
  });
});

describe("selosDaCor", () => {
  it("mistura de faixas", () => {
    expect(selosDaCor(resumirCor([v(3), v(7), v(0, true), v(2), v(0), v(9)]))).toEqual(["2 acabando", "1 esgotado", "1 volta em breve"]);
  });

  it("cor esgotada com duas voltando", () => {
    expect(selosDaCor(resumirCor([v(0, true), v(0, true)]))).toEqual(["Esgotada", "2 voltam em breve"]);
  });

  it("cor esgotada sem volta e com uma volta", () => {
    expect(selosDaCor(resumirCor([v(0), v(0, true)]))).toEqual(["Esgotada", "1 volta em breve"]);
    expect(selosDaCor(resumirCor([v(0), v(0)]))).toEqual(["Esgotada"]);
  });

  it("sem variantes ou tudo disponível, nenhum selo", () => {
    expect(selosDaCor(resumirCor([]))).toEqual([]);
    expect(selosDaCor(resumirCor([v(5), v(20)]))).toEqual([]);
  });
});

describe("faltaParaPublicar", () => {
  it("sem tamanhos e sem foto", () => {
    expect(faltaParaPublicar({ tamanhos: [], temCorComFoto: false })).toBe("Para publicar, falta escolher os tamanhos e adicionar uma cor com foto.");
  });
  it("só sem tamanhos", () => {
    expect(faltaParaPublicar({ tamanhos: [], temCorComFoto: true })).toBe("Para publicar, falta escolher os tamanhos.");
  });
  it("só sem foto", () => {
    expect(faltaParaPublicar({ tamanhos: ["P"], temCorComFoto: false })).toBe("Para publicar, falta adicionar uma cor com foto.");
  });
  it("completo", () => {
    expect(faltaParaPublicar({ tamanhos: ["P"], temCorComFoto: true })).toBeNull();
  });
});

describe("paraRepor", () => {
  it("fica com 1 a 4 peças e preserva a ordem", () => {
    const linhas = [v(0, false, "P"), v(1, false, "M"), v(4, false, "G"), v(5, false, "GG")];
    expect(paraRepor(linhas).map((l) => l.tamanho)).toEqual(["M", "G"]);
  });
});
