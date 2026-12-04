import type { DadosRevista, ProdutoRevista, VarianteRevista } from "@/lib/vitrine";

export const v = (id: string, tamanho: string, status: VarianteRevista["status"], quantidade: number | null = null): VarianteRevista =>
  ({ id, tamanho, status, quantidade, ordem: 0 });
export const cor = (id: string, nome: string, variantes: VarianteRevista[]) => ({ id, nome, hex: "#000000", ordem: 0, fotos: [], variantes });
export const prod = (id: string, nome: string, cores: ProdutoRevista["cores"], extra: Partial<ProdutoRevista> = {}): ProdutoRevista => ({
  id, categoria_id: "cat1", nome, descricao: "Peça bonita", preco_centavos: 9990, destaque: false, novidade: false, ordem: 0, capa_caminho: null, publicado_em: null, cores, ...extra,
});

export function fixture(extra: ProdutoRevista[] = []): DadosRevista {
  return {
    loja: {
      id: "l1", slug: "loja", nome: "Loja", whatsapp: "11999999999", informacoes: "Aberto de segunda a sábado", logo_caminho: null,
      cor_destaque: "#000000", pedido_minimo_tipo: null, pedido_minimo_valor: null, assistente_ligada: true,
      colecao_titulo: null, capa_destaques_foto_id: null, capa_novidades_foto_id: null,
    },
    categorias: [{ id: "cat1", nome: "Moda Feminina", ordem: 0, capa_foto_id: null }],
    produtos: [
      prod("p1", "Calça Jeans", [
        cor("c1", "Azul", [v("v1", "38", "disponivel"), v("v2", "40", "ultimas", 2), v("v3", "42", "esgotado", 0)]),
        cor("c2", "Preta", [v("v4", "38", "disponivel")]),
      ]),
      prod("p2", "Vestido Azul-marinho", [cor("c3", "Marinho", [v("v5", "M", "disponivel")])], { destaque: true }),
      prod("p3", "Blusa Laço", [cor("c4", "Rosa", [v("v6", "M", "volta_em_breve", 0)])], { novidade: true }),
      ...extra,
    ],
  };
}
