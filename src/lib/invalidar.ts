// Serviço externo (cache do Next): único ponto que sabe os nomes das tags da vitrine.
// updateTag (e não revalidateTag): expira na hora e a próxima leitura espera o dado novo (read-your-own-writes),
// sem servir estoque velho à cliente. Só funciona dentro de Server Actions, que é onde é chamado.
import { updateTag } from "next/cache";

export function invalidarVitrine(lojaId: string, ...slugs: (string | null | undefined)[]) {
  updateTag(`vitrine:${lojaId}`);
  for (const slug of new Set(slugs)) if (slug) updateTag(`vitrine-slug:${slug}`);
}
