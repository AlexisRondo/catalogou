import { expect, test, vi } from "vitest";

vi.mock("@/lib/supabase/servidor", () => ({
  criarClienteServidor: async () => ({
    auth: { signUp: async () => ({ error: { code: "signup_disabled", message: "Signups not allowed for this instance" } }) },
  }),
}));

import { cadastrar } from "./acoes";

test("com o cadastro fechado, avisa em vez de mostrar erro genérico", async () => {
  const form = new FormData();
  form.set("email", "loja@exemplo.com");
  form.set("senha", "senha1234");
  expect(await cadastrar(undefined, form)).toEqual({ erro: "O cadastro de novas lojas está fechado no momento." });
});
