import type { EventoAssistente } from "./eventos";

const CABECALHOS = { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store" };

// Cada evento vira uma linha JSON terminada em \n; o stream sempre termina em { tipo: "fim" }.
// Se a cliente desconecta, emitir vira no-op e nunca lança: o corpo termina normalmente (tokens registrados, conversa salva).
export function transmitir(corpo: (emitir: (e: EventoAssistente) => void) => Promise<void>): Response {
  const codificador = new TextEncoder();
  let fechado = false;
  const stream = new ReadableStream<Uint8Array>({
    async start(controlador) {
      const emitir = (e: EventoAssistente) => {
        if (fechado) return;
        try {
          controlador.enqueue(codificador.encode(JSON.stringify(e) + "\n"));
        } catch {
          fechado = true;
        }
      };
      try {
        await corpo(emitir);
      } catch (e) {
        console.error("assistente: falha no stream", e);
        emitir({ tipo: "aviso", motivo: "erro" });
      }
      emitir({ tipo: "fim" });
      if (!fechado) {
        try {
          controlador.close();
        } catch {
          fechado = true;
        }
      }
    },
    cancel() {
      fechado = true;
    },
  });
  return new Response(stream, { status: 200, headers: CABECALHOS });
}
