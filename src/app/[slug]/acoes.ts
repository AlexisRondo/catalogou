"use server";

import { headers } from "next/headers";
import { idValido } from "@/app/painel/sessao";
import { criarPedido, type ResultadoEnvio } from "@/lib/pedido-servidor";
import { validarCliente, type ClientePedido } from "@/lib/pedido";
import { slugValido } from "@/lib/rotas";
import { carregarRevista, type ProdutoRevista } from "@/lib/vitrine";

type Resultado = ResultadoEnvio | { ok: false; motivo: "campos"; erros: Partial<Record<keyof ClientePedido, string>> };

const INVALIDO: Resultado = { ok: false, motivo: "invalido", mensagem: "Não foi possível enviar o pedido. Tente novamente." };

export async function enviarPedido(entrada: unknown): Promise<Resultado> {
  const e = (entrada ?? {}) as Record<string, unknown>;
  if (!idValido(e.lojaId) || !idValido(e.chave) || !Array.isArray(e.itens) || e.itens.length === 0 || e.itens.length > 60) return INVALIDO;
  const itens = [];
  for (const i of e.itens as Record<string, unknown>[]) {
    if (!i || !idValido(i.varianteId) || !Number.isInteger(i.quantidade) || !Number.isInteger(i.precoCentavos)) return INVALIDO;
    itens.push({ varianteId: i.varianteId, quantidade: i.quantidade as number, precoCentavos: i.precoCentavos as number });
  }
  const c = validarCliente((e.cliente ?? {}) as Record<string, unknown> as Parameters<typeof validarCliente>[0]);
  if (!c.ok) return { ok: false, motivo: "campos", erros: c.erros };
  return criarPedido({ lojaId: e.lojaId, chave: e.chave, cliente: c.cliente, itens }, await headers());
}

// Produtos da loja como a revista pública os mostra (views: status, e quantidade só de 1 a 4), para a tela "o que mudou"
// trazer os preços novos sem router.refresh(): o refresh pede o endereço atual, que o histórico nativo pode ter trocado
// de página ou de revista, e o Next então remonta a vitrine (folha, carrinho aberto, escolhas e chat somem).
export async function recarregarProdutos(slug: unknown): Promise<ProdutoRevista[] | null> {
  if (typeof slug !== "string" || !slugValido(slug)) return null;
  return (await carregarRevista(slug))?.produtos ?? null;
}
