"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { invalidarVitrine } from "@/lib/invalidar";
import { paraCentavos } from "@/lib/preco";
import type { Estado } from "../../(conta)/acoes";
import { idValido, usuarioELoja } from "../sessao";

const GENERICO = "Não foi possível concluir. Tente novamente.";

function texto(form: FormData, campo: string): string {
  const v = form.get(campo);
  return typeof v === "string" ? v : "";
}

export async function criarProduto(_: Estado, form: FormData): Promise<Estado> {
  const nome = texto(form, "nome").trim();
  if (nome.length < 2 || nome.length > 80) return { erro: "O nome precisa ter de 2 a 80 caracteres." };
  const categoriaId = texto(form, "categoria_id");
  if (!idValido(categoriaId)) return { erro: "Escolha uma categoria." };
  const preco = paraCentavos(texto(form, "preco"));
  if (preco === null) return { erro: "Informe o preço em reais, por exemplo 129,90." };

  const { supabase, loja } = await usuarioELoja("/painel/produtos/novo");
  const { data: ultimo, error: erroOrdem } = await supabase
    .from("produtos").select("ordem").eq("loja_id", loja.id).eq("categoria_id", categoriaId)
    .order("ordem", { ascending: false }).limit(1).maybeSingle();
  if (erroOrdem) return { erro: GENERICO };

  const { data, error } = await supabase
    .from("produtos")
    .insert({ loja_id: loja.id, categoria_id: categoriaId, nome, preco_centavos: preco, ordem: ultimo ? ultimo.ordem + 1 : 0 })
    .select("id")
    .single();
  if (error) {
    if (error.code === "23503") return { erro: "Categoria não encontrada. Atualize a página." };
    return { erro: GENERICO };
  }
  redirect(`/painel/produtos/${data.id}`);
}

export async function moverProduto(id: string, direcao: "cima" | "baixo"): Promise<Estado> {
  const NAO_ENCONTRADO = "Produto não encontrado. Atualize a página.";
  if (!idValido(id) || (direcao !== "cima" && direcao !== "baixo")) return { erro: NAO_ENCONTRADO };
  const { supabase, loja } = await usuarioELoja("/painel/produtos");
  // A função do banco não diz nada se o id não existe; confere antes para não dar sucesso falso.
  const { data: existe, error: erroBusca } = await supabase
    .from("produtos").select("id").eq("id", id).eq("loja_id", loja.id).maybeSingle();
  if (erroBusca) return { erro: GENERICO };
  if (!existe) return { erro: NAO_ENCONTRADO };
  const { error } = await supabase.rpc("mover_produto", { p_id: id, p_direcao: direcao });
  if (error) return { erro: GENERICO };
  invalidarVitrine(loja.id);
  refresh();
  return undefined;
}

export type EstadoEstoque = (NonNullable<Estado> & { atual?: number }) | undefined;

// Salva UMA variante: nunca a lista inteira, para uma linha velha não sobrescrever o estoque das outras.
// `esperado` é o estoque que a tela viu; se o banco já mudou, recusa e devolve o valor atual (Q7).
export async function salvarLinhaEstoque(id: string, estoque: number, voltaEmBreve: boolean, esperado: number): Promise<EstadoEstoque> {
  if (!idValido(id) || !Number.isInteger(estoque) || estoque < 0 || estoque > 99999 || !Number.isInteger(esperado) || esperado < 0 || esperado > 99999) {
    return { erro: "O estoque precisa ser um número inteiro de 0 a 99999." };
  }
  const { supabase, loja } = await usuarioELoja("/painel/produtos");
  const { data, error } = await supabase
    .from("variantes")
    .update({ estoque, volta_em_breve: estoque > 0 ? false : voltaEmBreve === true })
    .eq("id", id).eq("loja_id", loja.id).eq("estoque", esperado).select("id");
  if (error) return { erro: GENERICO };
  if (!data?.length) {
    const { data: atual, error: erroLeitura } = await supabase
      .from("variantes").select("estoque").eq("id", id).eq("loja_id", loja.id).maybeSingle();
    if (erroLeitura) return { erro: GENERICO };
    if (!atual) return { erro: "Item não encontrado. Atualize a página." };
    return { erro: `O estoque mudou para ${atual.estoque}. Confira e salve de novo.`, atual: atual.estoque };
  }
  invalidarVitrine(loja.id);
  refresh();
  return { ok: "Salvo" };
}
