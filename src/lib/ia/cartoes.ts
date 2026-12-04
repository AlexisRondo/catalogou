import type { CorRevista, ProdutoRevista, VarianteRevista } from "@/lib/vitrine";
import type { ItemCartao } from "./eventos";

// O cartão do chat sai só dos dados da revista, a partir dos IDs que as ferramentas devolveram (nunca do texto da IA).
export type CartaoChat = { produto: ProdutoRevista; cor: CorRevista; variante: VarianteRevista | null; foto: string | null };

export function montarCartao(produtos: ProdutoRevista[], item: ItemCartao): CartaoChat | null {
  const produto = produtos.find((p) => p.id === item.produtoId);
  if (!produto) return null;
  const cor = produto.cores.find((c) => c.id === item.corId) ?? produto.cores[0];
  if (!cor) return null;
  const variante = item.tamanho === null ? null : (cor.variantes.find((v) => v.tamanho === item.tamanho) ?? null);
  return { produto, cor, variante, foto: cor.fotos[0]?.caminho ?? null };
}
