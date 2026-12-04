import { describe, expect, it } from "vitest";
import { formatarPreco as p } from "./preco";
import { linhaItem, linkWhatsapp, mensagemAviso, mensagemPedido, numeroPedido, resumoTotal, textoMudanca, UFS, validarCliente } from "./pedido";

const itens = [
  { produto_codigo: "CONJ163", produto_nome: "Blusa Laço", cor_nome: "Preta", tamanho: "M", quantidade: 2, preco_centavos: 3990 },
  { produto_codigo: null, produto_nome: "Saia Midi", cor_nome: "Azul", tamanho: "P", quantidade: 1, preco_centavos: 5990 },
];
const cliente = { nome: "Ana Souza", whatsapp: "5511988887777", cidade: "Goiânia", uf: "GO", observacao: "entregar na excursão X" };
const base = { numero: 42, lojaNome: "Loja da Maria", cliente, itens };

describe("mensagemPedido", () => {
  it("segue o modelo da spec", () => {
    expect(mensagemPedido(base)).toBe(
      [
        "*Pedido #0042 – Loja da Maria*",
        "Cliente: Ana Souza · (11) 98888-7777",
        "Cidade: Goiânia/GO",
        "",
        "• CONJ163 - Preta - M(*2)",
        "• Saia Midi - Azul - P(*1)",
        "",
        `Total: 3 peças · ${p(13970)}`,
        "Obs.: entregar na excursão X",
        "_Valores sujeitos à confirmação da loja._",
        "Pedido #0042",
      ].join("\n"),
    );
  });
  it("omite Cidade sem cidade nem UF, e mostra só o que existe", () => {
    expect(mensagemPedido({ ...base, cliente: { ...cliente, cidade: null, uf: null } })).not.toContain("Cidade:");
    expect(mensagemPedido({ ...base, cliente: { ...cliente, uf: null } })).toContain("\nCidade: Goiânia\n");
    expect(mensagemPedido({ ...base, cliente: { ...cliente, cidade: null } })).toContain("\nCidade: GO\n");
  });
  it("omite Obs. sem observação", () => {
    expect(mensagemPedido({ ...base, cliente: { ...cliente, observacao: null } })).not.toContain("Obs.:");
  });
  it("usa 1 peça no singular", () => {
    const m = mensagemPedido({ ...base, itens: [{ ...itens[1] }] });
    expect(m).toContain(`Total: 1 peça · ${p(5990)}`);
  });
});

describe("linhaItem e resumoTotal", () => {
  it("usa o código quando existe e o nome quando não", () => {
    expect(linhaItem(itens[0])).toBe("• CONJ163 - Preta - M(*2)");
    expect(linhaItem(itens[1])).toBe("• Saia Midi - Azul - P(*1)");
  });
  it("resume peças e total", () => {
    expect(resumoTotal(itens)).toBe(`3 peças · ${p(13970)}`);
    expect(resumoTotal([itens[1]])).toBe(`1 peça · ${p(5990)}`);
  });
});

describe("numeroPedido", () => {
  it("usa 4 dígitos e cresce sem cortar", () => {
    expect(numeroPedido(42)).toBe("#0042");
    expect(numeroPedido(12345)).toBe("#12345");
  });
});

describe("linkWhatsapp", () => {
  it("codifica o texto e decodifica de volta", () => {
    const texto = "*Pedido* • Blusa × 2\nação – R$ 1,00";
    const url = linkWhatsapp("5511999990000", texto);
    expect(url.startsWith("https://wa.me/5511999990000?text=")).toBe(true);
    expect(decodeURIComponent(url.split("?text=")[1])).toBe(texto);
    expect(url).not.toMatch(/[\n•×ç]/);
  });
});

