// Eventos NDJSON entre a rota da assistente e o chat (cliente e servidor).
export type ItemCartao = { produtoId: string; corId: string | null; tamanho: string | null };
export type MotivoAviso = "limite" | "rede" | "recusa" | "erro" | "indisponivel";
export type EventoAssistente =
  | { tipo: "texto"; texto: string }
  | { tipo: "produtos"; itens: ItemCartao[] }
  | { tipo: "carrinho"; varianteId: string; produtoId: string; corId: string; quantidade: number }
  | { tipo: "aviso"; motivo: MotivoAviso }
  | { tipo: "fim" };

export const TEXTOS_AVISO: Record<MotivoAviso, string> = {
  limite: "Chegamos ao limite de conversa por hoje. Você pode continuar pela revista ou falar com a loja no WhatsApp.",
  rede: "Muitas mensagens em pouco tempo. Tente de novo daqui a pouco, ou continue pela revista.",
  recusa: "Não consigo ajudar com isso. Que tal olhar a revista ou falar com a loja pelo WhatsApp?",
  erro: "Não consegui responder agora. Tente de novo em instantes.",
  indisponivel: "A assistente não está disponível agora. Você pode continuar pela revista ou falar com a loja no WhatsApp.",
};

const TIPOS = new Set(["texto", "produtos", "carrinho", "aviso", "fim"]);

export function criarLeitorEventos(): (pedaco: string) => EventoAssistente[] {
  let resto = "";
  return (pedaco) => {
    resto += pedaco;
    const linhas = resto.split("\n");
    resto = linhas.pop() ?? "";
    const eventos: EventoAssistente[] = [];
    for (const linha of linhas) {
      if (!linha.trim()) continue;
      try {
        const e: unknown = JSON.parse(linha);
        if (typeof e === "object" && e !== null && TIPOS.has((e as { tipo?: string }).tipo ?? "")) eventos.push(e as EventoAssistente);
      } catch {
        // linha que não é JSON: ignorada
      }
    }
    return eventos;
  };
}
