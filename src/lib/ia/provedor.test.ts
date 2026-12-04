import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { conteudoParaHistorico, lerUso, mapearParada, obterProvedor } from "./provedor";
import { provedorSimulado } from "./simulado";

afterEach(() => vi.unstubAllEnvs());

describe("lerUso", () => {
  it("nulos e ausentes viram 0", () => {
    expect(lerUso({ input_tokens: 10, cache_creation_input_tokens: null, cache_read_input_tokens: 7, output_tokens: 3 })).toEqual({
      entrada: 10,
      cacheEscrita: 0,
      cacheLeitura: 7,
      saida: 3,
    });
    expect(lerUso({})).toEqual({ entrada: 0, cacheEscrita: 0, cacheLeitura: 0, saida: 0 });
  });
});

describe("mapearParada", () => {
  it("traduz os motivos de parada", () => {
    expect(mapearParada("end_turn")).toBe("fim");
    expect(mapearParada("tool_use")).toBe("ferramenta");
    expect(mapearParada("refusal")).toBe("recusa");
    expect(mapearParada("max_tokens")).toBe("limite");
    expect(mapearParada("pause_turn")).toBe("fim");
    expect(mapearParada(null)).toBe("fim");
  });
});

describe("conteudoParaHistorico", () => {
  const texto = { type: "text", text: "Vou buscar" };
  const raciocinio = { type: "thinking", thinking: "...", signature: "s" };
  const uso = { type: "tool_use", id: "t1", name: "buscar_produtos", input: { texto: "ca" } };

  it("com limite remove os blocos tool_use e mantém o resto", () => {
    expect(conteudoParaHistorico([raciocinio, texto, uso], "limite")).toEqual([raciocinio, texto]);
  });

  it("com recusa também remove os blocos tool_use", () => {
    expect(conteudoParaHistorico([texto, uso], "recusa")).toEqual([texto]);
  });

  it("nas outras paradas devolve o conteúdo como veio", () => {
    expect(conteudoParaHistorico([texto, uso], "ferramenta")).toEqual([texto, uso]);
    expect(conteudoParaHistorico([texto], "fim")).toEqual([texto]);
  });
});

describe("obterProvedor", () => {
  it("IA_PROVEDOR=simulado devolve a simulada", () => {
    vi.stubEnv("IA_PROVEDOR", "simulado");
    vi.stubEnv("VERCEL_ENV", "development");
    expect(obterProvedor()).toBe(provedorSimulado);
  });

  it("simulada em produção lança", () => {
    vi.stubEnv("IA_PROVEDOR", "simulado");
    vi.stubEnv("VERCEL_ENV", "production");
    expect(() => obterProvedor()).toThrow();
  });

  it("sem IA_PROVEDOR e sem chave lança", () => {
    vi.stubEnv("IA_PROVEDOR", "");
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    expect(() => obterProvedor()).toThrow();
  });
});
