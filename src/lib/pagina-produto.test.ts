import { describe, expect, it } from "vitest";
import { ESPIAR_PX, alturaFoto } from "./pagina-produto";

describe("alturaFoto", () => {
  it("guarda 166px para a linha do Adicionar, a alça, o nome e o começo da descrição", () => {
    expect(ESPIAR_PX).toBe(166);
  });
  it("é a foto inteira (4:5) quando cabe", () => {
    expect(alturaFoto(366, 700)).toBe(458);
  });
  it("encurta para deixar 166px à vista quando a página é baixa", () => {
    expect(alturaFoto(366, 560)).toBe(394);
    expect(alturaFoto(336, 470)).toBe(304);
  });
  it("nunca fica negativa", () => {
    expect(alturaFoto(300, 100)).toBe(0);
  });
});
