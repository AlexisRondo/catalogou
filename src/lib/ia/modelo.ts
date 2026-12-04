// Serviço externo: formato neutro entre o laço da assistente e o provedor de IA (sem `server-only`, só tipos e helpers puros).
export type MensagemModelo = { role: "user" | "assistant"; content: string | unknown[] };
export type DefinicaoFerramenta = { nome: string; descricao: string; esquema: Record<string, unknown> };
export type ChamadaFerramenta = { id: string; nome: string; entrada: unknown };
export type UsoTokens = { entrada: number; cacheEscrita: number; cacheLeitura: number; saida: number };

export const USO_ZERO: UsoTokens = { entrada: 0, cacheEscrita: 0, cacheLeitura: 0, saida: 0 };

export function somarUso(a: UsoTokens, b: UsoTokens): UsoTokens {
  return {
    entrada: a.entrada + b.entrada,
    cacheEscrita: a.cacheEscrita + b.cacheEscrita,
    cacheLeitura: a.cacheLeitura + b.cacheLeitura,
    saida: a.saida + b.saida,
  };
}

export type RespostaModelo = {
  conteudo: unknown[];
  chamadas: ChamadaFerramenta[];
  parada: "fim" | "ferramenta" | "recusa" | "limite";
  uso: UsoTokens;
};

export interface Provedor {
  gerar(p: {
    sistema: string;
    ferramentas: DefinicaoFerramenta[];
    historico: MensagemModelo[];
    aoTexto: (t: string) => void;
  }): Promise<RespostaModelo>;
}

export function mensagemResultados(r: { id: string; conteudo: string; erro?: boolean }[]): MensagemModelo {
  return {
    role: "user",
    content: r.map((x) => ({
      type: "tool_result",
      tool_use_id: x.id,
      content: x.conteudo,
      ...(x.erro ? { is_error: true } : {}),
    })),
  };
}
