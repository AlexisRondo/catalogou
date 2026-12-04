// Regra de negócio fixa: formatos de slug e WhatsApp da loja (mesmos do CHECK do banco).

export function normalizarWhatsapp(entrada: string): string | null {
  const d = entrada.replace(/\D/g, "");
  // "+" indica número internacional: só vale se for do Brasil (+55).
  if (entrada.trim().startsWith("+") && !d.startsWith("55")) return null;
  if (/^[0-9]{10,11}$/.test(d)) return `55${d}`;
  if (/^55[0-9]{10,11}$/.test(d)) return d;
  return null;
}

export function sugerirSlug(nome: string): string {
  return nome
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/g, "");
}

export function formatarWhatsapp(armazenado: string): string {
  const d = armazenado.replace(/\D/g, "").replace(/^55/, "");
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return armazenado;
}
