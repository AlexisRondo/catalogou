import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const rpc = vi.fn();
vi.mock("@/lib/supabase/anonimo", () => ({ criarClienteAnonimo: () => ({ rpc }) }));

import { USO_ZERO } from "./modelo";
import { iniciarMensagem, registrarRecusa, registrarTokens, salvarConversa, segredoServidor } from "./banco";

const SEGREDO = "x".repeat(32);
const a = { lojaId: "l1", conversaId: "c1", origem: "o1" };

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  rpc.mockReset();
});

describe("segredoServidor", () => {
  it("exige 32 caracteres", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubEnv("PEDIDO_SEGREDO", "curto");
    expect(segredoServidor()).toBeNull();
    vi.stubEnv("PEDIDO_SEGREDO", SEGREDO);
    expect(segredoServidor()).toBe(SEGREDO);
  });
});

describe("iniciarMensagem", () => {
  it("manda os parâmetros e devolve o histórico", async () => {
    vi.stubEnv("PEDIDO_SEGREDO", SEGREDO);
    const mensagens = [{ role: "user", content: "oi" }];
    rpc.mockResolvedValue({ error: null, data: { ok: true, mensagens } });
    expect(await iniciarMensagem(a)).toEqual({ ok: true, historico: mensagens });
    expect(rpc).toHaveBeenCalledWith("ia_iniciar_mensagem", { p_segredo: SEGREDO, p_loja_id: "l1", p_conversa_id: "c1", p_origem: "o1" });
  });
  it.each([
    ["limite_ip", "rede"],
    ["bloqueado", "bloqueado"],
    ["limite_loja", "loja_limite"],
  ])("motivo %s vira %s", async (db, motivo) => {
    vi.stubEnv("PEDIDO_SEGREDO", SEGREDO);
    rpc.mockResolvedValue({ error: null, data: { ok: false, motivo: db } });
    expect(await iniciarMensagem(a)).toEqual({ ok: false, motivo });
  });
  it("limite_conversa (não existe mais) cai em erro", async () => {
    vi.stubEnv("PEDIDO_SEGREDO", SEGREDO);
    vi.spyOn(console, "error").mockImplementation(() => {});
    rpc.mockResolvedValue({ error: null, data: { ok: false, motivo: "limite_conversa" } });
    expect(await iniciarMensagem(a)).toEqual({ ok: false, motivo: "erro" });
  });
  it("motivo loja e invalido", async () => {
    vi.stubEnv("PEDIDO_SEGREDO", SEGREDO);
    rpc.mockResolvedValue({ error: null, data: { ok: false, motivo: "loja" } });
    expect(await iniciarMensagem(a)).toEqual({ ok: false, motivo: "loja" });
    rpc.mockResolvedValue({ error: null, data: { ok: false, motivo: "invalido" } });
    expect(await iniciarMensagem(a)).toEqual({ ok: false, motivo: "invalido" });
  });
  it("erro da RPC ou motivo desconhecido vira erro", async () => {
    vi.stubEnv("PEDIDO_SEGREDO", SEGREDO);
    vi.spyOn(console, "error").mockImplementation(() => {});
    rpc.mockResolvedValue({ error: { message: "x" }, data: null });
    expect(await iniciarMensagem(a)).toEqual({ ok: false, motivo: "erro" });
    rpc.mockResolvedValue({ error: null, data: { ok: false, motivo: "novo" } });
    expect(await iniciarMensagem(a)).toEqual({ ok: false, motivo: "erro" });
  });
  it("sem segredo não chama a RPC", async () => {
    vi.stubEnv("PEDIDO_SEGREDO", "");
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await iniciarMensagem(a)).toEqual({ ok: false, motivo: "erro" });
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe("salvarConversa, registrarRecusa e registrarTokens", () => {
  it("salvarConversa e registrarRecusa não lançam com erro da RPC", async () => {
    vi.stubEnv("PEDIDO_SEGREDO", SEGREDO);
    const erro = vi.spyOn(console, "error").mockImplementation(() => {});
    rpc.mockResolvedValue({ error: { message: "x" }, data: null });
    await expect(salvarConversa("c1", [])).resolves.toBeUndefined();
    await expect(registrarRecusa("o1")).resolves.toBeUndefined();
    expect(erro).toHaveBeenCalledTimes(2);
  });
  it("salvarConversa e registrarRecusa mandam os parâmetros", async () => {
    vi.stubEnv("PEDIDO_SEGREDO", SEGREDO);
    rpc.mockResolvedValue({ error: null, data: null });
    await salvarConversa("c1", [{ role: "user", content: "oi" }]);
    expect(rpc).toHaveBeenCalledWith("ia_salvar_conversa", { p_segredo: SEGREDO, p_conversa_id: "c1", p_mensagens: [{ role: "user", content: "oi" }] });
    await registrarRecusa("o1");
    expect(rpc).toHaveBeenCalledWith("ia_registrar_recusa", { p_segredo: SEGREDO, p_origem: "o1" });
  });
  it("registrarTokens manda os campos", async () => {
    vi.stubEnv("PEDIDO_SEGREDO", SEGREDO);
    rpc.mockResolvedValue({ error: null, data: null });
    await registrarTokens("l1", { entrada: 1, cacheEscrita: 2, cacheLeitura: 3, saida: 4 });
    expect(rpc).toHaveBeenCalledWith("ia_registrar_tokens", { p_segredo: SEGREDO, p_loja_id: "l1", p_entrada: 1, p_cache_escrita: 2, p_cache_leitura: 3, p_saida: 4 });
  });
  it("registrarTokens com uso zero não chama a RPC", async () => {
    vi.stubEnv("PEDIDO_SEGREDO", SEGREDO);
    await registrarTokens("l1", USO_ZERO);
    expect(rpc).not.toHaveBeenCalled();
  });
  it("registrarTokens não lança com erro da RPC nem com exceção", async () => {
    vi.stubEnv("PEDIDO_SEGREDO", SEGREDO);
    vi.spyOn(console, "error").mockImplementation(() => {});
    rpc.mockResolvedValue({ error: { message: "x" }, data: null });
    await expect(registrarTokens("l1", { ...USO_ZERO, saida: 1 })).resolves.toBeUndefined();
    rpc.mockRejectedValue(new Error("rede"));
    await expect(registrarTokens("l1", { ...USO_ZERO, saida: 1 })).resolves.toBeUndefined();
  });
});
