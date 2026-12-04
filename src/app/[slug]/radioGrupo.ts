import type { KeyboardEvent } from "react";

// Padrão de teclado do grupo de rádio (WAI-ARIA): setas movem a seleção dentro do grupo, com volta ao início/fim.
// Usado por SeletorCor (as setas ← → não viram a página: o evento é consumido aqui).
export function teclaDoGrupo(e: KeyboardEvent<HTMLElement>) {
  const passo = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
  if (!passo) return;
  const botoes = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>("[role=radio]"));
  const atual = botoes.indexOf(document.activeElement as HTMLButtonElement);
  if (atual < 0) return;
  e.preventDefault();
  const prox = botoes[(atual + passo + botoes.length) % botoes.length];
  prox.focus();
  prox.click();
}
