// Aceita "12", "12,5", "12,50", "1.234,56" e "R$ 9,90". Devolve centavos inteiros ou null.
const FORMATO = /^(\d+|\d{1,3}(\.\d{3})+)(,\d{1,2})?$/;

export function paraCentavos(texto: string): number | null {
  const limpo = texto.replace(/^\s*R\$/i, "").replace(/\s/g, "");
  if (!FORMATO.test(limpo)) return null;
  const [inteiro, decimais = ""] = limpo.replace(/\./g, "").split(",");
  const centavos = Number(inteiro) * 100 + Number(decimais.padEnd(2, "0"));
  return Number.isSafeInteger(centavos) && centavos > 0 ? centavos : null;
}

const MOEDA = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export function formatarPreco(centavos: number): string {
  return MOEDA.format(centavos / 100);
}
