// Fronteira de segurança: único ponto que valida o corpo vindo do navegador antes de a rota da assistente usá-lo.
import { idValido } from "@/app/painel/sessao";
import { slugValido } from "@/lib/rotas";

export const MAX_MENSAGEM = 500;
const MAX_ITENS = 60;
const MAX_QUANTIDADE = 20;

export type EntradaAssistente = { slug: string; conversaId: string; mensagem: string; carrinho: Map<string, number> };

export function validarEntrada(x: unknown): EntradaAssistente | null {
  if (typeof x !== "object" || x === null) return null;
  const { slug, conversaId, mensagem, carrinho } = x as Record<string, unknown>;
  if (typeof slug !== "string" || !slugValido(slug) || !idValido(conversaId) || typeof mensagem !== "string") return null;
  const texto = mensagem.trim();
  if (texto.length < 1 || texto.length > MAX_MENSAGEM) return null;
  if (!Array.isArray(carrinho) || carrinho.length > MAX_ITENS) return null;
  const mapa = new Map<string, number>();
  for (const item of carrinho) {
    if (typeof item !== "object" || item === null) return null;
    const { varianteId, quantidade } = item as Record<string, unknown>;
    if (!idValido(varianteId) || typeof quantidade !== "number" || !Number.isInteger(quantidade) || quantidade < 1 || quantidade > MAX_QUANTIDADE) return null;
    mapa.set(varianteId, Math.min(MAX_QUANTIDADE, (mapa.get(varianteId) ?? 0) + quantidade));
  }
  return { slug, conversaId, mensagem: texto, carrinho: mapa };
}
