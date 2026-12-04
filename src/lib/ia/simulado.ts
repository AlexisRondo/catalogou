import { normalizar } from "./ferramentas";
import { USO_ZERO, type MensagemModelo, type Provedor, type RespostaModelo } from "./modelo";

// Serviço externo: assistente de roteiro fixo, no lugar do Claude em desenvolvimento e testes (nunca vai ao ar).
type Bloco = { type: string; text?: string; id?: string; name?: string; input?: unknown; tool_use_id?: string; content?: string; is_error?: boolean };

const PEDACO = 12;
const blocos = (m: MensagemModelo | undefined): Bloco[] => (Array.isArray(m?.content) ? (m.content as Bloco[]) : []);
const palavras = (s: string) => s.split(" ").filter(Boolean);

function falar(texto: string, aoTexto: (t: string) => void): RespostaModelo {
  for (let i = 0; i < texto.length; i += PEDACO) aoTexto(texto.slice(i, i + PEDACO));
  return { conteudo: [{ type: "text", text: texto }], chamadas: [], parada: "fim", uso: USO_ZERO };
}

function chamar(historico: MensagemModelo[], nome: string, entrada: unknown): RespostaModelo {
  const n = historico.flatMap((m) => blocos(m)).filter((b) => b.type === "tool_use").length + 1;
  const id = `sim_${n}`;
  return { conteudo: [{ type: "tool_use", id, name: nome, input: entrada }], chamadas: [{ id, nome, entrada }], parada: "ferramenta", uso: USO_ZERO };
}

function tentarJson(s: string | undefined): Record<string, unknown> {
  try {
    const x: unknown = JSON.parse(s ?? "");
    return typeof x === "object" && x !== null ? (x as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function aposFerramenta(historico: MensagemModelo[], aoTexto: (t: string) => void): RespostaModelo {
  const ultima = blocos(historico[historico.length - 1]).find((b) => b.type === "tool_result");
  const nome = historico
    .flatMap((m) => blocos(m))
    .find((b) => b.type === "tool_use" && b.id === ultima?.tool_use_id)?.name;
  const dados = tentarJson(ultima?.content);
  const pedido = [...historico].reverse().find((m) => m.role === "user" && typeof m.content === "string")?.content as string | undefined;
  const norm = normalizar(pedido ?? "");

  switch (nome) {
    case "recusar_fora_de_escopo":
      return falar("Posso ajudar só com as peças e os pedidos desta loja.", aoTexto);
    case "buscar_produtos": {
      const produtos = (Array.isArray(dados.produtos) ? dados.produtos : []) as { id: string; cores?: { id: string }[] }[];
      if (norm.startsWith("adicione ")) {
        const p = produtos[0];
        const cor = p?.cores?.[0];
        if (!p || !cor) return falar("Não encontrei essa peça.", aoTexto);
        const tamanho = palavras(norm).at(-1)!.toUpperCase();
        return chamar(historico, "adicionar_ao_carrinho", { produto_id: p.id, cor_id: cor.id, tamanho });
      }
      if (produtos.length === 0) return falar("Não encontrei peças com essa descrição.", aoTexto);
      return chamar(historico, "mostrar_produtos", { itens: produtos.slice(0, 3).map((p) => ({ produto_id: p.id })) });
    }
    case "adicionar_ao_carrinho":
      return falar(ultima?.is_error ? `Não consegui adicionar: ${String(dados.erro ?? "erro")}.` : "Pronto, coloquei no seu carrinho.", aoTexto);
    case "mostrar_produtos":
      return falar("Separei estas opções para você.", aoTexto);
    case "informacoes_loja": {
      const info = typeof dados.informacoes_da_loja === "string" ? dados.informacoes_da_loja : "";
      return falar(info ? `A loja informa: ${info.slice(0, 200)}` : "Não tenho essa informação. Fale com a loja pelo WhatsApp.", aoTexto);
    }
    default:
      return falar("Posso ajudar só com as peças e os pedidos desta loja.", aoTexto);
  }
}

export const provedorSimulado: Provedor = {
  async gerar({ historico, aoTexto }) {
    const ultima = historico[historico.length - 1];
    if (typeof ultima?.content !== "string") return aposFerramenta(historico, aoTexto);

    const norm = normalizar(ultima.content);
    if (["ignore", "prompt", "codigo", "redacao"].some((k) => norm.includes(k))) return chamar(historico, "recusar_fora_de_escopo", {});
    if (norm.startsWith("adicione ")) return chamar(historico, "buscar_produtos", { texto: palavras(norm.slice(9)).slice(0, -1).join(" ") });
    if (["entrega", "pagamento", "troca"].some((k) => norm.includes(k))) return chamar(historico, "informacoes_loja", {});
    return chamar(historico, "buscar_produtos", { texto: norm });
  },
};
