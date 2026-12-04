// Contas do visor da foto inteira (revista.md 6, Fase 13), sem DOM. A imagem ocupa a tela toda (`contain`), com
// transform-origin no canto: `translate(x, y) scale(s)`.

export type Zoom = { s: number; x: number; y: number };

export const ZOOM_MAX = 4;

// s em [1, ZOOM_MAX]. Na foto inteira (s = 1), sem deslocamento; com zoom, a imagem nunca sai da tela deixando borda vazia.
export function limitarZoom(z: Zoom, largura: number, altura: number): Zoom {
  const s = Math.min(ZOOM_MAX, Math.max(1, z.s));
  if (s === 1) return { s: 1, x: 0, y: 0 };
  return {
    s,
    x: Math.min(0, Math.max(largura - largura * s, z.x)),
    y: Math.min(0, Math.max(altura - altura * s, z.y)),
  };
}

// Muda a escala para `s` mantendo o ponto (px, py) da tela parado (pinça, toque duplo e roda do mouse).
export function zoomEm(z: Zoom, px: number, py: number, s: number): Zoom {
  const k = s / z.s;
  return { s, x: px - (px - z.x) * k, y: py - (py - z.y) * k };
}

// Arrastar para baixo, com zoom 1, fecha o visor ao soltar depois de 90px.
export function fechaAoSoltar(dy: number): boolean {
  return dy > 90;
}
