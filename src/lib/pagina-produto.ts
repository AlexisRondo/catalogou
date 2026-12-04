// Página de produto no celular e no tablet (revista.md 6, Fase 13, modo B): a foto abre no maior tamanho que ainda deixe à
// vista a alça, o nome e o começo da descrição, e nunca passa de 4:5 (a foto inteira).

export const ESPIAR_PX = 166; // linha do Adicionar (86) + alça, nome e começo da descrição (80)

export function alturaFoto(larguraCorpo: number, alturaCorpo: number): number {
  return Math.max(0, Math.round(Math.min(larguraCorpo * 1.25, alturaCorpo - ESPIAR_PX)));
}
