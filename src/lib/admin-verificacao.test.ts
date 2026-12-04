import { describe, expect, it } from "vitest";
import { verificacaoRecente, voltaSegura } from "./admin-verificacao";

const agora = 1_800_000_000;

describe("verificacaoRecente", () => {
  it("totp de 899 s atrás é recente", () => expect(verificacaoRecente([{ method: "totp", timestamp: agora - 899 }], agora)).toBe(true));
  it("totp de 901 s atrás não é recente", () => expect(verificacaoRecente([{ method: "totp", timestamp: agora - 901 }], agora)).toBe(false));
  it("sem totp não é recente", () => expect(verificacaoRecente([{ method: "password", timestamp: agora }], agora)).toBe(false));
  it("amr ausente não é recente", () => expect(verificacaoRecente(undefined, agora)).toBe(false));
  it("usa o totp mais novo", () => expect(verificacaoRecente([{ method: "totp", timestamp: agora - 5000 }, { method: "totp", timestamp: agora - 10 }], agora)).toBe(true));
  it("timestamp no futuro (relógio adiantado) conta como recente", () => expect(verificacaoRecente([{ method: "totp", timestamp: agora + 30 }], agora)).toBe(true));
});

describe("voltaSegura", () => {
  it.each(["/admin", "/admin/lojas", "/senha/redefinir", "/admin?aba=pendentes", "/admin?aba=aprovadas", "/admin?aba=recusadas", "/admin?aba=suspensas"])("aceita volta %s", (v) => expect(voltaSegura(v)).toBe(v));
  it.each(["https://mau.com", "//mau.com", "/admin\\..\\x", "/admin/../painel", "/admin/..", "/admin/%2e%2e/painel", "/admin/%2E./x", "/admin/.%2e", "/painel", "/admin?aba=outra", "/admin?aba=//x", "/admin?x=1", "/admin?x=1\\y", "/admin?aba=%2e%2e", "/admin?aba=suspensas&x=1", "/admin?aba=suspensas#x", "", null, undefined])("recusa volta %s", (v) => expect(voltaSegura(v as string)).toBe("/admin"));
});
