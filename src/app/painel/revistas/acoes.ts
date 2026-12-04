"use server";

import { refresh } from "next/cache";
import { invalidarVitrine } from "@/lib/invalidar";
import type { Estado } from "../../(conta)/acoes";
import { idValido, usuarioELoja } from "../sessao";

const GENERICO = "Não foi possível concluir. Tente novamente.";
const FOTO_NAO_ENCONTRADA = "Foto não encontrada. Atualize a página.";
const REVISTA_NAO_ENCONTRADA = "Revista não encontrada. Atualize a página.";

type Alvo = { tipo: "destaques" | "novidades" } | { tipo: "categoria"; categoriaId: string };

export async function salvarCapa(alvo: Alvo, fotoId: string | null): Promise<Estado> {
  if (fotoId !== null && !idValido(fotoId)) return { erro: FOTO_NAO_ENCONTRADA };
  if (alvo?.tipo === "categoria" ? !idValido(alvo.categoriaId) : alvo?.tipo !== "destaques" && alvo?.tipo !== "novidades") {
    return { erro: REVISTA_NAO_ENCONTRADA };
  }
  const { supabase, loja } = await usuarioELoja("/painel/revistas");

  const { data, error } = alvo.tipo === "categoria"
    ? await supabase.from("categorias").update({ capa_foto_id: fotoId }).eq("id", alvo.categoriaId).eq("loja_id", loja.id).select("id")
    : await supabase.from("lojas").update(alvo.tipo === "destaques" ? { capa_destaques_foto_id: fotoId } : { capa_novidades_foto_id: fotoId }).eq("id", loja.id).select("id");
  if (error) return { erro: error.code === "23514" ? FOTO_NAO_ENCONTRADA : GENERICO };
  if (!data?.length) return { erro: REVISTA_NAO_ENCONTRADA };
  invalidarVitrine(loja.id, loja.slug);
  refresh();
  return { ok: "Capa salva." };
}

export async function salvarTituloColecao(titulo: string): Promise<Estado> {
  const limpo = typeof titulo === "string" ? titulo.trim() : "";
  if (limpo.length > 40) return { erro: "O título pode ter até 40 caracteres." };
  const { supabase, loja } = await usuarioELoja("/painel/revistas");

  const { data, error } = await supabase.from("lojas").update({ colecao_titulo: limpo || null }).eq("id", loja.id).select("id");
  if (error) return { erro: GENERICO };
  if (!data?.length) return { erro: GENERICO };
  invalidarVitrine(loja.id, loja.slug);
  refresh();
  return { ok: "Título salvo." };
}
