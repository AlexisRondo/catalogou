// Geometria pura do "Ajustar foto" (sempre 4:5). Tudo em pixels da foto original.
export type Retangulo = { x: number; y: number; largura: number; altura: number };
export type Ajuste = { modo: "recortar"; recorte: Retangulo } | { modo: "inteira" };

const PROPORCAO = 4 / 5;

// Tolerância absoluta de ±0,01 na proporção largura/altura (0,8), não 1% relativo: 800×1012 (0,7905) ainda conta como 4:5,
// 800×1013 (0,7897) já não.
export function ehQuatroPorCinco(largura: number, altura: number): boolean {
  return Math.abs(largura / altura - PROPORCAO) <= 0.01;
}

export function molduraInicial(largura: number, altura: number): Retangulo {
  const l = Math.min(largura, altura * PROPORCAO);
  const a = Math.min(l / PROPORCAO, altura); // l / 0,8 pode passar da altura por arredondamento
  return { x: (largura - l) / 2, y: (altura - a) / 2, largura: l, altura: a };
}

export function moverMoldura(m: Retangulo, dx: number, dy: number, largura: number, altura: number): Retangulo {
  return {
    ...m,
    x: Math.min(Math.max(0, m.x + dx), largura - m.largura),
    y: Math.min(Math.max(0, m.y + dy), altura - m.altura),
  };
}

// Menor tela 4:5 que contém a foto toda; a foto fica centrada.
export function encaixeInteira(largura: number, altura: number): { tela: { largura: number; altura: number }; foto: Retangulo } {
  const tl = Math.max(largura, altura * PROPORCAO);
  const ta = tl / PROPORCAO;
  return {
    tela: { largura: tl, altura: ta },
    foto: { x: (tl - largura) / 2, y: (ta - altura) / 2, largura, altura },
  };
}
