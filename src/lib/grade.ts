// Regra de negócio fixa: grades prontas e leitura da grade livre (mesma normalização do banco).
export const GRADES: Record<"letras" | "numeros" | "unico", string[]> = {
  letras: ["P", "M", "G", "GG"],
  numeros: ["36", "38", "40", "42", "44", "46"],
  unico: ["U"],
};

export const MAX_TAMANHOS = 15;
export const MAX_CARACTERES_TAMANHO = 10;

export function lerGradeLivre(texto: string): string[] {
  const itens = texto.split(/[,\s]+/).map((t) => t.trim().toUpperCase()).filter(Boolean);
  return [...new Set(itens)].slice(0, MAX_TAMANHOS);
}

// Ordem em que os tamanhos aparecem para a cliente; números vêm depois das letras, do menor para o maior.
const ORDEM = ["PPP", "PP", "P", "M", "G", "GG", "XG", "EG", "XGG", "EGG", "G1", "G2", "G3", "G4", "G5"];
const posicao = (t: string) => (/^\d+$/.test(t) ? 100 + Number(t) : ORDEM.indexOf(t));

// Cada tamanho novo entra antes do primeiro maior que ele; desconhecido vai para o fim. Os que já estavam não mudam de ordem.
export function juntarTamanhos(atuais: string[], novos: string[]): string[] {
  const lista = [...atuais];
  for (const novo of novos) {
    if (lista.includes(novo)) continue;
    const p = posicao(novo);
    const antes = p < 0 ? -1 : lista.findIndex((t) => posicao(t) > p);
    lista.splice(antes < 0 ? lista.length : antes, 0, novo);
  }
  return lista;
}
