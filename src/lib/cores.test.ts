import { describe, expect, it } from "vitest";
import { CORES_DESTAQUE, CORES_MENU } from "./cores";

describe("CORES_DESTAQUE", () => {
  it("tem as 8 cores do MASTER 2.3", () => {
    expect(Object.keys(CORES_DESTAQUE)).toEqual(["caramelo", "terracota", "rosa-queimado", "vinho", "oliva", "esmeralda", "marinho", "preto"]);
  });
  it("usa os pares de hex e rótulos do MASTER", () => {
    expect(CORES_DESTAQUE.caramelo).toEqual({ destaque: "#C29A6B", sobreDestaque: "#1C1A17", rotulo: "Caramelo" });
    expect(CORES_DESTAQUE["rosa-queimado"]).toEqual({ destaque: "#A3536D", sobreDestaque: "#FFFFFF", rotulo: "Rosa queimado" });
    expect(CORES_DESTAQUE.vinho.destaque).toBe("#6D1F35");
    expect(CORES_DESTAQUE.oliva.destaque).toBe("#646B2C");
    expect(CORES_DESTAQUE.esmeralda.destaque).toBe("#1D6A50");
    expect(CORES_DESTAQUE.marinho.destaque).toBe("#1F2E57");
    expect(CORES_DESTAQUE.terracota.destaque).toBe("#A64B2A");
    expect(CORES_DESTAQUE.preto).toEqual({ destaque: "#1C1A17", sobreDestaque: "#FFFFFF", rotulo: "Preto" });
  });
});

describe("CORES_MENU", () => {
  const luz = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  for (const [nome, cor] of Object.entries(CORES_MENU)) {
    it(`branco sobre ${nome} tem contraste de 7:1 ou mais`, () => expect(1.05 / (luz(cor) + 0.05)).toBeGreaterThanOrEqual(7));
  }
});
