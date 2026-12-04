import { describe, expect, it } from "vitest";
import { GRADES, juntarTamanhos, lerGradeLivre } from "./grade";

describe("lerGradeLivre", () => {
  it("separa por vírgula ou espaço, normaliza e remove duplicados", () => {
    expect(lerGradeLivre("p, m  G,g")).toEqual(["P", "M", "G"]);
  });
  it("limita a 15 tamanhos", () => {
    const texto = Array.from({ length: 16 }, (_, i) => `T${i}`).join(",");
    expect(lerGradeLivre(texto)).toHaveLength(15);
  });
  it("texto vazio dá lista vazia", () => {
    expect(lerGradeLivre("")).toEqual([]);
    expect(lerGradeLivre(" , ")).toEqual([]);
  });
});

describe("GRADES", () => {
  it("tem as três grades prontas", () => {
    expect(GRADES.letras).toEqual(["P", "M", "G", "GG"]);
    expect(GRADES.numeros).toEqual(["36", "38", "40", "42", "44", "46"]);
    expect(GRADES.unico).toEqual(["U"]);
  });
});

describe("juntarTamanhos", () => {
  it("põe o tamanho novo no lugar certo da ordem", () => {
    expect(juntarTamanhos(["P", "M", "G", "GG"], ["PP"])).toEqual(["PP", "P", "M", "G", "GG"]);
    expect(juntarTamanhos(["36", "40"], ["38", "34"])).toEqual(["34", "36", "38", "40"]);
  });
  it("tamanho desconhecido vai para o fim, e repetido não entra de novo", () => {
    expect(juntarTamanhos(["P", "M"], ["XPTO", "M"])).toEqual(["P", "M", "XPTO"]);
  });
  it("não mexe na ordem dos que já estavam", () => {
    expect(juntarTamanhos(["G", "P"], ["XPTO"])).toEqual(["G", "P", "XPTO"]);
  });
});
