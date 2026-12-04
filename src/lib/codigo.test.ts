import { describe, expect, it } from "vitest";
import { lerCodigo } from "./codigo";

describe("lerCodigo", () => {
  it("apara e põe em maiúsculas", () => {
    expect(lerCodigo("  conj163 ")).toEqual({ ok: true, codigo: "CONJ163" });
  });
  it("vazio vira null", () => {
    expect(lerCodigo("")).toEqual({ ok: true, codigo: null });
    expect(lerCodigo("   ")).toEqual({ ok: true, codigo: null });
  });
  it("recusa formato inválido", () => {
    for (const ruim of ["CONJ 163", "ÇA1", "A-1", "A".repeat(21)])
      expect(lerCodigo(ruim)).toEqual({ ok: false, erro: "O código pode ter até 20 letras e números, sem espaços." });
  });
});
