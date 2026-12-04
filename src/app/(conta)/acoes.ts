"use server";

import type { EmailOtpType } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { caminhoInternoSeguro, validarSenha } from "@/lib/validacao";

export type Estado = { erro?: string; ok?: string; link?: string } | undefined;

const GENERICO = "Não foi possível concluir. Tente novamente.";

const MENSAGENS: Record<string, string> = {
  email_not_confirmed: "Confirme seu e-mail antes de entrar. Procure a mensagem na sua caixa de entrada.",
  invalid_credentials: "E-mail ou senha incorretos.",
  weak_password: "A senha precisa ter pelo menos 8 caracteres, com letras e números.",
  over_email_send_rate_limit: "Muitas tentativas. Aguarde alguns minutos e tente de novo.",
  over_request_rate_limit: "Muitas tentativas. Aguarde alguns minutos e tente de novo.",
  same_password: "A nova senha precisa ser diferente da atual.",
  session_not_found: "Link inválido ou expirado. Peça um novo link de recuperação.",
  signup_disabled: "O cadastro de novas lojas está fechado no momento.",
  user_already_exists: "Não foi possível criar a conta com esses dados.",
};

function mensagemDoErro(error: { code?: string; name?: string }): string {
  if (error.name === "AuthSessionMissingError") return MENSAGENS.session_not_found;
  return (error.code && MENSAGENS[error.code]) || GENERICO;
}

function texto(form: FormData, campo: string): string {
  const v = form.get(campo);
  return typeof v === "string" ? v : "";
}

const TIPOS_DE_LINK: EmailOtpType[] = ["email", "signup", "recovery"];

// Botão "Continuar" do link do e-mail (confirmação de conta e nova senha).
export async function confirmarLink(form: FormData): Promise<void> {
  const tokenHash = texto(form, "token_hash");
  const tipo = texto(form, "type") as EmailOtpType;
  const destino = caminhoInternoSeguro(texto(form, "next"), "/painel");
  if (tokenHash && TIPOS_DE_LINK.includes(tipo)) {
    const supabase = await criarClienteServidor();
    const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: tipo });
    if (!error) redirect(destino);
  }
  redirect("/entrar?erro=link-invalido");
}

export async function cadastrar(_: Estado, form: FormData): Promise<Estado> {
  const email = texto(form, "email").trim();
  const senha = texto(form, "senha");
  if (!email) return { erro: "Informe seu e-mail." };
  const erroSenha = validarSenha(senha);
  if (erroSenha) return { erro: erroSenha };

  const supabase = await criarClienteServidor();
  const { error } = await supabase.auth.signUp({ email, password: senha });
  if (error) return { erro: mensagemDoErro(error) };
  return { ok: `Enviamos um link de confirmação para ${email}.` };
}

export async function entrar(_: Estado, form: FormData): Promise<Estado> {
  const email = texto(form, "email").trim();
  const senha = texto(form, "senha");
  if (!email || !senha) return { erro: "Informe e-mail e senha." };

  const supabase = await criarClienteServidor();
  const { error } = await supabase.auth.signInWithPassword({ email, password: senha });
  if (error) return { erro: mensagemDoErro(error) };
  redirect(caminhoInternoSeguro(texto(form, "volta"), "/painel"));
}

export async function pedirRecuperacao(_: Estado, form: FormData): Promise<Estado> {
  const email = texto(form, "email").trim();
  if (!email) return { erro: "Informe seu e-mail." };

  const supabase = await criarClienteServidor();
  const { error } = await supabase.auth.resetPasswordForEmail(email);
  // Não revela se o e-mail existe; só avisa de limite de envios.
  if (error?.code === "over_email_send_rate_limit") return { erro: mensagemDoErro(error) };
  return { ok: "Se o e-mail estiver cadastrado, enviamos um link." };
}

export async function redefinirSenha(_: Estado, form: FormData): Promise<Estado> {
  const senha = texto(form, "senha");
  const erroSenha = validarSenha(senha);
  if (erroSenha) return { erro: erroSenha };

  const supabase = await criarClienteServidor();
  const { error } = await supabase.auth.updateUser({ password: senha });
  if (error?.code === "insufficient_aal") {
    // Conta com autenticador: o Supabase exige o código antes de trocar a senha.
    return {
      erro: "Por segurança, confirme o código do autenticador antes de trocar a senha.",
      link: "/admin/mfa?volta=/senha/redefinir",
    };
  }
  if (error) return { erro: mensagemDoErro(error) };
  redirect("/painel");
}
