import { describe, expect, it } from "vitest";
import { custoEstimadoUs } from "./custo";

describe("custoEstimadoUs", () => {
  it("soma cada contador pelo preço de lista", () => {
    expect(custoEstimadoUs({ entrada: 1_000_000, cacheEscrita: 0, cacheLeitura: 0, saida: 1_000_000 })).toBeCloseTo(0.6, 10);
  });

  it("inclui cache de escrita e leitura", () => {
    expect(custoEstimadoUs({ entrada: 0, cacheEscrita: 1_000_000, cacheLeitura: 1_000_000, saida: 0 })).toBeCloseTo(0.135, 10);
  });
});
