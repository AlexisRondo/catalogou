import { describe, expect, it } from "vitest";
import { cartaoDentroDaFinal, decidirDeslize, decidirInicioDoToque, indicePorParam, montarSpreads, paramPorIndice } from "./navegacao";

describe("indicePorParam / paramPorIndice", () => {
  it("vazio, nulo e lixo vão para a capa", () => {
    expect(indicePorParam(null, 10)).toBe(0);
    expect(indicePorParam("", 10)).toBe(0);
    expect(indicePorParam("abc", 10)).toBe(0);
    expect(indicePorParam("3x", 10)).toBe(0);
    expect(indicePorParam("1.5", 10)).toBe(0);
    expect(indicePorParam("-4", 10)).toBe(0);
  });
  it("converte a página (1 a N) em índice e limita ao intervalo", () => {
    expect(indicePorParam("1", 10)).toBe(0);
    expect(indicePorParam("5", 10)).toBe(4);
    expect(indicePorParam("10", 10)).toBe(9);
    expect(indicePorParam("99", 10)).toBe(9);
    expect(indicePorParam("0", 10)).toBe(0);
    expect(indicePorParam("5", 0)).toBe(0);
  });
  it("paramPorIndice é o inverso", () => {
    expect(paramPorIndice(0)).toBe("1");
    expect(paramPorIndice(4)).toBe("5");
  });
});

describe("decidirDeslize", () => {
  it("mais de 40px na horizontal vira: para a esquerda avança, para a direita volta", () => {
    expect(decidirDeslize(-41, 0)).toBe(1);
    expect(decidirDeslize(41, 0)).toBe(-1);
    expect(decidirDeslize(-40, 0)).toBe(0);
  });
  it("exige mais deslocamento para o lado que para cima ou para baixo (|dx| > |dy|)", () => {
    expect(decidirDeslize(-150, -100)).toBe(1); // polegar em arco
    expect(decidirDeslize(-60, 59)).toBe(1);
    expect(decidirDeslize(-60, 60)).toBe(0);
    expect(decidirDeslize(0, -200)).toBe(0);
  });
});

describe("montarSpreads (desktop)", () => {
  it("capa sozinha à direita; final à esquerda ganha o cartão da próxima revista como página direita", () => {
    // capa, produto, produto, final
    expect(montarSpreads(4, true)).toEqual([
      { esq: null, dir: 0, cartaoProxima: false },
      { esq: 1, dir: 2, cartaoProxima: false },
      { esq: 3, dir: null, cartaoProxima: true },
    ]);
  });
  it("final à direita fecha o par, sem página do cartão", () => {
    expect(montarSpreads(5, true).at(-1)).toEqual({ esq: 3, dir: 4, cartaoProxima: false });
  });
  it("sem próxima revista, a direita da final fica vazia", () => {
    expect(montarSpreads(4, false).at(-1)).toEqual({ esq: 3, dir: null, cartaoProxima: false });
  });
});

describe("cartaoDentroDaFinal", () => {
  it("no celular, sempre que há próxima revista", () => {
    expect(cartaoDentroDaFinal(4, false, true)).toBe(true);
    expect(cartaoDentroDaFinal(5, false, true)).toBe(true);
    expect(cartaoDentroDaFinal(4, false, false)).toBe(false);
  });
  it("no PC, só quando a final cai à direita (índice par)", () => {
    expect(cartaoDentroDaFinal(5, true, true)).toBe(true);
    expect(cartaoDentroDaFinal(4, true, true)).toBe(false);
    expect(cartaoDentroDaFinal(5, true, false)).toBe(false);
  });
});

describe("decidirInicioDoToque", () => {
  it("espera o dedo andar 6px antes de decidir", () => {
    expect(decidirInicioDoToque(-3, -4)).toBe(null);
    expect(decidirInicioDoToque(0, 0)).toBe(null);
  });
  it("até 60° de inclinação é virar; mais em pé que isso é rolar", () => {
    expect(decidirInicioDoToque(-6, 0)).toBe("virar");
    expect(decidirInicioDoToque(-4, -6.8)).toBe("virar"); // começo do polegar em arco
    expect(decidirInicioDoToque(5, 8)).toBe("virar");
    expect(decidirInicioDoToque(-2, -8)).toBe("rolar");
    expect(decidirInicioDoToque(0, 6)).toBe("rolar");
  });
});
