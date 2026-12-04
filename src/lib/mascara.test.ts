import { describe, expect, it } from "vitest";
import { mascararWhatsapp } from "./mascara";

describe("mascararWhatsapp", () => {
  it("formata celular de 11 dígitos", () => {
    expect(mascararWhatsapp("11988887777")).toBe("(11) 98888-7777");
  });
  it("formata fixo de 10 dígitos", () => {
    expect(mascararWhatsapp("1133334444")).toBe("(11) 3333-4444");
  });
  it("formata parcial", () => {
    expect(mascararWhatsapp("119888")).toBe("(11) 9888");
    expect(mascararWhatsapp("11")).toBe("11");
    expect(mascararWhatsapp("")).toBe("");
  });
  it("apagar um dígito do celular mantém o formato de celular", () => {
    expect(mascararWhatsapp("(11) 98888-777")).toBe("(11) 98888-777");
  });
  it("remove o +55 colado, com espaços, traços e parênteses", () => {
    expect(mascararWhatsapp("+55 11 98888-7777")).toBe("(11) 98888-7777");
    expect(mascararWhatsapp("+55 (11) 98888-7777")).toBe("(11) 98888-7777");
    expect(mascararWhatsapp("5511988887777")).toBe("(11) 98888-7777");
  });
  it("não confunde DDD 55 digitado com prefixo", () => {
    expect(mascararWhatsapp("55999887766")).toBe("(55) 99988-7766");
  });
  it("dígito a mais num número 55 completo não troca o número", () => {
    expect(mascararWhatsapp("(55) 99988-77661", "(55) 99988-7766")).toBe("(55) 99988-7766");
  });
  it("devolve sem formatar quando o + é estrangeiro", () => {
    expect(mascararWhatsapp("+1 555 123 4567")).toBe("+1 555 123 4567");
  });
});
