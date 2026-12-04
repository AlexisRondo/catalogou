"use server";

import { refresh } from "next/cache";
import { exigirAdmin } from "@/lib/admin";
import { invalidarVitrine } from "@/lib/invalidar";
import type { Estado } from "../(conta)/acoes";

const GENERICO = "Não foi possível concluir. Tente novamente.";
const STATUS = ["pendente", "aprovada", "recusada", "suspensa"];

function texto(form: FormData, campo: string): string {
  const v = form.get(campo);
  return typeof v === "string" ? v : "";
}

// A loja pode estar em cache como "não encontrada" (pelo slug) ou com dados (pelo id): expira os dois.
async function invalidarLoja(supabase: Awaited<ReturnType<typeof exigirAdmin>>["supabase"], id: string) {
  const { data } = await supabase.from("lojas").select("slug").eq("id", id).maybeSingle();
  invalidarVitrine(id, data?.slug);
}

function mensagemDoErro(error: { code?: string; message?: string }): string {
  if (error.code === "40001" || error.message?.includes("loja mudou")) {
    return "Os dados da loja mudaram. Recarregue a lista e confira antes de decidir.";
  }
  if (error.code === "22023") {
    return error.message?.includes("mais de 500") ? "O motivo pode ter até 500 caracteres." : "Informe o motivo da recusa.";
  }
  if (error.code === "P0002") return "Loja não encontrada.";
  if (error.code === "42501") return "Sessão de admin expirada. Entre novamente.";
  return GENERICO;
}

export async function definirStatus(_: Estado, form: FormData): Promise<Estado> {
  const { supabase } = await exigirAdmin();
  const id = texto(form, "id");
  const status = texto(form, "status");
  const motivo = texto(form, "motivo").trim();
  const nomeEsperado = texto(form, "nome_esperado");
  const slugEsperado = texto(form, "slug_esperado");
  if (!id || !STATUS.includes(status)) return { erro: GENERICO };
  if (status === "recusada" && !motivo) return { erro: "Informe o motivo da recusa." };
  if (motivo.length > 500) return { erro: "O motivo pode ter até 500 caracteres." };

  const { error } = await supabase.rpc("admin_definir_status_loja", {
    p_loja_id: id,
    p_status: status,
    ...(status === "recusada" ? { p_motivo: motivo } : {}),
    ...(nomeEsperado ? { p_nome_esperado: nomeEsperado } : {}),
    ...(slugEsperado ? { p_slug_esperado: slugEsperado } : {}),
  });
  if (error) return { erro: mensagemDoErro(error) };
  await invalidarLoja(supabase, id);
  refresh();
}

export async function renomear(_: Estado, form: FormData): Promise<Estado> {
  const { supabase } = await exigirAdmin();
  const id = texto(form, "id");
  const nome = texto(form, "nome").trim();
  if (!id) return { erro: GENERICO };
  if (nome.length < 2 || nome.length > 60) return { erro: "Informe um nome com 2 a 60 caracteres." };

  const { error } = await supabase.rpc("admin_renomear_loja", { p_loja_id: id, p_nome: nome });
  if (error) {
    if (error.code === "23514") return { erro: "Informe um nome com 2 a 60 caracteres." };
    return { erro: mensagemDoErro(error) };
  }
  await invalidarLoja(supabase, id);
  refresh();
  return { ok: "Nome alterado." };
}

export async function definirLimiteIa(_: Estado, form: FormData): Promise<Estado> {
  const { supabase } = await exigirAdmin();
  const id = texto(form, "id");
  const bruto = texto(form, "limite").trim();
  const limite = Number(bruto);
  if (!id || !/^\d+$/.test(bruto) || limite > 5000) return { erro: "Use um número de 0 a 5000." };

  const { error } = await supabase.rpc("admin_definir_limite_ia", { p_loja_id: id, p_limite: limite });
  if (error) {
    if (error.code === "22023") return { erro: "Use um número de 0 a 5000." };
    return { erro: mensagemDoErro(error) };
  }
  // vitrine_lojas.assistente_ligada depende do limite (ligada e limite > 0): expira o cache da vitrine.
  await invalidarLoja(supabase, id);
  refresh();
  return { ok: "Limite salvo." };
}
