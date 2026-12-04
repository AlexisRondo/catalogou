// Endereços das fotos no bucket público "fotos". Arquivo à parte (sem cliente Supabase) para a revista pesar menos no celular:
// quem só monta URLs não precisa baixar o cliente do Storage. storage.ts reexporta estas funções.
export const BUCKET = "fotos";

// Função pura (sem criar cliente por imagem): mesma URL que o getPublicUrl do Supabase devolve.
export function urlPublica(caminho: string): string {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL!.replace(/\/+$/, "");
  return `${base}/storage/v1/object/public/${BUCKET}/${caminho.split("/").map(encodeURIComponent).join("/")}`;
}

// Cada foto tem 3 objetos na mesma pasta: <uuid>.<ext> (1200), <uuid>-800.<ext> e <uuid>-160.<ext>.
export function caminhoVersao(caminho: string, largura: 800 | 160): string {
  return caminho.replace(/(\.[^./]+)$/, `-${largura}$1`);
}

