"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { invalidarVitrine } from "@/lib/invalidar";
import { normalizarWhatsapp, sugerirSlug } from "@/lib/loja";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import type { Estado } from "../(conta)/acoes";

const GENERICO = "Não foi possível concluir. Tente novamente.";

function texto(form: FormData, campo: string): string {
  const v = form.get(campo);
  return typeof v === "string" ? v : "";
}

// Casa só em error.message (nomes de constraint e mensagens das funções do banco), nunca no código.
function mensagemDoErro(error: { message?: string }): string {
  const m = error.message ?? "";
  if (m.includes("lojas_slug_key") || m.includes("endereço já usado")) return "Esse endereço já está em uso. Tente outro.";
  if (m.includes("lojas_whatsapp_check")) return "Informe um WhatsApp válido com DDD.";
  if (m.includes("lojas_nome_check")) return "Informe um nome com 2 a 60 caracteres.";
  if (m.includes("lojas_slug_check") || m.includes("slug reservado") || m.includes("endereço inválido")) {
    return "Esse endereço não pode ser usado. Use letras minúsculas, números e hífen (mínimo 3).";
  }
  if (m.includes("o endereço só pode mudar")) return "O endereço só pode mudar antes da aprovação.";
  if (m.includes("o nome da loja só pode")) return "Para mudar o nome, fale com o suporte.";
  return GENERICO;
}

export async function criarLoja(_: Estado, form: FormData): Promise<Estado> {
  const nome = texto(form, "nome").trim();
  const slug = texto(form, "slug").trim();
  const whatsapp = normalizarWhatsapp(texto(form, "whatsapp"));
  if (!nome) return { erro: "Informe o nome da loja." };
  if (slug.length < 3) return { erro: "O endereço precisa ter pelo menos 3 caracteres." };
  const sugestao = sugerirSlug(slug);
  if (sugestao !== slug) {
    return { erro: `Use apenas letras minúsculas, números e hífen (mínimo 3). Sugestão: ${sugestao || "—"}` };
  }
  if (!whatsapp) return { erro: "Informe um WhatsApp válido com DDD." };

  const supabase = await criarClienteServidor();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/entrar?volta=/painel");

  const { data: livre } = await supabase.rpc("slug_disponivel", { p_slug: slug });
  if (livre === false) return { erro: "Esse endereço já está em uso ou não pode ser usado. Tente outro." };

  const { error } = await supabase.from("lojas").insert({ nome, slug, whatsapp });
  if (error) return { erro: mensagemDoErro(error) };
  refresh();
}

export async function salvarLoja(_: Estado, form: FormData): Promise<Estado> {
  const whatsapp = normalizarWhatsapp(texto(form, "whatsapp"));
  if (!whatsapp) return { erro: "Informe um WhatsApp válido com DDD." };

  const slug = form.get("slug");
  if (typeof slug === "string") {
    if (slug.length < 3) return { erro: "O endereço precisa ter pelo menos 3 caracteres." };
    if (sugerirSlug(slug) !== slug) {
      return { erro: "Use apenas letras minúsculas, números e hífen (mínimo 3)." };
    }
  }

  const supabase = await criarClienteServidor();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/entrar?volta=/painel");

  const { data: antes } = await supabase.from("lojas").select("id, slug").eq("dono_id", user.id).maybeSingle();

  // Endereço só vem do formulário enquanto a loja não foi aprovada; a troca passa pela função do banco.
  if (typeof slug === "string") {
    const { error: erroSlug } = await supabase.rpc("alterar_meu_slug", { p_slug: slug });
    if (erroSlug) return { erro: mensagemDoErro(erroSlug) };
    // O endereço novo e o antigo podem ter "não encontrada" em cache.
    if (antes) invalidarVitrine(antes.id, antes.slug, slug);
  }

  // O nome só vai quando o campo foi enviado (campo desabilitado não é enviado); o banco também trava.
  const campos: { whatsapp: string; nome?: string } = { whatsapp };
  const nome = form.get("nome");
  if (typeof nome === "string") campos.nome = nome.trim();

  const { data, error } = await supabase.from("lojas").update(campos).eq("dono_id", user.id).select("id");
  if (error) return { erro: mensagemDoErro(error) };
  if (!data?.length) return { erro: GENERICO };
  invalidarVitrine(data[0].id, antes?.slug, typeof slug === "string" ? slug : undefined);
  refresh();
  return { ok: "Alterações salvas." };
}

export async function reenviarParaAnalise(): Promise<Estado> {
  const supabase = await criarClienteServidor();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/entrar?volta=/painel");

  const { error } = await supabase.rpc("reenviar_para_analise");
  if (error) return { erro: GENERICO };
  refresh();
}
