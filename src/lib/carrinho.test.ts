import { describe, expect, it } from "vitest";
import { carrinho, chaveCarrinho, chaveDoEnvio, faltaParaMinimo, lerPedidoCriado, motivoNaoAdicionou, indexarVariantes, lerCarrinho, reconciliar, totais, type DadosCarrinho, type ItemCarrinho } from "./carrinho";
import type { StatusPublico } from "./status";

const item = (varianteId: string, quantidade = 1): ItemCarrinho => ({ varianteId, produtoId: "p1", corId: "c1", quantidade });
const base = { produtoId: "p1", corId: "c1" };

// Loja de teste: v-disp (disponível, 20), v-ult (últimas 3), v-esg (esgotado).
function dados(over: Partial<Record<string, { status: StatusPublico; quantidade: number | null }>> = {}, minimo: Partial<DadosCarrinho["loja"]> = {}): DadosCarrinho {
  const v = (id: string, status: StatusPublico, quantidade: number | null) => ({ id, tamanho: "M", status, quantidade, ordem: 0, ...over[id] });
  return {
    loja: { pedido_minimo_tipo: null, pedido_minimo_valor: null, ...minimo },
    produtos: [{
      id: "p1", categoria_id: "k", nome: "Blusa", descricao: "", preco_centavos: 5000, destaque: false, novidade: false, ordem: 0, capa_caminho: null, publicado_em: null,
      cores: [{ id: "c1", nome: "Preta", hex: "#000", ordem: 0, fotos: [], variantes: [v("v-disp", "disponivel", null), v("v-ult", "ultimas", 3), v("v-esg", "esgotado", null)] }],
    }],
  };
}
const limitesDe = (d: DadosCarrinho) => {
  const idx = indexarVariantes(d);
  return (id: string) => idx.get(id)?.max ?? 0;
};

describe("chaveCarrinho", () => {
  it("separa o carrinho por loja", () => {
    expect(chaveCarrinho("abc")).toBe("carrinho:abc");
  });
});

describe("redutor carrinho", () => {
  const lim = limitesDe(dados());
  it("adicionar soma e limita a 20 em disponível", () => {
    let e: ItemCarrinho[] = [];
    e = carrinho(e, { tipo: "adicionar", varianteId: "v-disp", ...base }, lim);
    expect(e).toEqual([item("v-disp", 1)]);
    e = carrinho(e, { tipo: "adicionar", varianteId: "v-disp", ...base, quantidade: 50 }, lim);
    expect(e[0].quantidade).toBe(20);
  });
  it("em últimas o máximo é a quantidade", () => {
    let e: ItemCarrinho[] = [];
    for (let i = 0; i < 5; i++) e = carrinho(e, { tipo: "adicionar", varianteId: "v-ult", ...base }, lim);
    expect(e).toEqual([item("v-ult", 3)]);
  });
  it("esgotado ou desconhecido não adiciona", () => {
    expect(carrinho([], { tipo: "adicionar", varianteId: "v-esg", ...base }, lim)).toEqual([]);
    expect(carrinho([], { tipo: "adicionar", varianteId: "nada", ...base }, lim)).toEqual([]);
  });
  it("alterar limita ao máximo e 0 remove", () => {
    const e = [item("v-ult", 2), item("v-disp", 4)];
    expect(carrinho(e, { tipo: "alterar", varianteId: "v-ult", quantidade: 9 }, lim)[0].quantidade).toBe(3);
    expect(carrinho(e, { tipo: "alterar", varianteId: "v-disp", quantidade: 0 }, lim)).toEqual([item("v-ult", 2)]);
    expect(carrinho(e, { tipo: "alterar", varianteId: "v-disp", quantidade: -2 }, lim)).toEqual([item("v-ult", 2)]);
  });
  it("remover e limpar", () => {
    const e = [item("v-ult", 2), item("v-disp", 4)];
    expect(carrinho(e, { tipo: "remover", varianteId: "v-ult" }, lim)).toEqual([item("v-disp", 4)]);
    expect(carrinho(e, { tipo: "limpar" }, lim)).toEqual([]);
  });
  it("é puro: não muda o estado recebido", () => {
    const e = [item("v-disp", 1)];
    carrinho(e, { tipo: "adicionar", varianteId: "v-disp", ...base }, lim);
    expect(e).toEqual([item("v-disp", 1)]);
  });
});

