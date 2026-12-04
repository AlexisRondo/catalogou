import { describe, expect, it } from "vitest";
import { formatarWhatsapp, normalizarWhatsapp, sugerirSlug } from "./loja";

describe("normalizarWhatsapp", () => {
  it("normaliza celular com DDD", () => {
    expect(normalizarWhatsapp("(11) 98888-7777")).toBe("5511988887777");
    expect(normalizarWhatsapp("+55 11 98888-7777")).toBe("5511988887777");
  });
  it("normaliza fixo com DDD", () => {
    expect(normalizarWhatsapp("11 3333-4444")).toBe("551133334444");
  });
  it("recusa número estrangeiro com +", () => {
    expect(normalizarWhatsapp("+1 555 123 4567")).toBeNull();
    expect(normalizarWhatsapp("+44 20 7946 0958")).toBeNull();
  });
  it("rejeita sem DDD ou sem número", () => {
    expect(normalizarWhatsapp("98888-7777")).toBeNull();
    expect(normalizarWhatsapp("abc")).toBeNull();
  });
});

describe("sugerirSlug", () => {
  it("remove acento e pontuação", () => {
    expect(sugerirSlug("Loja da Maria Ção!")).toBe("loja-da-maria-cao");
  });
  it("remove hífens repetidos e das pontas", () => {
    expect(sugerirSlug("  --Moda  Fit--  ")).toBe("moda-fit");
  });
  it("limita a 40 caracteres sem hífen na ponta", () => {
    const s = sugerirSlug("a".repeat(39) + " bbb");
    expect(s.length).toBeLessThanOrEqual(40);
    expect(s.endsWith("-")).toBe(false);
  });
});

describe("formatarWhatsapp", () => {
  it("formata celular e fixo", () => {
    expect(formatarWhatsapp("5511988887777")).toBe("(11) 98888-7777");
    expect(formatarWhatsapp("551133334444")).toBe("(11) 3333-4444");
  });
});
