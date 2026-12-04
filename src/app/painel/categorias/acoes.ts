"use server";

import { refresh } from "next/cache";
import { invalidarVitrine } from "@/lib/invalidar";
import type { Estado } from "../../(conta)/acoes";
import { idValido, usuarioELoja } from "../sessao";

const GENERICO = "Não foi possível concluir. Tente novamente.";
const NAO_ENCONTRADA = "Categoria não encontrada. Atualize a página.";

function validarNome(bruto: unknown): { nome: string } | { erro: string } {
  const nome = typeof bruto === "string" ? bruto.trim() : "";
  if (nome.length < 1) return { erro: "Digite o nome da categoria." };
  if (nome.length > 40) return { erro: "O nome pode ter até 40 caracteres." };
  return { nome };
}

export async function criarCategoria(nomeBruto: string): Promise<Estado> {
  const v = validarNome(nomeBruto);
  if ("erro" in v) return { erro: v.erro };
  const { supabase, loja } = await usuarioELoja("/painel/categorias");

  const { data: ultima, error: erroOrdem } = await supabase
    .from("categorias").select("ordem").eq("loja_id", loja.id).order("ordem", { ascending: false }).limit(1).maybeSingle();
  if (erroOrdem) return { erro: GENERICO };

  const { error } = await supabase
    .from("categorias").insert({ loja_id: loja.id, nome: v.nome, ordem: ultima ? ultima.ordem + 1 : 0 });
  if (error) return { erro: GENERICO };
  refresh();
  return { ok: "Categoria criada." };
}

export async function renomearCategoria(id: string, nomeBruto: string): Promise<Estado> {
  if (!idValido(id)) return { erro: NAO_ENCONTRADA };
  const v = validarNome(nomeBruto);
  if ("erro" in v) return { erro: v.erro };
  const { supabase, loja } = await usuarioELoja("/painel/categorias");

  const { data, error } = await supabase
    .from("categorias").update({ nome: v.nome }).eq("id", id).eq("loja_id", loja.id).select("id");
  if (error) return { erro: GENERICO };
  if (!data?.length) return { erro: NAO_ENCONTRADA };
  invalidarVitrine(loja.id);
  refresh();
  return { ok: "Nome salvo." };
}

export async function apagarCategoria(id: string): Promise<Estado> {
  if (!idValido(id)) return { erro: NAO_ENCONTRADA };
  const { supabase, loja } = await usuarioELoja("/painel/categorias");

  const { data, error } = await supabase.from("categorias").delete().eq("id", id).eq("loja_id", loja.id).select("id");
  if (error) {
    if (error.code === "23503") return { erro: "Mova ou apague os produtos desta categoria antes de removê-la." };
    return { erro: GENERICO };
  }
  if (!data?.length) return { erro: NAO_ENCONTRADA };
  refresh();
  return { ok: "Categoria apagada." };
}

export async function moverCategoria(id: string, direcao: "cima" | "baixo"): Promise<Estado> {
  if (!idValido(id) || (direcao !== "cima" && direcao !== "baixo")) return { erro: NAO_ENCONTRADA };
  const { supabase, loja } = await usuarioELoja("/painel/categorias");
  // A função do banco não diz nada se o id não existe; confere antes para não dar sucesso falso.
  const { data: existe, error: erroBusca } = await supabase
    .from("categorias").select("id").eq("id", id).eq("loja_id", loja.id).maybeSingle();
  if (erroBusca) return { erro: GENERICO };
  if (!existe) return { erro: NAO_ENCONTRADA };
  const { error } = await supabase.rpc("mover_categoria", { p_id: id, p_direcao: direcao });
  if (error) return { erro: GENERICO };
  invalidarVitrine(loja.id);
  refresh();
  return undefined;
}
