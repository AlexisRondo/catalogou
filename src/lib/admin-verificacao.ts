// Fronteira de segurança: regras puras da porta da admin (verificação recente e volta segura).

export const JANELA_ADMIN_SEG = 900;

type EntradaAmr = { method: string; timestamp: number };

/** O TOTP mais novo da sessão foi verificado dentro da janela? Relógio adiantado conta como recente. */
export function verificacaoRecente(amr: EntradaAmr[] | undefined, agoraSeg: number, janelaSeg = JANELA_ADMIN_SEG): boolean {
  const totps = (amr ?? []).filter((a) => a.method === "totp").map((a) => a.timestamp);
  if (totps.length === 0) return false;
  return agoraSeg - Math.max(...totps) < janelaSeg;
}

const ABA_ADMIN = /^\/admin\?aba=(pendentes|aprovadas|recusadas|suspensas)$/;

/** Só deixa voltar para a administração (com ou sem aba) ou para a redefinição de senha; nunca para outro site. */
export function voltaSegura(volta: string | null | undefined): string {
  if (!volta || volta.includes("//") || volta.includes("\\")) return "/admin";
  if (/%2e/i.test(volta) || volta.split("/").includes("..")) return "/admin";
  if (ABA_ADMIN.test(volta)) return volta;
  if (volta === "/admin" || volta.startsWith("/admin/") || volta === "/senha/redefinir") return volta;
  return "/admin";
}
