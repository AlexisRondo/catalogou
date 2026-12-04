// Senha: mínimo 8 caracteres, com letras e números. Retorna null se ok.
export function validarSenha(senha: string): string | null {
  if (senha.length < 8) return "A senha precisa ter pelo menos 8 caracteres.";
  if (!/[A-Za-z]/.test(senha) || !/[0-9]/.test(senha)) return "A senha precisa ter letras e números.";
  return null;
}

// Fronteira de segurança: evita open redirect. Só aceita caminho interno ("/x").
// Rejeita "//x", barra invertida, controles/espaço (o parser de URL remove tab/CR/LF, então "/\t/x" viraria "//x").
export function caminhoInternoSeguro(valor: string | null | undefined, padrao: string): string {
  if (!valor || !valor.startsWith("/") || valor.startsWith("//")) return padrao;
  for (const ch of valor) {
    if (ch.charCodeAt(0) <= 0x20 || ch === "\\") return padrao;
  }
  try {
    const u = new URL(valor, "http://x");
    if (u.origin !== "http://x") return padrao;
    // A normalização colapsa "/.//x" em "//x": confere o resultado também.
    const resultado = u.pathname + u.search + u.hash;
    if (resultado.startsWith("//") || resultado.startsWith("/\\")) return padrao;
    return resultado;
  } catch {
    return padrao;
  }
}
