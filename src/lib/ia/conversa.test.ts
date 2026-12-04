import { describe, expect, it, vi } from "vitest";
import type { ChamadaFerramenta, MensagemModelo, Provedor, RespostaModelo, UsoTokens } from "./modelo";
import type { EventoAssistente } from "./eventos";
import { JANELA_TURNOS, MAX_BYTES_HISTORICO, MAX_VOLTAS, TEXTO_NO_CARRINHO, TEXTO_TETO, recortarHistorico, responder } from "./conversa";
import { mensagemResultados } from "./modelo";
import { fixture } from "./fixture.test-apoio";

const uso0: UsoTokens = { entrada: 0, cacheEscrita: 0, cacheLeitura: 0, saida: 0 };
const fim = (texto: string, uso = uso0): RespostaModelo => ({ conteudo: [{ type: "text", text: texto }], chamadas: [], parada: "fim", uso });
const pede = (chamadas: ChamadaFerramenta[], uso = uso0): RespostaModelo => ({
  conteudo: chamadas.map((c) => ({ type: "tool_use", id: c.id, name: c.nome, input: c.entrada })),
  chamadas,
  parada: "ferramenta",
  uso,
});
const chamada = (id: string, nome: string, entrada: unknown = {}): ChamadaFerramenta => ({ id, nome, entrada });

function montar(respostas: (RespostaModelo | Error)[], repetirUltima = false) {
  const fila = [...respostas];
  const historicos: MensagemModelo[][] = [];
  const provedor: Provedor = {
    gerar: vi.fn(async ({ historico, aoTexto }) => {
      historicos.push(structuredClone(historico));
      const r = repetirUltima && fila.length === 1 ? fila[0] : fila.shift();
      if (!r) throw new Error("fila vazia");
      if (r instanceof Error) throw r;
      for (const b of r.conteudo as { type: string; text?: string }[]) if (b.type === "text" && b.text) aoTexto(b.text);
      return r;
    }),
  };
  const eventos: EventoAssistente[] = [];
  const registrarRecusa = vi.fn(async () => {});
  const rodar = (historico: MensagemModelo[] = [], mensagem = "oi") =>
    responder({ provedor, dados: fixture(), historico, mensagem, carrinho: new Map(), emitir: (e) => eventos.push(e), registrarRecusa });
  return { provedor, historicos, eventos, registrarRecusa, rodar };
}

