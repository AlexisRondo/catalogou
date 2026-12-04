import { describe, expect, it } from "vitest";
import { TEXTOS_AVISO, criarLeitorEventos } from "./eventos";

describe("criarLeitorEventos", () => {
  it("junta linhas partidas entre pedaços", () => {
    const ler = criarLeitorEventos();
    expect(ler('{"tipo":"te')).toEqual([]);
    expect(ler('xto","texto":"oi"}\n{"tipo":"fim"}\n')).toEqual([{ tipo: "texto", texto: "oi" }, { tipo: "fim" }]);
  });

  it("ignora linha que não é JSON, tipo desconhecido e linha vazia", () => {
    const ler = criarLeitorEventos();
    expect(ler('lixo\n{"tipo":"zzz"}\n\n   \n{"tipo":"fim"}\n')).toEqual([{ tipo: "fim" }]);
  });

  it("textos fixos do aviso", () => {
    expect(TEXTOS_AVISO.limite).toBe("Chegamos ao limite de conversa por hoje. Você pode continuar pela revista ou falar com a loja no WhatsApp.");
    expect(TEXTOS_AVISO.rede).toBe("Muitas mensagens em pouco tempo. Tente de novo daqui a pouco, ou continue pela revista.");
    expect(TEXTOS_AVISO.recusa).toBe("Não consigo ajudar com isso. Que tal olhar a revista ou falar com a loja pelo WhatsApp?");
    expect(TEXTOS_AVISO.erro).toBe("Não consegui responder agora. Tente de novo em instantes.");
    expect(TEXTOS_AVISO.indisponivel).toBe("A assistente não está disponível agora. Você pode continuar pela revista ou falar com a loja no WhatsApp.");
  });
});
