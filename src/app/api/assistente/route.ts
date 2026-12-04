import { headers } from "next/headers";
import { iniciarMensagem, type Inicio, registrarRecusa, registrarTokens, salvarConversa, segredoServidor } from "@/lib/ia/banco";
import type { MotivoAviso } from "@/lib/ia/eventos";
import { responder } from "@/lib/ia/conversa";
import { validarEntrada } from "@/lib/ia/entrada";
import { USO_ZERO } from "@/lib/ia/modelo";
import { obterProvedor } from "@/lib/ia/provedor";
import { transmitir } from "@/lib/ia/transmissao";
import { origemDoPedido } from "@/lib/pedido-servidor";
import { carregarRevista } from "@/lib/vitrine";

const json = (corpo: unknown, status: number) => Response.json(corpo, { status, headers: { "cache-control": "no-store" } });

export const maxDuration = 60;

// Record completo: um motivo novo em Inicio sem aviso aqui não compila.
const AVISO_DO_INICIO: Record<Extract<Inicio, { ok: false }>["motivo"], MotivoAviso> = {
  bloqueado: "limite", rede: "rede", loja: "indisponivel", loja_limite: "indisponivel", invalido: "erro", erro: "erro",
};

export async function POST(req: Request): Promise<Response> {
  let corpo: unknown;
  try {
    corpo = await req.json();
  } catch {
    return json({ erro: "invalido" }, 400);
  }
  const entrada = validarEntrada(corpo);
  if (!entrada) return json({ erro: "invalido" }, 400);

  const dados = await carregarRevista(entrada.slug);
  if (!dados || !dados.loja.assistente_ligada) return json({ erro: "indisponivel" }, 404);

  return transmitir(async (emitir) => {
    const segredo = segredoServidor();
    if (!segredo) {
      emitir({ tipo: "aviso", motivo: "erro" });
      return;
    }
    const origem = origemDoPedido(await headers(), segredo);
    const inicio = await iniciarMensagem({ lojaId: dados.loja.id, conversaId: entrada.conversaId, origem });
    if (!inicio.ok) {
      emitir({ tipo: "aviso", motivo: AVISO_DO_INICIO[inicio.motivo] });
      return;
    }
    let uso = USO_ZERO;
    try {
      const r = await responder({
        provedor: obterProvedor(),
        dados,
        historico: inicio.historico,
        mensagem: entrada.mensagem,
        carrinho: entrada.carrinho,
        emitir,
        registrarRecusa: () => registrarRecusa(origem),
      });
      uso = r.uso;
      if (r.historico) await salvarConversa(entrada.conversaId, r.historico);
    } finally {
      await registrarTokens(dados.loja.id, uso);
    }
  });
}
