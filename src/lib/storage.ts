// Serviço externo: único ponto que fala com o Storage (bucket público "fotos").
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./supabase/tipos";
import { criarClienteNavegador } from "./supabase/navegador";
import { BUCKET, caminhoVersao, urlPublica } from "./fotos-url";

// A revista (cliente) importa só ./fotos-url, para não levar o cliente do Supabase junto no JS da primeira carga.
export { caminhoVersao, urlPublica };

export function caminhosDaFoto(caminho: string): string[] {
  return [caminho, caminhoVersao(caminho, 800), caminhoVersao(caminho, 160)];
}

// Navegador: envia o blob (já comprimido: WebP ou JPEG) sem sobrescrever.
export async function enviarImagem(blob: Blob, caminho: string): Promise<void> {
  const { error } = await criarClienteNavegador().storage.from(BUCKET).upload(caminho, blob, {
    contentType: blob.type,
    cacheControl: "31536000",
    upsert: false,
  });
  if (error) throw new Error("Não foi possível enviar a foto. Tente novamente.");
}

// Navegador: remove objetos já enviados (limpeza em caso de falha; erros são ignorados).
export async function apagarDoNavegador(caminhos: string[]): Promise<void> {
  await criarClienteNavegador().storage.from(BUCKET).remove(caminhos).catch(() => undefined);
}

// Navegador: sobe os 3 arquivos da foto; se qualquer um falhar, apaga os que subiram.
export async function enviarFoto(versoes: { principal: Blob; m800: Blob; m160: Blob }, caminho: string): Promise<void> {
  const [c1200, c800, c160] = caminhosDaFoto(caminho);
  const resultados = await Promise.allSettled([
    enviarImagem(versoes.principal, c1200),
    enviarImagem(versoes.m800, c800),
    enviarImagem(versoes.m160, c160),
  ]);
  const falha = resultados.find((r) => r.status === "rejected");
  if (falha) {
    await apagarDoNavegador([c1200, c800, c160]);
    throw falha.reason;
  }
}

// Servidor: apaga objetos com o cliente da sessão da dona (recebido por parâmetro para que este módulo,
// também usado no navegador, não importe next/headers).
export async function apagarImagens(supabase: SupabaseClient<Database>, caminhos: string[]): Promise<void> {
  if (!caminhos.length) return;
  const { error } = await supabase.storage.from(BUCKET).remove(caminhos);
  if (error) throw new Error(`Falha ao apagar imagens do Storage: ${error.message}`);
}
