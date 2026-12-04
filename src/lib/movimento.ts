// Lógica pura de arraste com limiar de distância e velocidade (sem DOM). Hoje: a alça da folha do carrinho.

// Fração da largura já arrastada (0 a 1), sem sinal.
export function progressoArraste(dx: number, largura: number): number {
  if (largura <= 0) return 0;
  return Math.min(Math.abs(dx) / largura, 1);
}

// Completa se passou de 35% da largura ou de 0,5 px/ms.
export function deveCompletar(progresso: number, velocidade: number): boolean {
  return progresso > 0.35 || velocidade > 0.5;
}

// Decisão ao soltar. `velocidade` é assinada (px/ms, positiva = para a direita) e só conta se for no mesmo sentido do arraste:
// arrastar para a esquerda e dar um flick para a direita cancela, não vira.
export function completaAoSoltar(dx: number, largura: number, velocidade: number): boolean {
  const mesmoSentido = Math.sign(dx) === Math.sign(velocidade) ? Math.abs(velocidade) : 0;
  return deveCompletar(progressoArraste(dx, largura), mesmoSentido);
}
