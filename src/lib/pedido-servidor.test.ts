import { afterEach, describe, expect, it, vi } from "vitest";
import { createHmac } from "node:crypto";

vi.mock("server-only", () => ({}));
const rpc = vi.fn();
vi.mock("@/lib/supabase/anonimo", () => ({ criarClienteAnonimo: () => ({ rpc }) }));

import { criarPedido, origemDoPedido } from "./pedido-servidor";

const cab = (h: Record<string, string> = {}) => new Headers(h);

describe("origemDoPedido", () => {
  it("mesmo IP e mesmo segredo dão o mesmo hash", () => {
    expect(origemDoPedido(cab({ "x-forwarded-for": "1.1.1.1" }), "s")).toBe(origemDoPedido(cab({ "x-forwarded-for": "1.1.1.1" }), "s"));
  });
  it("segredo diferente dá hash diferente", () => {
    expect(origemDoPedido(cab({ "x-forwarded-for": "1.1.1.1" }), "a")).not.toBe(origemDoPedido(cab({ "x-forwarded-for": "1.1.1.1" }), "b"));
  });
  it("usa o primeiro valor de x-forwarded-for", () => {
    expect(origemDoPedido(cab({ "x-forwarded-for": "1.1.1.1, 2.2.2.2" }), "s")).toBe(createHmac("sha256", "s").update("1.1.1.1").digest("hex"));
  });
  it("usa x-real-ip quando não há x-forwarded-for", () => {
    expect(origemDoPedido(cab({ "x-real-ip": "3.3.3.3" }), "s")).toBe(createHmac("sha256", "s").update("3.3.3.3").digest("hex"));
  });
  it("sem cabeçalho usa 'local'", () => {
    expect(origemDoPedido(cab(), "s")).toBe(createHmac("sha256", "s").update("local").digest("hex"));
  });
  it("o hash não contém o IP", () => {
    expect(origemDoPedido(cab({ "x-forwarded-for": "1.1.1.1" }), "s")).not.toContain("1.1.1.1");
  });
});

describe("criarPedido", () => {
  const entrada = {
    lojaId: "10000000-0000-0000-0000-000000000001",
    chave: "a0000000-0000-0000-0000-000000000001",
    cliente: { nome: "Formulário Atual", whatsapp: "5511911112222", cidade: null, uf: null, observacao: null },
    itens: [{ varianteId: "50000000-0000-0000-0000-000000000001", quantidade: 1, precoCentavos: 3990 }],
  };
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    rpc.mockReset();
  });

  it("recusa segredo com menos de 32 caracteres sem chamar o banco", async () => {
    vi.stubEnv("PEDIDO_SEGREDO", "curto");
    const erro = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await criarPedido(entrada, cab())).toMatchObject({ ok: false, motivo: "erro" });
    expect(rpc).not.toHaveBeenCalled();
    expect(erro).toHaveBeenCalled();
  });

  it("monta a mensagem com a cliente gravada no pedido, não com o formulário", async () => {
    vi.stubEnv("PEDIDO_SEGREDO", "x".repeat(32));
    rpc.mockResolvedValue({
      error: null,
      data: {
        ok: true, numero: 7, loja_nome: "Loja", loja_whatsapp: "5511988887777",
        cliente: { nome: "Ana Gravada", whatsapp: "5511988887777", cidade: null, uf: null, observacao: null },
        itens: [{ produto_nome: "Blusa", cor_nome: "Preta", tamanho: "P", quantidade: 1, preco_centavos: 3990 }],
      },
    });
    const r = await criarPedido(entrada, cab());
    expect(r.ok).toBe(true);
    const texto = r.ok ? decodeURIComponent(r.link.split("?text=")[1]) : "";
    expect(texto).toContain("Cliente: Ana Gravada");
    expect(texto).not.toContain("Formulário Atual");
  });
});