describe("responder", () => {
  it("parada em limite com conteúdo vazio não empurra mensagem assistant vazia", async () => {
    const t = montar([{ conteudo: [], chamadas: [], parada: "limite", uso: uso0 }]);
    const r = await t.rodar();
    expect(r.historico).toEqual([{ role: "user", content: "oi" }]);
  });

  it("provedor que falha registra o erro no console sem o texto da cliente", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const t = montar([new Error("boom")]);
    const r = await t.rodar([], "segredo da cliente");
    expect(r.historico).toBeNull();
    expect(spy).toHaveBeenCalledWith("assistente: provedor falhou", expect.any(Error));
    expect(JSON.stringify(spy.mock.calls)).not.toContain("segredo da cliente");
    spy.mockRestore();
  });

  it("fim com texto emite texto e devolve usuário + assistente", async () => {
    const t = montar([fim("Olá!")]);
    const r = await t.rodar();
    expect(t.eventos).toEqual([{ tipo: "texto", texto: "Olá!" }]);
    expect(r.historico).toEqual([
      { role: "user", content: "oi" },
      { role: "assistant", content: [{ type: "text", text: "Olá!" }] },
    ]);
  });

  it("a mensagem da cliente é o último user antes da primeira chamada", async () => {
    const t = montar([fim("ok")]);
    const antes: MensagemModelo[] = [{ role: "user", content: "a" }, { role: "assistant", content: [{ type: "text", text: "b" }] }];
    await t.rodar(antes, "quero calça");
    expect(t.historicos[0].at(-1)).toEqual({ role: "user", content: "quero calça" });
    expect(t.historicos[0]).toHaveLength(3);
  });

  it("ferramenta e depois fim: a 2ª chamada recebe o tool_result com o mesmo id", async () => {
    const t = montar([pede([chamada("t1", "buscar_produtos", { texto: "calca" })]), fim("achei")]);
    await t.rodar();
    const ultimo = t.historicos[1].at(-1) as { role: string; content: { type: string; tool_use_id: string }[] };
    expect(ultimo.role).toBe("user");
    expect(ultimo.content[0]).toMatchObject({ type: "tool_result", tool_use_id: "t1" });
  });

  it("mostrar_produtos emite produtos", async () => {
    const t = montar([pede([chamada("t1", "mostrar_produtos", { itens: [{ produto_id: "p1" }] })]), fim("pronto")]);
    await t.rodar();
    expect(t.eventos[0]).toEqual({ tipo: "produtos", itens: [{ produtoId: "p1", corId: null, tamanho: null }] });
  });

  it("o carrinho é compartilhado na mensagem", async () => {
    const add = (id: string) => chamada(id, "adicionar_ao_carrinho", { produto_id: "p1", cor_id: "c1", tamanho: "40", quantidade: 2 });
    const t = montar([pede([add("a"), add("b")]), fim("ok")]);
    await t.rodar();
    expect(t.eventos.filter((e) => e.tipo === "carrinho")).toHaveLength(1);
    const res = (t.historicos[1].at(-1) as { content: { is_error?: boolean }[] }).content;
    expect(res[0].is_error).toBeUndefined();
    expect(res[1].is_error).toBe(true);
  });

  it("parada recusa: registra, avisa e não grava", async () => {
    const t = montar([{ conteudo: [], chamadas: [], parada: "recusa", uso: uso0 }]);
    const r = await t.rodar();
    expect(t.registrarRecusa).toHaveBeenCalledTimes(1);
    expect(t.eventos).toContainEqual({ tipo: "aviso", motivo: "recusa" });
    expect(r.historico).toBeNull();
  });

  it("duas recusas na mesma mensagem registram uma vez", async () => {
    const t = montar([pede([chamada("a", "recusar_fora_de_escopo"), chamada("b", "recusar_fora_de_escopo")]), fim("não posso")]);
    const r = await t.rodar();
    expect(t.registrarRecusa).toHaveBeenCalledTimes(1);
    expect(r.historico).not.toBeNull();
  });

  it("erro do provedor: aviso erro e não grava", async () => {
    const t = montar([new Error("falhou")]);
    const r = await t.rodar();
    expect(t.eventos).toEqual([{ tipo: "aviso", motivo: "erro" }]);
    expect(r.historico).toBeNull();
  });

  it("erro do provedor depois de colocar no carrinho: confirma a peça e grava, para a cliente não pedir de novo", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const t = montar([pede([chamada("a", "adicionar_ao_carrinho", { produto_id: "p1", cor_id: "c1", tamanho: "40", quantidade: 1 })]), new Error("falhou")]);
    const r = await t.rodar();
    expect(t.eventos.map((e) => e.tipo)).toEqual(["carrinho", "texto"]);
    expect(t.eventos[1]).toEqual({ tipo: "texto", texto: TEXTO_NO_CARRINHO });
    expect(r.historico!.at(-1)).toEqual({ role: "assistant", content: [{ type: "text", text: TEXTO_NO_CARRINHO }] });
    spy.mockRestore();
  });

  it("teto de voltas: 5 chamadas, texto de teto e histórico terminando na assistente", async () => {
    const t = montar([pede([chamada("t", "ver_destaques")])], true);
    const r = await t.rodar();
    expect(MAX_VOLTAS).toBe(5);
    expect(t.provedor.gerar).toHaveBeenCalledTimes(5);
    expect(t.eventos).toContainEqual({ tipo: "texto", texto: TEXTO_TETO });
    const h = r.historico!;
    expect(h.at(-1)).toEqual({ role: "assistant", content: [{ type: "text", text: TEXTO_TETO }] });
    const penultima = h.at(-2) as { role: string; content: { type: string; is_error?: boolean; content: string }[] };
    expect(penultima.role).toBe("user");
    expect(penultima.content[0]).toMatchObject({ type: "tool_result", is_error: true, content: JSON.stringify({ erro: "limite de ferramentas" }) });
  });

  it("soma o uso das voltas", async () => {
    const u = { entrada: 10, cacheEscrita: 0, cacheLeitura: 5, saida: 3 };
    const t = montar([pede([chamada("t", "ver_destaques")], u), fim("ok", u)]);
    const r = await t.rodar();
    expect(r.uso).toEqual({ entrada: 20, cacheEscrita: 0, cacheLeitura: 10, saida: 6 });
  });

  it("recusa na 2ª volta soma as duas; erro soma só as anteriores", async () => {
    const u = { entrada: 10, cacheEscrita: 0, cacheLeitura: 5, saida: 3 };
    const a = montar([pede([chamada("t", "ver_destaques")], u), { conteudo: [], chamadas: [], parada: "recusa", uso: u }]);
    expect((await a.rodar()).uso).toEqual({ entrada: 20, cacheEscrita: 0, cacheLeitura: 10, saida: 6 });
    const b = montar([pede([chamada("t", "ver_destaques")], u), new Error("x")]);
    expect((await b.rodar()).uso).toEqual(u);
  });
});

