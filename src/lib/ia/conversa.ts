import type { DadosRevista } from "@/lib/vitrine";
import type { EventoAssistente } from "./eventos";
import { FERRAMENTAS, executarFerramenta, type ContextoFerramentas } from "./ferramentas";
import { USO_ZERO, mensagemResultados, somarUso, type MensagemModelo, type Provedor, type UsoTokens } from "./modelo";
import { montarSistema } from "./prompt";

export const MAX_VOLTAS = 5;
export const JANELA_TURNOS = 15;
export const MAX_BYTES_HISTORICO = 200_000;
export const TEXTO_TETO = "Pode me dizer de outro jeito o que você procura?";
export const TEXTO_NO_CARRINHO = "Pronto, já está no seu carrinho. Posso ajudar com mais alguma coisa?";

type Argumentos = {
  provedor: Provedor;
  dados: DadosRevista;
  historico: MensagemModelo[];
  mensagem: string;
  carrinho: Map<string, number>;
  emitir: (e: EventoAssistente) => void;
  registrarRecusa: () => Promise<void>;
};

// Recorta o histórico nos últimos `turnos` turnos (um turno começa num user com content string, para nunca separar tool_use de tool_result)
// e, se ainda passar de MAX_BYTES_HISTORICO, descarta turnos antigos (mantém ao menos um).
export function recortarHistorico(h: MensagemModelo[], turnos = JANELA_TURNOS): MensagemModelo[] {
  const inicios: number[] = [];
  h.forEach((m, i) => {
    if (m.role === "user" && typeof m.content === "string") inicios.push(i);
  });
  let k = Math.max(0, inicios.length - turnos);
  while (inicios.length - k > 1 && new TextEncoder().encode(JSON.stringify(h.slice(inicios[k]))).length > MAX_BYTES_HISTORICO) k++;
  return inicios.length === 0 ? h : h.slice(inicios[k]);
}

// historico null = não gravar a conversa; uso soma toda resposta que o provedor devolveu.
export async function responder(a: Argumentos): Promise<{ historico: MensagemModelo[] | null; uso: UsoTokens }> {
  const turno: MensagemModelo[] = [...recortarHistorico(a.historico), { role: "user", content: a.mensagem }];
  const ctx: ContextoFerramentas = { dados: a.dados, carrinho: a.carrinho };
  let uso = USO_ZERO;
  let recusou = false;
  let falou = false; // já saiu texto em alguma volta anterior
  let noCarrinho = false;
  const recusar = async () => {
    if (recusou) return;
    recusou = true;
    await a.registrarRecusa();
  };

  for (let volta = 1; volta <= MAX_VOLTAS; volta++) {
    let r;
    let inicioDaVolta = true;
    try {
      r = await a.provedor.gerar({
        sistema: montarSistema(a.dados.loja.nome),
        ferramentas: FERRAMENTAS,
        historico: turno,
        aoTexto: (texto) => {
          if (!texto) return;
          const quebra = inicioDaVolta && falou ? "\n" : "";
          inicioDaVolta = false;
          falou = true;
          a.emitir({ tipo: "texto", texto: quebra + texto });
        },
      });
    } catch (e) {
      console.error("assistente: provedor falhou", e);
      if (noCarrinho) {
        // A peça já entrou no carrinho: "tente de novo" faria a cliente pedir duas vezes.
        turno.push({ role: "assistant", content: [{ type: "text", text: TEXTO_NO_CARRINHO }] });
        a.emitir({ tipo: "texto", texto: (falou ? "\n" : "") + TEXTO_NO_CARRINHO });
        break;
      }
      a.emitir({ tipo: "aviso", motivo: "erro" });
      return { historico: null, uso };
    }
    uso = somarUso(uso, r.uso);
    if (r.parada === "recusa") {
      await recusar();
      a.emitir({ tipo: "aviso", motivo: "recusa" });
      return { historico: null, uso };
    }
    if (r.conteudo.length > 0) turno.push({ role: "assistant", content: r.conteudo }); // vazio (só tool_use cortado no limite) daria 400 nos turnos seguintes
    if (r.parada !== "ferramenta" || r.chamadas.length === 0) break;

    if (volta === MAX_VOLTAS) {
      turno.push(mensagemResultados(r.chamadas.map((c) => ({ id: c.id, conteudo: JSON.stringify({ erro: "limite de ferramentas" }), erro: true }))));
      turno.push({ role: "assistant", content: [{ type: "text", text: TEXTO_TETO }] });
      a.emitir({ tipo: "texto", texto: (falou ? "\n" : "") + TEXTO_TETO });
      break;
    }

    const resultados = [];
    for (const c of r.chamadas) {
      const s = executarFerramenta(c.nome, c.entrada, ctx);
      if (s.evento) a.emitir(s.evento);
      if (s.evento?.tipo === "carrinho") noCarrinho = true;
      if (s.recusa) await recusar();
      resultados.push({ id: c.id, conteudo: s.conteudo, erro: s.erro });
    }
    turno.push(mensagemResultados(resultados));
  }
  return { historico: recortarHistorico(turno), uso };
}
