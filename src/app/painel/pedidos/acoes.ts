"use server";

import { refresh } from "next/cache";
import { invalidarVitrine } from "@/lib/invalidar";
import type { Estado } from "../../(conta)/acoes";
import { idValido, usuarioELoja } from "../sessao";

const GENERICO = "Não foi possível concluir. Tente novamente.";
const ESTADO = "Este pedido mudou de situação. Atualize a página.";
const NAO_ENCONTRADO = "Pedido não encontrado. Atualize a página.";

type Resposta = {
  ok: boolean; motivo?: string; devolveu?: boolean;
  itens?: string[]; faltas?: { item_id: string; estoque: number }[];
};

const motivoSimples = (r: Resposta) =>
  r.motivo === "nao_encontrado" ? NAO_ENCONTRADO : r.motivo === "estado" ? ESTADO : GENERICO;

export async function confirmarPedido(id: string): Promise<Estado> {
  if (!idValido(id)) return { erro: NAO_ENCONTRADO };
  const { supabase, loja } = await usuarioELoja(`/painel/pedidos/${id}`);
  const { data, error } = await supabase.rpc("confirmar_pedido", { p_id: id });
  if (error) return { erro: GENERICO };
  const r = data as Resposta;
  if (!r.ok) {
    if (r.motivo === "item_removido") {
      return { erro: "Há peças que não existem mais no catálogo. Remova-as do pedido para confirmar." };
    }
    if (r.motivo === "faltas" && r.faltas?.length) {
      const { data: itens } = await supabase
        .from("pedido_itens").select("id, produto_nome, cor_nome, tamanho, quantidade").eq("loja_id", loja.id).in("id", r.faltas.map((f) => f.item_id));
      const linhas = r.faltas.flatMap((f) => {
        const i = itens?.find((x) => x.id === f.item_id);
        return i ? [`${i.produto_nome} · ${i.cor_nome} · ${i.tamanho}: pedido ${i.quantidade}, estoque ${f.estoque}`] : [];
      });
      return { erro: `Estoque insuficiente. ${linhas.join("; ")}` };
    }
    return { erro: motivoSimples(r) };
  }
  invalidarVitrine(loja.id, loja.slug);
  refresh();
  return { ok: "Pedido confirmado" };
}

export async function cancelarPedido(id: string): Promise<Estado> {
  if (!idValido(id)) return { erro: NAO_ENCONTRADO };
  const { supabase, loja } = await usuarioELoja(`/painel/pedidos/${id}`);
  const { data, error } = await supabase.rpc("cancelar_pedido", { p_id: id });
  if (error) return { erro: GENERICO };
  const r = data as Resposta;
  if (!r.ok) return { erro: motivoSimples(r) };
  // Só o cancelamento de um pedido confirmado devolve estoque e muda a vitrine.
  if (r.devolveu) invalidarVitrine(loja.id, loja.slug);
  refresh();
  return { ok: "Pedido cancelado" };
}

export async function reativarPedido(id: string): Promise<Estado> {
  if (!idValido(id)) return { erro: NAO_ENCONTRADO };
  const { supabase } = await usuarioELoja(`/painel/pedidos/${id}`);
  const { data, error } = await supabase.rpc("reativar_pedido", { p_id: id });
  if (error) return { erro: GENERICO };
  const r = data as Resposta;
  if (!r.ok) return { erro: motivoSimples(r) };
  refresh();
  return { ok: "Pedido reativado por mais 36h" };
}

export async function alterarItem(itemId: string, quantidade: number): Promise<Estado> {
  const INVALIDA = "A quantidade precisa ser um número inteiro de 0 a 999.";
  if (!idValido(itemId) || !Number.isInteger(quantidade) || quantidade < 0 || quantidade > 999) return { erro: INVALIDA };
  const { supabase } = await usuarioELoja("/painel/pedidos");
  const { data, error } = await supabase.rpc("alterar_item_pedido", { p_item_id: itemId, p_quantidade: quantidade });
  if (error) return { erro: GENERICO };
  const r = data as Resposta;
  if (!r.ok) {
    if (r.motivo === "ultimo_item") return { erro: "Este é o último item. Cancele o pedido em vez de removê-lo." };
    if (r.motivo === "invalido") return { erro: INVALIDA };
    return { erro: r.motivo === "nao_encontrado" ? "Item não encontrado. Atualize a página." : motivoSimples(r) };
  }
  refresh();
  return { ok: "Salvo" };
}