describe("lerCarrinho (localStorage é entrada do usuário)", () => {
  it("texto nulo, vazio, JSON inválido ou forma errada → []", () => {
    for (const t of [null, "", "{", "null", "42", '"x"', "{}", '{"a":1}']) expect(lerCarrinho(t)).toEqual([]);
  });
  it("lê linhas válidas e ignora campos desconhecidos", () => {
    const t = JSON.stringify([{ varianteId: "a", produtoId: "p", corId: "c", quantidade: 2, preco: 1, nome: "x" }]);
    expect(lerCarrinho(t)).toEqual([{ varianteId: "a", produtoId: "p", corId: "c", quantidade: 2 }]);
  });
  it("descarta linhas com tipos errados ou ids vazios/gigantes", () => {
    const t = JSON.stringify([
      { varianteId: 1, produtoId: "p", corId: "c", quantidade: 1 },
      { varianteId: "", produtoId: "p", corId: "c", quantidade: 1 },
      { varianteId: "a".repeat(200), produtoId: "p", corId: "c", quantidade: 1 },
      { varianteId: "ok", produtoId: "p", corId: "c", quantidade: "3" },
      { varianteId: "ok", produtoId: "p", quantidade: 1 },
      null, 5, "x", [],
    ]);
    expect(lerCarrinho(t)).toEqual([]);
  });
  it("quantidade negativa, zero, NaN/Infinity ou fracionária descarta; enorme vira 20", () => {
    const l = (q: unknown) => lerCarrinho(JSON.stringify([{ varianteId: "a", produtoId: "p", corId: "c", quantidade: q }]));
    expect(l(-1)).toEqual([]);
    expect(l(0)).toEqual([]);
    expect(l(null)).toEqual([]); // NaN/Infinity viram null no JSON
    expect(l(1.5)).toEqual([]);
    expect(l(1e9)[0].quantidade).toBe(20);
    expect(l(21)[0].quantidade).toBe(20);
    expect(lerCarrinho('[{"varianteId":"a","produtoId":"p","corId":"c","quantidade":1e999}]')).toEqual([]);
  });
  it("limita a lista a 60 linhas e junta variantes repetidas", () => {
    const muitas = Array.from({ length: 500 }, (_, i) => ({ varianteId: `v${i}`, produtoId: "p", corId: "c", quantidade: 1 }));
    expect(lerCarrinho(JSON.stringify(muitas))).toHaveLength(60);
    const repetida = [{ varianteId: "a", produtoId: "p", corId: "c", quantidade: 15 }, { varianteId: "a", produtoId: "p", corId: "c", quantidade: 15 }];
    expect(lerCarrinho(JSON.stringify(repetida))).toEqual([{ varianteId: "a", produtoId: "p", corId: "c", quantidade: 20 }]);
  });
});

describe("reconciliar", () => {
  it("remove variante que não existe mais, com um aviso", () => {
    const r = reconciliar([item("v-disp", 2), item("sumiu", 1)], dados());
    expect(r.itens).toEqual([item("v-disp", 2)]);
    expect(r.avisos).toEqual([{ tipo: "removido", texto: "Uma peça do seu carrinho saiu do catálogo e foi removida." }]);
  });
  it("com mais de uma removida, o aviso fala no plural", () => {
    const r = reconciliar([item("a"), item("b")], dados());
    expect(r.avisos[0].texto).toBe("2 peças do seu carrinho saíram do catálogo e foram removidas.");
  });
  it("máximo que caiu de 20 para 2 ajusta a quantidade", () => {
    const d = dados({ "v-disp": { status: "ultimas", quantidade: 2 } });
    const r = reconciliar([item("v-disp", 12)], d);
    expect(r.itens).toEqual([item("v-disp", 2)]);
    expect(r.avisos).toEqual([{ tipo: "ajustado", texto: "Ajustamos Blusa · Preta · M para 2 unidades, o que resta." }]);
  });
  it("ajuste para 1 usa o singular", () => {
    const d = dados({ "v-disp": { status: "ultimas", quantidade: 1 } });
    expect(reconciliar([item("v-disp", 3)], d).avisos[0].texto).toBe("Ajustamos Blusa · Preta · M para 1 unidade, o que resta.");
  });
  it("esgotado fica na lista (com a quantidade), sem aviso de remoção", () => {
    const r = reconciliar([item("v-esg", 2)], dados());
    expect(r.itens).toEqual([item("v-esg", 2)]);
    expect(r.avisos).toEqual([]);
  });
  it("sem mudança devolve os mesmos itens e nenhum aviso", () => {
    const itens = [item("v-disp", 3), item("v-ult", 3)];
    const r = reconciliar(itens, dados());
    expect(r.itens).toEqual(itens);
    expect(r.avisos).toEqual([]);
  });
  it("corrige produtoId/corId pelos dados atuais", () => {
    const r = reconciliar([{ varianteId: "v-disp", produtoId: "x", corId: "y", quantidade: 1 }], dados());
    expect(r.itens).toEqual([item("v-disp", 1)]);
  });
});

