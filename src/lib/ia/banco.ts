// Fronteira de segurança + serviço externo: único ponto que lê PEDIDO_SEGREDO e chama as RPCs ia_* do banco.
import "server-only";
import { criarClienteAnonimo } from "@/lib/supabase/anonimo";
import type { MensagemModelo, UsoTokens } from "./modelo";

export type Inicio = { ok: true; historico: MensagemModelo[] } | { ok: false; motivo: "loja" | "bloqueado" | "rede" | "loja_limite" | "invalido" | "erro" };

export function segredoServidor(): string | null {
  const segredo = process.env.PEDIDO_SEGREDO;
  if (!segredo || segredo.length < 32) {
    console.error("PEDIDO_SEGREDO ausente ou curto (mínimo 32 caracteres)");
    return null;
  }
  return segredo;
}

const MOTIVOS_LIMITE = { limite_ip: "rede", bloqueado: "bloqueado", limite_loja: "loja_limite" } as const;

export async function iniciarMensagem(a: { lojaId: string; conversaId: string; origem: string }): Promise<Inicio> {
  const segredo = segredoServidor();
  if (!segredo) return { ok: false, motivo: "erro" };
  try {
    const { data, error } = await criarClienteAnonimo().rpc("ia_iniciar_mensagem", {
      p_segredo: segredo,
      p_loja_id: a.lojaId,
      p_conversa_id: a.conversaId,
      p_origem: a.origem,
    });
    if (error || !data) {
      console.error("ia_iniciar_mensagem falhou", error);
      return { ok: false, motivo: "erro" };
    }
    const r = data as { ok: boolean; mensagens?: MensagemModelo[]; motivo?: string };
    if (r.ok) return { ok: true, historico: r.mensagens ?? [] };
    if (r.motivo && Object.hasOwn(MOTIVOS_LIMITE, r.motivo)) return { ok: false, motivo: MOTIVOS_LIMITE[r.motivo as keyof typeof MOTIVOS_LIMITE] };
    if (r.motivo === "loja" || r.motivo === "invalido") return { ok: false, motivo: r.motivo };
    console.error("ia_iniciar_mensagem: motivo desconhecido", r.motivo);
    return { ok: false, motivo: "erro" };
  } catch (e) {
    console.error("ia_iniciar_mensagem lançou", e);
    return { ok: false, motivo: "erro" };
  }
}

// Chamada de escrita que nunca lança: o erro só vai ao log (sem dados da cliente).
async function chamar(nome: "ia_salvar_conversa" | "ia_registrar_recusa" | "ia_registrar_tokens", params: Record<string, unknown>): Promise<void> {
  const segredo = segredoServidor();
  if (!segredo) return;
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await criarClienteAnonimo().rpc(nome, { p_segredo: segredo, ...params } as any);
    if (error) console.error(`${nome} falhou`, error);
  } catch (e) {
    console.error(`${nome} lançou`, e);
  }
}

export function salvarConversa(conversaId: string, historico: MensagemModelo[]): Promise<void> {
  return chamar("ia_salvar_conversa", { p_conversa_id: conversaId, p_mensagens: historico });
}

export function registrarRecusa(origem: string): Promise<void> {
  return chamar("ia_registrar_recusa", { p_origem: origem });
}

export async function registrarTokens(lojaId: string, uso: UsoTokens): Promise<void> {
  if (uso.entrada + uso.cacheEscrita + uso.cacheLeitura + uso.saida === 0) return;
  await chamar("ia_registrar_tokens", {
    p_loja_id: lojaId,
    p_entrada: uso.entrada,
    p_cache_escrita: uso.cacheEscrita,
    p_cache_leitura: uso.cacheLeitura,
    p_saida: uso.saida,
  });
}
