// Lógica pura de navegação da revista (sem DOM): endereço ?p=, gestos e montagem dos spreads do desktop.

// ?p= é o número da página (1 a N), como a cliente lê no rodapé. Qualquer coisa inválida volta para a capa.
export function indicePorParam(p: string | null, total: number): number {
  if (!p || !/^\d+$/.test(p) || total < 1) return 0;
  return Math.min(Math.max(Number(p) - 1, 0), total - 1);
}

export function paramPorIndice(i: number): string {
  return String(i + 1);
}

// revista.md 3: decidido no fim do gesto. Vira com mais de 40px e mais andado para o lado que para cima ou para baixo
// (|dx| > |dy|; ajuste de 2026-12-02: o polegar em arco sobe bastante e não virava com 1,7 × |dy|).
// +1 = avançar (deslizou para a esquerda); -1 = voltar; 0 = não vira.
export function decidirDeslize(dx: number, dy: number): -1 | 0 | 1 {
  const ax = Math.abs(dx);
  if (ax <= 40 || ax <= Math.abs(dy)) return 0;
  return dx < 0 ? 1 : -1;
}

// Ajuste de 2026-12-02: o toque decide no começo, depois de andar 6px, se é de virar ou de rolar, e nunca faz os dois.
// Até 60° de inclinação (|dy| ≤ 1,7 × |dx|) é virar: a revista segura a rolagem. Mais em pé que isso é rolar.
// null = ainda não andou o bastante.
export function decidirInicioDoToque(dx: number, dy: number): "virar" | "rolar" | null {
  if (Math.hypot(dx, dy) < 6) return null;
  return Math.abs(dy) <= 1.7 * Math.abs(dx) ? "virar" : "rolar";
}

// Spread do desktop: índices das páginas. `cartaoProxima`: a direita, que ficaria vazia ao lado da final, mostra o cartão "Próxima revista".
export type Spread = { esq: number | null; dir: number | null; cartaoProxima: boolean };

// revista.md 1.2 e 2: a capa fica sozinha à direita e o resto vai em pares; a final cai à esquerda quando o índice dela é ímpar.
export function montarSpreads(total: number, temProxima: boolean): Spread[] {
  const spreads: Spread[] = [{ esq: null, dir: 0, cartaoProxima: false }];
  for (let i = 1; i < total; i += 2) {
    const dir = i + 1 < total ? i + 1 : null;
    spreads.push({ esq: i, dir, cartaoProxima: dir === null && temProxima });
  }
  return spreads;
}

// revista.md 1.2: o cartão fica dentro da própria final no celular e no PC quando ela cai à direita (índice par).
export function cartaoDentroDaFinal(total: number, desktop: boolean, temProxima: boolean): boolean {
  return temProxima && (!desktop || (total - 1) % 2 === 0);
}
