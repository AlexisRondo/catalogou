import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import type { ChamadaFerramenta, Provedor, RespostaModelo, UsoTokens } from "./modelo";
import { provedorSimulado } from "./simulado";

// Serviço externo: único ponto que fala com a API do Claude.
export const MODELO = "claude-haiku-5-5";

export function mapearParada(stop: string | null): RespostaModelo["parada"] {
  switch (stop) {
    case "tool_use":
      return "ferramenta";
    case "refusal":
      return "recusa";
    case "max_tokens":
      return "limite";
    default:
      return "fim";
  }
}

type UsoApi = { input_tokens?: number | null; cache_creation_input_tokens?: number | null; cache_read_input_tokens?: number | null; output_tokens?: number | null };

export function lerUso(u: UsoApi): UsoTokens {
  return {
    entrada: u.input_tokens ?? 0,
    cacheEscrita: u.cache_creation_input_tokens ?? 0,
    cacheLeitura: u.cache_read_input_tokens ?? 0,
    saida: u.output_tokens ?? 0,
  };
}

// Resposta cortada por max_tokens ou recusa: um tool_use incompleto nunca pode ir ao histórico sem tool_result (o turno seguinte daria 400).
export function conteudoParaHistorico(conteudo: unknown[], parada: RespostaModelo["parada"]): unknown[] {
  if (parada !== "limite" && parada !== "recusa") return conteudo;
  return conteudo.filter((b) => (b as { type?: string }).type !== "tool_use");
}

function criarProvedorClaude(): Provedor {
  if (!process.env.ANTHROPIC_API_KEY) throw new Error("ANTHROPIC_API_KEY ausente");
  const client = new Anthropic({ maxRetries: 1, timeout: 30_000 });
  return {
    async gerar({ sistema, ferramentas, historico, aoTexto }) {
      const stream = client.messages.stream({
        model: MODELO,
        max_tokens: 1500,
        system: sistema,
        tools: ferramentas.map((f) => ({
          name: f.nome,
          description: f.descricao,
          input_schema: f.esquema as Anthropic.Tool.InputSchema,
          eager_input_streaming: true,
        })),
        messages: historico as Anthropic.MessageParam[],
        output_config: { effort: "low" },
        cache_control: { type: "ephemeral" },
      });
      stream.on("text", aoTexto);
      const message = await stream.finalMessage();
      const parada = mapearParada(message.stop_reason);
      const chamadas: ChamadaFerramenta[] =
        parada === "limite" || parada === "recusa" ? [] : message.content.flatMap((b) => (b.type === "tool_use" ? [{ id: b.id, nome: b.name, entrada: b.input }] : []));
      return { conteudo: conteudoParaHistorico(message.content, parada), chamadas, parada, uso: lerUso(message.usage) };
    },
  };
}

export function obterProvedor(): Provedor {
  if (process.env.IA_PROVEDOR === "simulado") {
    if (process.env.VERCEL_ENV === "production") throw new Error("A assistente simulada não pode rodar em produção");
    return provedorSimulado;
  }
  return criarProvedorClaude();
}
