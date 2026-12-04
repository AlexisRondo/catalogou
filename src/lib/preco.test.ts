import { describe, expect, it } from "vitest";
import { formatarPreco, paraCentavos } from "./preco";

describe("paraCentavos", () => {
  it.each([
    ["12", 1200],
    ["12,5", 1250],
    ["12,50", 1250],
    ["1.234,56", 123456],
    ["R$ 9,90", 990],
    ["  7 ", 700],
  ])("aceita %s", (entrada, esperado) => {
    expect(paraCentavos(entrada)).toBe(esperado);
  });

  it.each(["", "   ", "-5", "abc", "12,345", "R$", "1,2,3", "12a", "0", "0,00"])("rejeita %j", (entrada) => {
    expect(paraCentavos(entrada)).toBeNull();
  });
});

describe("formatarPreco", () => {
  it("formata centavos em reais", () => {
    expect(formatarPreco(1234).replace(/\s/g, " ")).toBe("R$ 12,34");
    expect(formatarPreco(123456).replace(/\s/g, " ")).toBe("R$ 1.234,56");
  });
});
