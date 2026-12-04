// Máscara do WhatsApp enquanto a pessoa digita. A validação de verdade é normalizarWhatsapp (servidor).
// `anterior` é o texto antes da mudança: só uma colagem (vários dígitos de uma vez) pode trazer o 55 sem "+".
export function mascararWhatsapp(digitado: string, anterior = ""): string {
  let d = digitado.replace(/\D/g, "");
  if (digitado.trim().startsWith("+")) {
    // "+5" ainda pode virar +55; qualquer outro código de país fica como está e a validação recusa.
    if (d !== "" && d !== "5" && !d.startsWith("55")) return digitado;
    d = d.slice(2);
  } else if (d.length > 11 && d.startsWith("55") && d.length - anterior.replace(/\D/g, "").length > 1) {
    d = d.slice(2);
  }
  d = d.slice(0, 11);
  if (d.length <= 2) return d;
  const ddd = d.slice(0, 2);
  const resto = d.slice(2);
  // Celular (começa com 9) separa 5-4; fixo separa 4-4.
  const corte = resto.startsWith("9") ? 5 : 4;
  return resto.length <= corte ? `(${ddd}) ${resto}` : `(${ddd}) ${resto.slice(0, corte)}-${resto.slice(corte)}`;
}