const textoEmitido = (ev: EventoAssistente[]) => ev.map((e) => (e.tipo === "texto" ? e.texto : "")).join("");
const turnoTexto = (i: number, tam = 5): MensagemModelo[] => [
  { role: "user", content: `u${i}${"x".repeat(tam)}` },
  { role: "assistant", content: [{ type: "text", text: `a${i}` }] },
];

describe("quebra entre voltas", () => {
  it("põe \n entre o texto da volta 1 e o da volta 2", async () => {
    const t = montar([{ ...pede([chamada("t1", "informacoes_loja")]), conteudo: [{ type: "text", text: "Vou dar uma olhada." }, { type: "tool_use", id: "t1", name: "informacoes_loja", input: {} }] }, fim("Não temos")]);
    await t.rodar();
    expect(textoEmitido(t.eventos)).toBe("Vou dar uma olhada.\nNão temos");
  });
  it("sem fala na volta 1, a volta 2 não começa com \n", async () => {
    const t = montar([pede([chamada("t1", "informacoes_loja")]), fim("Não temos")]);
    await t.rodar();
    expect(textoEmitido(t.eventos)).toBe("Não temos");
  });
});

describe("texto vazio e teto", () => {
  it("delta vazio não emite quebra solta", async () => {
    const t = montar([pede([chamada("t1", "informacoes_loja")]), fim("")]);
    await t.rodar();
    expect(textoEmitido(t.eventos)).toBe("");
  });
  it("TEXTO_TETO ganha \n se uma volta anterior falou", async () => {
    const falando = { ...pede([chamada("t1", "informacoes_loja")]), conteudo: [{ type: "text", text: "Vou ver." }, { type: "tool_use", id: "t1", name: "informacoes_loja", input: {} }] } as RespostaModelo;
    const t = montar([falando], true);
    await t.rodar();
    expect(t.eventos.at(-1)).toEqual({ tipo: "texto", texto: "\n" + TEXTO_TETO });
  });
});

describe("recortarHistorico", () => {
  it("20 turnos de texto: devolve os 15 últimos, começando no turno 6", () => {
    const h = Array.from({ length: 20 }, (_, i) => turnoTexto(i + 1)).flat();
    const r = recortarHistorico(h);
    expect(JANELA_TURNOS).toBe(15);
    expect(r).toHaveLength(30);
    expect(r[0]).toEqual({ role: "user", content: "u6xxxxx" });
  });
  it("com ferramentas: sempre começa num user de texto, sem tool_result órfão", () => {
    const comTool = (i: number): MensagemModelo[] => [
      { role: "user", content: `u${i}` },
      { role: "assistant", content: [{ type: "tool_use", id: `t${i}`, name: "informacoes_loja", input: {} }] },
      mensagemResultados([{ id: `t${i}`, conteudo: "{}", erro: false }]),
      { role: "assistant", content: [{ type: "text", text: `a${i}` }] },
    ];
    const h = Array.from({ length: 18 }, (_, i) => comTool(i + 1)).flat();
    for (const n of [1, 2, 3, 15]) {
      const r = recortarHistorico(h, n);
      expect(typeof r[0].content).toBe("string");
      expect(r[0].role).toBe("user");
    }
    expect(recortarHistorico(h)[0].content).toBe("u4");
  });
  it("por tamanho: 3 turnos de 90 mil caracteres ficam abaixo do limite", () => {
    const h = [1, 2, 3].flatMap((i) => turnoTexto(i, 90_000));
    const r = recortarHistorico(h);
    expect(JSON.stringify(r).length).toBeLessThanOrEqual(MAX_BYTES_HISTORICO);
    expect(typeof r[0].content).toBe("string");
    expect(r.length).toBeLessThan(h.length);
  });
  it("mede em bytes UTF-8: acentos abaixo de 200 mil caracteres mas acima em bytes são cortados", () => {
    const h = [1, 2].flatMap((i) => turnoTexto(i, 0).map((m, j) => (j === 0 ? { ...m, content: "é".repeat(60_000) } : m)));
    expect(JSON.stringify(h).length).toBeLessThan(MAX_BYTES_HISTORICO);
    const r = recortarHistorico(h);
    expect(r).toHaveLength(2);
    expect(r[0]).toBe(h[2]);
  });
  it("um turno só, maior que o limite, é devolvido assim mesmo", () => {
    const h = turnoTexto(1, 300_000);
    expect(recortarHistorico(h)).toEqual(h);
  });
  it("responder grava o histórico recortado", async () => {
    const h = Array.from({ length: 20 }, (_, i) => turnoTexto(i + 1)).flat();
    const t = montar([fim("ok")]);
    const r = await t.rodar(h);
    expect(r.historico).toHaveLength(30);
    expect(r.historico![0]).toEqual({ role: "user", content: "u7xxxxx" });
  });
});
