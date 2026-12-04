import { describe, expect, it, vi } from "vitest";
import { transmitir } from "./transmissao";

describe("transmitir", () => {
  it("escreve uma linha JSON por evento e termina com fim", async () => {
    const r = transmitir(async (emitir) => emitir({ tipo: "texto", texto: "oi" }));
    expect(await r.text()).toBe('{"tipo":"texto","texto":"oi"}\n{"tipo":"fim"}\n');
  });

  it("cliente que cancela: emitir não lança e o corpo termina (tokens registrados)", async () => {
    const registrarTokens = vi.fn();
    let liberar!: () => void;
    const aguardar = new Promise<void>((res) => (liberar = res));
    let concluiu: Promise<void> = Promise.resolve();
    const r = transmitir((emitir) => {
      concluiu = (async () => {
        emitir({ tipo: "texto", texto: "a" });
        await aguardar; // a cliente cancela enquanto o provedor ainda gera
        expect(() => emitir({ tipo: "texto", texto: "b" })).not.toThrow();
        expect(() => emitir({ tipo: "aviso", motivo: "erro" })).not.toThrow();
        registrarTokens();
      })();
      return concluiu;
    });
    const leitor = r.body!.getReader();
    await leitor.read();
    await leitor.cancel();
    liberar();
    await concluiu;
    expect(registrarTokens).toHaveBeenCalledOnce();
  });
});
