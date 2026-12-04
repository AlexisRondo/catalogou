import { encaixeInteira, type Ajuste } from "./ajuste-foto";

// Fotos leves para 4G (regra de negócio fixa): reduz no navegador e envia WebP.
export const MENSAGEM_FORMATO = "Esse formato de foto não é suportado. Envie em JPG ou PNG.";

export const MENSAGEM_NAVEGADOR = "Seu navegador não conseguiu preparar a foto. Atualize o navegador ou tente outro.";

// Extensão do arquivo no Storage conforme o tipo que o navegador conseguiu gerar.
export function extensaoDaImagem(tipo: string): "webp" | "jpg" | null {
  if (tipo === "image/webp") return "webp";
  if (tipo === "image/jpeg") return "jpg";
  return null;
}

export function dimensoesAlvo(largura: number, altura: number, ladoMax: number): { largura: number; altura: number } {
  const escala = Math.min(1, ladoMax / Math.max(largura, altura));
  return {
    largura: Math.max(1, Math.round(largura * escala)),
    altura: Math.max(1, Math.round(altura * escala)),
  };
}

async function decodificar(arquivo: File): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(arquivo, { imageOrientation: "from-image" });
  } catch {
    throw new Error(MENSAGEM_FORMATO);
  }
}

// Recorte central quando quadrada; senão, a imagem inteira.
function desenhar(bitmap: ImageBitmap, ladoMax: number, quadrada: boolean): HTMLCanvasElement {
  const lado = Math.min(bitmap.width, bitmap.height);
  const origem = quadrada
    ? { x: (bitmap.width - lado) / 2, y: (bitmap.height - lado) / 2, l: lado, a: lado }
    : { x: 0, y: 0, l: bitmap.width, a: bitmap.height };
  const alvo = dimensoesAlvo(origem.l, origem.a, ladoMax);
  const canvas = document.createElement("canvas");
  canvas.width = alvo.largura;
  canvas.height = alvo.altura;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error(MENSAGEM_NAVEGADOR);
  ctx.drawImage(bitmap, origem.x, origem.y, origem.l, origem.a, 0, 0, alvo.largura, alvo.altura);
  return canvas;
}

// Navegadores sem codificador WebP devolvem PNG; `tipo` só vale se o blob saiu nesse tipo.
async function codificar(canvas: HTMLCanvasElement, tipo: "image/webp" | "image/jpeg"): Promise<Blob | null> {
  const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, tipo, tipo === "image/webp" ? 0.8 : 0.82));
  return blob?.type === tipo ? blob : null;
}

export async function comprimirImagem(arquivo: File, ladoMax: number, quadrada = false): Promise<Blob> {
  const bitmap = await decodificar(arquivo);
  try {
    const canvas = desenhar(bitmap, ladoMax, quadrada);
    const blob = (await codificar(canvas, "image/webp")) ?? (await codificar(canvas, "image/jpeg"));
    if (!blob) throw new Error(MENSAGEM_NAVEGADOR);
    return blob;
  } finally {
    bitmap.close();
  }
}

// Mede a foto já com a orientação do EXIF aplicada (a mesma que gerarVersoes usa).
export async function medirFoto(arquivo: File): Promise<{ largura: number; altura: number }> {
  const bitmap = await decodificar(arquivo);
  const medidas = { largura: bitmap.width, altura: bitmap.height };
  bitmap.close();
  return medidas;
}

// Fundo da "Foto inteira": a foto em cobertura num canvas de 24 px de largura, ampliado com suavização (desfoque barato).
function desenharFundo(ctx: CanvasRenderingContext2D, bitmap: ImageBitmap, largura: number, altura: number) {
  const pequeno = document.createElement("canvas");
  pequeno.width = 24;
  pequeno.height = 30;
  const p = pequeno.getContext("2d");
  if (!p) throw new Error(MENSAGEM_NAVEGADOR);
  const escala = Math.max(24 / bitmap.width, 30 / bitmap.height);
  p.drawImage(bitmap, (24 - bitmap.width * escala) / 2, (30 - bitmap.height * escala) / 2, bitmap.width * escala, bitmap.height * escala);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(pequeno, 0, 0, largura, altura);
}

// Sempre 4:5: o recorte escolhido, ou a foto inteira centrada sobre o fundo desfocado. Nunca amplia.
function desenharAjustado(bitmap: ImageBitmap, ajuste: Ajuste, ladoMax: number): HTMLCanvasElement {
  const origem = ajuste.modo === "recortar" ? ajuste.recorte : encaixeInteira(bitmap.width, bitmap.height).tela;
  const alvo = dimensoesAlvo(origem.largura, origem.altura, ladoMax);
  const canvas = document.createElement("canvas");
  canvas.width = alvo.largura;
  canvas.height = alvo.altura;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error(MENSAGEM_NAVEGADOR);
  ctx.imageSmoothingQuality = "high";
  if (ajuste.modo === "recortar") {
    const r = ajuste.recorte;
    ctx.drawImage(bitmap, r.x, r.y, r.largura, r.altura, 0, 0, alvo.largura, alvo.altura);
  } else {
    desenharFundo(ctx, bitmap, alvo.largura, alvo.altura);
    const { tela, foto } = encaixeInteira(bitmap.width, bitmap.height);
    const k = alvo.largura / tela.largura;
    ctx.drawImage(bitmap, foto.x * k, foto.y * k, foto.largura * k, foto.altura * k);
  }
  return canvas;
}

// Decodifica uma vez e gera as 3 versões 4:5 da foto (960×1200, 640×800, 128×160). Os nomes no Storage
// seguem 1200/800/160 (a altura). As três saem no mesmo formato (WebP; se algum codificador falhar, as três em JPEG)
// porque compartilham a extensão no Storage.
export async function gerarVersoes(arquivo: File, ajuste: Ajuste): Promise<{ principal: Blob; m800: Blob; m160: Blob }> {
  const bitmap = await decodificar(arquivo);
  try {
    const canvases = [1200, 800, 160].map((lado) => desenharAjustado(bitmap, ajuste, lado));
    for (const tipo of ["image/webp", "image/jpeg"] as const) {
      const blobs = await Promise.all(canvases.map((c) => codificar(c, tipo)));
      if (blobs.every((b): b is Blob => b !== null)) return { principal: blobs[0], m800: blobs[1], m160: blobs[2] };
    }
    throw new Error(MENSAGEM_NAVEGADOR);
  } finally {
    bitmap.close();
  }
}
