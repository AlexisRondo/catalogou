import { describe, expect, it } from "vitest";
import { FERRAMENTAS, executarFerramenta, normalizar, type ContextoFerramentas } from "./ferramentas";
import { cor, fixture, prod, v } from "./fixture.test-apoio";

const novoCtx = (dados = fixture()): ContextoFerramentas => ({ dados, carrinho: new Map() });
const json = (s: { conteudo: string }) => JSON.parse(s.conteudo);

describe("normalizar", () => {
  it("tira acento, caixa e espaços extras", () => {
    expect(normalizar("  Calça   JEANS ")).toBe("calca jeans");
  });
});

describe("buscar_produtos", () => {
  it("busca por texto sem acento", () => {
    const r = json(executarFerramenta("buscar_produtos", { texto: "calca" }, novoCtx()));
    expect(r.total).toBe(1);
    expect(r.produtos[0].nome).toBe("Calça Jeans");
  });
  it("aceita plural com s", () => {
    const r = json(executarFerramenta("buscar_produtos", { texto: "vestidos azul" }, novoCtx()));
    expect(r.produtos.map((p: { nome: string }) => p.nome)).toEqual(["Vestido Azul-marinho"]);
  });
  it("filtra por cor deixando só a cor no resumo", () => {
    const r = json(executarFerramenta("buscar_produtos", { cor: "preta" }, novoCtx()));
    expect(r.total).toBe(1);
    expect(r.produtos[0].cores.map((c: { nome: string }) => c.nome)).toEqual(["Preta"]);
  });
  it("tamanho esgotado não conta; ultimas conta", () => {
    expect(json(executarFerramenta("buscar_produtos", { tamanho: "42" }, novoCtx())).total).toBe(0);
    const r = json(executarFerramenta("buscar_produtos", { tamanho: "40" }, novoCtx()));
    expect(r.total).toBe(1);
  });
  it("mostra status com texto público e nunca estoque", () => {
    const s = executarFerramenta("buscar_produtos", { texto: "calca" }, novoCtx());
    expect(s.conteudo).toContain("Últimas 2 unidades");
    expect(s.conteudo.toLowerCase()).not.toContain("estoque");
    expect(s.conteudo).not.toContain("quantidade");
  });
  it("limita a 8 e informa o total", () => {
    const extras = Array.from({ length: 7 }, (_, i) => prod(`x${i}`, `Extra ${i}`, [cor(`cx${i}`, "Azul", [v(`vx${i}`, "P", "disponivel")])]));
    const r = json(executarFerramenta("buscar_produtos", {}, novoCtx(fixture(extras))));
    expect(r.produtos).toHaveLength(8);
    expect(r.total).toBe(10);
  });
  it("entrada fora do esquema dá erro", () => {
    const s = executarFerramenta("buscar_produtos", { texto: 123 }, novoCtx());
    expect(s.erro).toBe(true);
    expect(json(s)).toEqual({ erro: "entrada inválida" });
  });
});

describe("destaques, novidades, detalhes e loja", () => {
  it("ver_destaques e ver_novidades", () => {
    expect(json(executarFerramenta("ver_destaques", {}, novoCtx())).produtos[0].nome).toBe("Vestido Azul-marinho");
    expect(json(executarFerramenta("ver_novidades", {}, novoCtx())).produtos[0].nome).toBe("Blusa Laço");
  });
  it("detalhes_produto", () => {
    const r = json(executarFerramenta("detalhes_produto", { produto_id: "p1" }, novoCtx()));
    expect(r.descricao).toBe("Peça bonita");
    expect(executarFerramenta("detalhes_produto", { produto_id: "nao" }, novoCtx()).erro).toBe(true);
  });
  it("informacoes_loja", () => {
    expect(json(executarFerramenta("informacoes_loja", {}, novoCtx())).informacoes_da_loja).toBe("Aberto de segunda a sábado");
  });
});