describe("validarCliente", () => {
  const ok = { nome: "Ana", whatsapp: "(11) 98888-7777", cidade: "Goiânia", uf: "GO", observacao: "oi" };
  it("tem 27 UFs", () => expect(UFS).toHaveLength(27));
  it("aceita e normaliza", () => {
    const r = validarCliente({ ...ok, nome: "  Ana Souza " });
    expect(r).toEqual({ ok: true, cliente: { nome: "Ana Souza", whatsapp: "5511988887777", cidade: "Goiânia", uf: "GO", observacao: "oi" } });
  });
  it("trata vazio como null", () => {
    const r = validarCliente({ ...ok, cidade: "  ", uf: "", observacao: null });
    expect(r).toMatchObject({ ok: true, cliente: { cidade: null, uf: null, observacao: null } });
  });
  it("recusa WhatsApp sem DDD ou estrangeiro", () => {
    for (const w of ["98888-7777", "+1 555 123 4567", "+1 555 123 45678", 123, null]) {
      const r = validarCliente({ ...ok, whatsapp: w });
      expect(r).toMatchObject({ ok: false, erros: { whatsapp: "Informe um WhatsApp com DDD, ex.: (11) 98888-7777." } });
    }
  });
  it("aceita +55 e recusa + estrangeiro", () => {
    expect(validarCliente({ ...ok, whatsapp: "+55 11 98888-7777" })).toMatchObject({ ok: true, cliente: { whatsapp: "5511988887777" } });
  });
  it("recusa nome curto, UF inválida e observação longa", () => {
    const r = validarCliente({ ...ok, nome: "A", uf: "XX", observacao: "x".repeat(501) });
    expect(r).toEqual({
      ok: false,
      erros: { nome: "Informe seu nome (2 a 80 letras).", uf: "Escolha um estado da lista.", observacao: "Observação com até 500 letras." },
    });
  });
  it("recusa cidade com mais de 60 letras e nome com mais de 80", () => {
    const r = validarCliente({ ...ok, nome: "n".repeat(81), cidade: "c".repeat(61) });
    expect(r).toMatchObject({ ok: false, erros: { nome: expect.any(String), cidade: "Cidade com até 60 letras." } });
  });
});

describe("textoMudanca", () => {
  const nome = "Blusa Laço · Preta · M";
  it("indisponível", () => expect(textoMudanca({ variante_id: "v", tipo: "indisponivel" }, nome, 100)).toBe(`${nome} esgotou e saiu do pedido.`));
  it("quantidade", () => expect(textoMudanca({ variante_id: "v", tipo: "quantidade", quantidade: 2 }, nome, 100)).toBe(`${nome}: só restam 2 (ajustamos seu carrinho).`));
  it("preço", () => expect(textoMudanca({ variante_id: "v", tipo: "preco", preco_centavos: 4500 }, nome, 3990)).toBe(`${nome} mudou de ${p(3990)} para ${p(4500)}.`));
});

describe("mensagemAviso", () => {
  const pa = { numero: 42, lojaNome: "Rondo Wear", clienteNome: "Ana Souza", itens };
  it("monta ajuste, confirmação e cancelamento", () => {
    expect(mensagemAviso("ajuste", pa)).toBe([
      "Oi, Ana! Precisei ajustar seu pedido #0042 na Rondo Wear. Ficou assim:", "",
      "• CONJ163 - Preta - M(*2)", "• Saia Midi - Azul - P(*1)", "",
      `Total: 3 peças · ${p(13970)}`, "", "Pode confirmar se está tudo certo?",
    ].join("\n"));
    expect(mensagemAviso("confirmacao", pa)).toBe(`Oi, Ana! Seu pedido #0042 na Rondo Wear foi confirmado e já está em separação. Total: 3 peças · ${p(13970)}.`);
    expect(mensagemAviso("cancelamento", pa)).toBe("Oi, Ana! Seu pedido #0042 na Rondo Wear foi cancelado. Se quiser, é só chamar por aqui.");
  });
  it("usa só o primeiro nome", () => {
    expect(mensagemAviso("cancelamento", { ...pa, clienteNome: "  Maria  Clara " })).toContain("Oi, Maria!");
  });
});