describe("totais", () => {
  it("soma peças e centavos e ignora esgotados", () => {
    expect(totais([item("v-disp", 2), item("v-ult", 3), item("v-esg", 5)], dados())).toEqual({ pecas: 5, centavos: 25000 });
  });
  it("carrinho vazio", () => {
    expect(totais([], dados())).toEqual({ pecas: 0, centavos: 0 });
  });
});

describe("faltaParaMinimo", () => {
  const norm = (s: string | null) => s?.replace(/ /g, " ") ?? null;
  it("em peças", () => {
    const l = { pedido_minimo_tipo: "pecas", pedido_minimo_valor: 12 };
    expect(faltaParaMinimo({ pecas: 8, centavos: 0 }, l)).toBe("Faltam 4 peças para o pedido mínimo de 12");
    expect(faltaParaMinimo({ pecas: 11, centavos: 0 }, l)).toBe("Falta 1 peça para o pedido mínimo de 12");
    expect(faltaParaMinimo({ pecas: 12, centavos: 0 }, l)).toBeNull();
  });
  it("em R$", () => {
    const l = { pedido_minimo_tipo: "valor", pedido_minimo_valor: 30000 };
    expect(norm(faltaParaMinimo({ pecas: 5, centavos: 26000 }, l))).toBe("Faltam R$ 40,00 para o pedido mínimo de R$ 300,00");
    expect(faltaParaMinimo({ pecas: 5, centavos: 30000 }, l)).toBeNull();
  });
  it("sem mínimo ou configuração inválida", () => {
    expect(faltaParaMinimo({ pecas: 0, centavos: 0 }, { pedido_minimo_tipo: null, pedido_minimo_valor: null })).toBeNull();
    expect(faltaParaMinimo({ pecas: 0, centavos: 0 }, { pedido_minimo_tipo: "pecas", pedido_minimo_valor: null })).toBeNull();
    expect(faltaParaMinimo({ pecas: 0, centavos: 0 }, { pedido_minimo_tipo: "xyz", pedido_minimo_valor: 5 })).toBeNull();
  });
});

describe("motivoNaoAdicionou", () => {
  const cheio = Array.from({ length: 60 }, (_, i) => item(`v${i}`));
  it("diz o motivo certo: sem estoque, carrinho com 60 itens ou máximo da peça", () => {
    expect(motivoNaoAdicionou([], "nova", 0)).toBe("Esse tamanho não tem estoque agora");
    expect(motivoNaoAdicionou(cheio, "nova", 20)).toBe("Seu carrinho chegou a 60 itens diferentes. Envie este pedido e comece outro");
    expect(motivoNaoAdicionou(cheio, "v1", 1)).toBe("Você já tem o máximo disponível desta peça no carrinho");
  });
});

describe("chaveDoEnvio", () => {
  const AGORA = 1_000_000_000;
  const chave = "3f0c2a52-7f0e-4c0e-9d0f-0a1b2c3d4e5f";
  const guardado = (em: number) => JSON.stringify({ chave, assinatura: "v1:2", em });

  it("mesmo carrinho na última hora: a mesma chave", () => {
    expect(chaveDoEnvio(guardado(AGORA - 59 * 60_000), "v1:2", AGORA)).toBe(chave);
  });
  it("carrinho diferente ou mais de uma hora: sem chave", () => {
    expect(chaveDoEnvio(guardado(AGORA), "v1:3", AGORA)).toBeNull();
    expect(chaveDoEnvio(guardado(AGORA - 60 * 60_000), "v1:2", AGORA)).toBeNull();
  });
  it("nada guardado ou texto adulterado: sem chave", () => {
    for (const t of [null, "", "{", "null", "[]", JSON.stringify({ chave: 1, assinatura: "v1:2", em: AGORA }), JSON.stringify({ chave: "x", assinatura: "v1:2", em: AGORA })])
      expect(chaveDoEnvio(t, "v1:2", AGORA)).toBeNull();
  });
});

describe("lerPedidoCriado", () => {
  const AGORA = 1_000_000_000;
  const HORA = 3_600_000;
  const pedido = { numero: 3, link: "https://wa.me/5511988887777?text=Pedido" };
  const guardado = (em: number, over: object = {}) => JSON.stringify({ ...pedido, em, ...over });

  it("devolve o pedido até ele expirar (36h)", () => {
    expect(lerPedidoCriado(guardado(AGORA - 35 * HORA), AGORA)).toEqual(pedido);
    expect(lerPedidoCriado(guardado(AGORA - 36 * HORA), AGORA)).toBeNull();
  });
  it("nada guardado, texto adulterado ou link que não é do WhatsApp: nada", () => {
    for (const t of [null, "", "{", "null", "[]", guardado(AGORA, { numero: "3" }), guardado(AGORA, { link: "javascript:alert(1)" }), guardado(AGORA, { link: "https://wa.me.exemplo.com/1" })])
      expect(lerPedidoCriado(t, AGORA)).toBeNull();
  });
});
