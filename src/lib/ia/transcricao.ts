// Fronteira de entrada: a conversa guardada no sessionStorage é controlada pela usuária; tudo passa por lerTranscricao.
import { TEXTOS_AVISO, type ItemCartao, type MotivoAviso } from "./eventos";

export type FalaChat = { autor: "cliente" | "assistente"; texto: string; cartoes?: ItemCartao[]; aviso?: MotivoAviso };
export type Transcricao = { conversaId: string; falas: FalaChat[] };

export const MAX_FALAS = 80;
export const MAX_TEXTO = 4000;
const MAX_ID = 64;
const AVISOS = new Set<string>(Object.keys(TEXTOS_AVISO));

// crypto.randomUUID só existe em contexto seguro (https/localhost); fora dele, UUID v4 via getRandomValues.
export function novoUuid(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export const chaveTranscricao = (lojaId: string) => `assistente:${lojaId}`;

const ehId = (x: unknown): x is string => typeof x === "string" && x.length > 0 && x.length <= MAX_ID;
const ehIdOuNulo = (x: unknown) => x === null || ehId(x);

// Também usada pelo chat para conferir os itens do evento "produtos".
export function ehItemCartao(x: unknown): x is ItemCartao {
  if (typeof x !== "object" || x === null) return false;
  const { produtoId, corId, tamanho } = x as Record<string, unknown>;
  return ehId(produtoId) && ehIdOuNulo(corId) && ehIdOuNulo(tamanho);
}

function lerFala(x: unknown): FalaChat | null {
  if (typeof x !== "object" || x === null) return null;
  const { autor, texto, cartoes, aviso } = x as Record<string, unknown>;
  if (autor !== "cliente" && autor !== "assistente") return null;
  if (typeof texto !== "string" || texto.length > MAX_TEXTO) return null;
  const fala: FalaChat = { autor, texto };
  if (cartoes !== undefined) {
    if (!Array.isArray(cartoes) || !cartoes.every(ehItemCartao)) return null;
    fala.cartoes = cartoes.map(({ produtoId, corId, tamanho }) => ({ produtoId, corId, tamanho }));
  }
  if (aviso !== undefined) {
    if (typeof aviso !== "string" || !AVISOS.has(aviso)) return null;
    fala.aviso = aviso as MotivoAviso;
  }
  return fala;
}

export function lerTranscricao(texto: string | null, novoId: () => string): Transcricao {
  const nova = (): Transcricao => ({ conversaId: novoId(), falas: [] });
  if (!texto) return nova();
  let bruto: unknown;
  try {
    bruto = JSON.parse(texto);
  } catch {
    return nova();
  }
  if (typeof bruto !== "object" || bruto === null) return nova();
  const { conversaId, falas } = bruto as Record<string, unknown>;
  if (!ehId(conversaId) || !Array.isArray(falas) || falas.length > MAX_FALAS) return nova();
  const lidas: FalaChat[] = [];
  for (const f of falas) {
    const fala = lerFala(f);
    if (!fala) return nova();
    lidas.push(fala);
  }
  // Limite e indisponível fecham o campo; guardados, fechariam para sempre. Ao recarregar, o servidor diz se ainda valem.
  if (lidas.some((f) => f.aviso === "limite" || f.aviso === "indisponivel")) return nova();
  return { conversaId, falas: lidas };
}
