import { describe, expect, it } from "vitest";
import { chaveTranscricao, lerTranscricao, novoUuid, type Transcricao } from "./transcricao";

const novoId = () => "novo";
const NOVA = { conversaId: "novo", falas: [] };

describe("lerTranscricao", () => {
  it("null vira conversa nova", () => {
    expect(lerTranscricao(null, novoId)).toEqual(NOVA);
  });

  it("aceita JSON válido com 2 falas", () => {
    const t: Transcricao = {
      conversaId: "c0a8e1f2-0000-4000-8000-000000000001",
      falas: [
        { autor: "cliente", texto: "vestido" },
        { autor: "assistente", texto: "Separei estas opções para você.", cartoes: [{ produtoId: "p1", corId: null, tamanho: null }] },
      ],
    };
    expect(lerTranscricao(JSON.stringify(t), novoId)).toEqual(t);
  });

  it("JSON quebrado vira conversa nova", () => {
    expect(lerTranscricao("{", novoId)).toEqual(NOVA);
  });

  it("81 falas viram conversa nova", () => {
    const falas = Array.from({ length: 81 }, () => ({ autor: "cliente", texto: "oi" }));
    expect(lerTranscricao(JSON.stringify({ conversaId: "abc", falas }), novoId)).toEqual(NOVA);
  });

  it("autor desconhecido vira conversa nova", () => {
    expect(lerTranscricao(JSON.stringify({ conversaId: "abc", falas: [{ autor: "admin", texto: "oi" }] }), novoId)).toEqual(NOVA);
  });

  it("conversaId com 65 caracteres vira conversa nova", () => {
    expect(lerTranscricao(JSON.stringify({ conversaId: "a".repeat(65), falas: [] }), novoId)).toEqual(NOVA);
  });

  it("aviso fora de MotivoAviso vira conversa nova", () => {
    expect(lerTranscricao(JSON.stringify({ conversaId: "abc", falas: [{ autor: "assistente", texto: "x", aviso: "zzz" }] }), novoId)).toEqual(NOVA);
  });

  it("conversa encerrada por limite ou indisponível recomeça: o bloqueio pode já ter passado", () => {
    for (const aviso of ["limite", "indisponivel"])
      expect(lerTranscricao(JSON.stringify({ conversaId: "abc", falas: [{ autor: "assistente", texto: "x", aviso }] }), novoId)).toEqual(NOVA);
    const comErro = { conversaId: "abc", falas: [{ autor: "assistente", texto: "x", aviso: "erro" }] };
    expect(lerTranscricao(JSON.stringify(comErro), novoId)).toEqual(comErro);
  });

  it("chave por loja", () => {
    expect(chaveTranscricao("l1")).toBe("assistente:l1");
  });
});

describe("novoUuid", () => {
  it("sem crypto.randomUUID (contexto inseguro) gera UUID v4 válido", () => {
    const original = crypto.randomUUID;
    Object.defineProperty(crypto, "randomUUID", { value: undefined, configurable: true });
    try {
      for (let i = 0; i < 50; i++) expect(novoUuid()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
      expect(novoUuid()).not.toBe(novoUuid());
    } finally {
      Object.defineProperty(crypto, "randomUUID", { value: original, configurable: true });
    }
  });
});
