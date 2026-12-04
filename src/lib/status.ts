// Regra de negócio fixa: status público por variante (textos do MASTER 5.1; limites do plano Q5).
export type StatusPublico = "disponivel" | "ultimas" | "esgotado" | "volta_em_breve";

export function textoStatus(status: StatusPublico, quantidade: number | null): string {
  switch (status) {
    case "disponivel":
      return "Disponível";
    case "ultimas":
      if (quantidade === null) return "Últimas unidades";
      return quantidade === 1 ? "Última unidade" : `Últimas ${quantidade} unidades`;
    case "esgotado":
      return "Esgotado";
    case "volta_em_breve":
      return "Volta em breve";
  }
}

// Regra de negócio fixa (mesma regra da view pública), para a prévia no cartão da cor.
export function statusPorEstoque(estoque: number, voltaEmBreve: boolean): { status: StatusPublico; quantidade: number | null } {
  if (estoque >= 5) return { status: "disponivel", quantidade: null };
  if (estoque >= 1) return { status: "ultimas", quantidade: estoque };
  return { status: voltaEmBreve ? "volta_em_breve" : "esgotado", quantidade: null };
}

export function maxNoCarrinho(status: StatusPublico, quantidade: number | null): number {
  if (status === "ultimas") return quantidade ?? 0;
  return status === "disponivel" ? 20 : 0;
}

// Repetição real (página de produto, seletores de cor e tamanho, ferramentas da assistente e a regra abaixo): variante sem peça à venda.
export function semEstoque(status: StatusPublico): boolean {
  return status === "esgotado" || status === "volta_em_breve";
}

// Produto todo sem estoque (todas as variantes de todas as cores): "volta_em_breve" se alguma variante volta, senão "esgotado"; null se há peça à venda.
// Repetição: página de produto e sumário usam a mesma regra.
export function statusDoProdutoSemEstoque(variantes: { status: StatusPublico }[]): "esgotado" | "volta_em_breve" | null {
  if (!variantes.every((v) => semEstoque(v.status))) return null;
  return variantes.some((v) => v.status === "volta_em_breve") ? "volta_em_breve" : "esgotado";
}
