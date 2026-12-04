// Código do modelo (ex.: CONJ163): regra fixa de formato; a unicidade por loja vem do índice do banco.
const ERRO = "O código pode ter até 20 letras e números, sem espaços.";

export function lerCodigo(bruto: string): { ok: true; codigo: string | null } | { ok: false; erro: string } {
  const codigo = bruto.trim().toUpperCase();
  if (codigo === "") return { ok: true, codigo: null };
  if (!/^[A-Z0-9]{1,20}$/.test(codigo)) return { ok: false, erro: ERRO };
  return { ok: true, codigo };
}