describe("mostrar_produtos", () => {
  it("ignora produto de fora da loja", () => {
    const s = executarFerramenta("mostrar_produtos", { itens: [{ produto_id: "p1" }, { produto_id: "fora" }] }, novoCtx());
    expect(json(s)).toEqual({ mostrados: 1, ignorados: 1 });
    expect(s.evento).toEqual({ tipo: "produtos", itens: [{ produtoId: "p1", corId: null, tamanho: null }] });
  });
  it("cor de outro produto vira null; tamanho inexistente também", () => {
    const s = executarFerramenta("mostrar_produtos", { itens: [{ produto_id: "p1", cor_id: "c3", tamanho: "40" }, { produto_id: "p1", cor_id: "c1", tamanho: "99" }, { produto_id: "p1", cor_id: "c1", tamanho: "40" }] }, novoCtx());
    expect(s.evento).toEqual({
      tipo: "produtos",
      itens: [
        { produtoId: "p1", corId: null, tamanho: null },
        { produtoId: "p1", corId: "c1", tamanho: null },
        { produtoId: "p1", corId: "c1", tamanho: "40" },
      ],
    });
  });
  it("sem nenhum válido não emite evento", () => {
    expect(executarFerramenta("mostrar_produtos", { itens: [{ produto_id: "fora" }] }, novoCtx()).evento).toBeUndefined();
  });
  it("7 itens é erro", () => {
    const itens = Array.from({ length: 7 }, () => ({ produto_id: "p1" }));
    expect(executarFerramenta("mostrar_produtos", { itens }, novoCtx()).erro).toBe(true);
  });
});

describe("adicionar_ao_carrinho", () => {
  it("adiciona e muta o carrinho", () => {
    const ctx = novoCtx();
    const s = executarFerramenta("adicionar_ao_carrinho", { produto_id: "p1", cor_id: "c1", tamanho: "38" }, ctx);
    expect(s.evento).toEqual({ tipo: "carrinho", varianteId: "v1", produtoId: "p1", corId: "c1", quantidade: 1 });
    expect(json(s)).toEqual({ adicionado: "Calça Jeans · Azul · 38", quantidade: 1 });
    expect(ctx.carrinho.get("v1")).toBe(1);
  });
  it("limita pelo disponível e depois recusa no máximo", () => {
    const ctx = novoCtx();
    const a = executarFerramenta("adicionar_ao_carrinho", { produto_id: "p1", cor_id: "c1", tamanho: "40", quantidade: 5 }, ctx);
    expect(json(a).quantidade).toBe(2);
    const b = executarFerramenta("adicionar_ao_carrinho", { produto_id: "p1", cor_id: "c1", tamanho: "40" }, ctx);
    expect(b.erro).toBe(true);
    expect(b.conteudo).toContain("máximo");
  });
  it("tamanho inexistente lista os tamanhos da cor", () => {
    const s = executarFerramenta("adicionar_ao_carrinho", { produto_id: "p1", cor_id: "c1", tamanho: "50" }, novoCtx());
    expect(s.erro).toBe(true);
    expect(s.conteudo).toContain("38, 40, 42");
  });
  it("esgotado e volta em breve dão erro com o status", () => {
    const e = executarFerramenta("adicionar_ao_carrinho", { produto_id: "p1", cor_id: "c1", tamanho: "42" }, novoCtx());
    expect(e.erro).toBe(true);
    expect(e.conteudo).toContain("Esgotado");
    const b = executarFerramenta("adicionar_ao_carrinho", { produto_id: "p3", cor_id: "c4", tamanho: "M" }, novoCtx());
    expect(b.erro).toBe(true);
    expect(b.conteudo).toContain("Volta em breve");
  });
  it("quantidade inválida é erro", () => {
    expect(executarFerramenta("adicionar_ao_carrinho", { produto_id: "p1", cor_id: "c1", tamanho: "38", quantidade: 21 }, novoCtx()).erro).toBe(true);
  });
});

describe("demais", () => {
  it("recusar_fora_de_escopo", () => {
    const s = executarFerramenta("recusar_fora_de_escopo", {}, novoCtx());
    expect(s.recusa).toBe(true);
    expect(json(s)).toEqual({ ok: true });
  });
  it("ferramenta desconhecida", () => {
    expect(executarFerramenta("apagar_tudo", {}, novoCtx()).erro).toBe(true);
  });
  it("lista de ferramentas", () => {
    expect(FERRAMENTAS.map((f) => f.nome)).toEqual([
      "buscar_produtos", "ver_destaques", "ver_novidades", "detalhes_produto", "informacoes_loja",
      "mostrar_produtos", "adicionar_ao_carrinho", "recusar_fora_de_escopo",
    ]);
  });
});
