import { describe, expect, it } from "vitest";
import { caminhoInternoSeguro, validarSenha } from "./validacao";

describe("validarSenha", () => {
  it("rejeita senha curta", () => {
    expect(validarSenha("abc12")).toBe("A senha precisa ter pelo menos 8 caracteres.");
  });
  it("exige letras e números", () => {
    expect(validarSenha("abcdefgh")).toBe("A senha precisa ter letras e números.");
    expect(validarSenha("12345678")).toBe("A senha precisa ter letras e números.");
  });
  it("aceita senha válida", () => {
    expect(validarSenha("abcd1234")).toBeNull();
  });
});

describe("caminhoInternoSeguro", () => {
  it("aceita caminho interno", () => {
    expect(caminhoInternoSeguro("/painel", "/x")).toBe("/painel");
    expect(caminhoInternoSeguro("/admin/lojas?a=1", "/x")).toBe("/admin/lojas?a=1");
    expect(caminhoInternoSeguro("/painel?aba=1#x", "/x")).toBe("/painel?aba=1#x");
  });
  it("rejeita o que não é caminho interno", () => {
    expect(caminhoInternoSeguro("//evil.com", "/x")).toBe("/x");
    expect(caminhoInternoSeguro("/\\evil.com", "/x")).toBe("/x");
    expect(caminhoInternoSeguro("https://evil.com", "/x")).toBe("/x");
    expect(caminhoInternoSeguro("/\t/evil.com", "/x")).toBe("/x");
    expect(caminhoInternoSeguro("/\n/evil.com", "/x")).toBe("/x");
    expect(caminhoInternoSeguro("/\r/evil.com", "/x")).toBe("/x");
    expect(caminhoInternoSeguro("/.//evil.com", "/x")).toBe("/x");
    expect(caminhoInternoSeguro("/..//evil.com", "/x")).toBe("/x");
    expect(caminhoInternoSeguro("/a/../..//evil.com", "/x")).toBe("/x");
    expect(caminhoInternoSeguro("painel", "/x")).toBe("/x");
    expect(caminhoInternoSeguro(null, "/x")).toBe("/x");
    expect(caminhoInternoSeguro(undefined, "/x")).toBe("/x");
    expect(caminhoInternoSeguro("", "/x")).toBe("/x");
  });
});
