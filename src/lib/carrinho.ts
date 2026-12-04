// Carrinho da cliente. Regra de negócio fixa (limites por variante, mínimo do pedido) e fronteira de entrada: o
// localStorage é controlado pela usuária, então tudo o que sai dele passa por `lerCarrinho`. Só ids e quantidade
// são guardados; nome, preço, foto e status vêm sempre dos dados atuais da revista.
import { formatarPreco } from "./preco";
import { maxNoCarrinho } from "./status";
import type { CorRevista, ProdutoRevista, VarianteRevista } from "./vitrine";

export type ItemCarrinho = { varianteId: string; produtoId: string; corId: string; quantidade: number };
export type AcaoCarrinho =
  | { tipo: "adicionar"; varianteId: string; produtoId: string; corId: string; quantidade?: number }
  | { tipo: "alterar"; varianteId: string; quantidade: number }
  | { tipo: "remover"; varianteId: string }
  | { tipo: "limpar" };
export type Aviso = { tipo: "removido" | "ajustado"; texto: string };

// O que o carrinho precisa da revista (DadosRevista serve, e o cliente monta o mesmo formato a partir das páginas).
export type DadosCarrinho = {
  loja: { pedido_minimo_tipo: string | null; pedido_minimo_valor: number | null };
  produtos: ProdutoRevista[];
};

export const MAX_LINHAS = 60;
export const MAX_POR_VARIANTE = 20;
const MAX_ID = 64;

export const chaveCarrinho = (lojaId: string) => `carrinho:${lojaId}`;

const ehId = (x: unknown): x is string => typeof x === "string" && x.length > 0 && x.length <= MAX_ID;

export function lerCarrinho(texto: string | null): ItemCarrinho[] {
  if (!texto) return [];
  let bruto: unknown;
  try {
    bruto = JSON.parse(texto);
  } catch {
    return [];
  }
  if (!Array.isArray(bruto)) return [];
  const porVariante = new Map<string, ItemCarrinho>();
  for (const l of bruto) {
    if (porVariante.size >= MAX_LINHAS) break;
    if (typeof l !== "object" || l === null) continue;
    const { varianteId, produtoId, corId, quantidade } = l as Record<string, unknown>;
    if (!ehId(varianteId) || !ehId(produtoId) || !ehId(corId)) continue;
    if (typeof quantidade !== "number" || !Number.isInteger(quantidade) || quantidade < 1) continue;
    const q = Math.min(quantidade, MAX_POR_VARIANTE);
    const antes = porVariante.get(varianteId);
    if (antes) antes.quantidade = Math.min(antes.quantidade + q, MAX_POR_VARIANTE);
    else porVariante.set(varianteId, { varianteId, produtoId, corId, quantidade: q });
  }
  return [...porVariante.values()];
}

export function carrinho(estado: ItemCarrinho[], acao: AcaoCarrinho, limites: (varianteId: string) => number): ItemCarrinho[] {
  switch (acao.tipo) {
    case "adicionar": {
      const max = limites(acao.varianteId);
      if (max < 1) return estado;
      const soma = Math.max(1, Math.floor(acao.quantidade ?? 1));
      const existente = estado.find((i) => i.varianteId === acao.varianteId);
      if (!existente) {
        if (estado.length >= MAX_LINHAS) return estado;
        return [...estado, { varianteId: acao.varianteId, produtoId: acao.produtoId, corId: acao.corId, quantidade: Math.min(soma, max) }];
      }
      return estado.map((i) => (i === existente ? { ...i, quantidade: Math.min(i.quantidade + soma, max) } : i));
    }
    case "alterar": {
      const q = Math.min(Math.floor(acao.quantidade), limites(acao.varianteId));
      if (!(q >= 1)) return estado.filter((i) => i.varianteId !== acao.varianteId);
      return estado.map((i) => (i.varianteId === acao.varianteId ? { ...i, quantidade: q } : i));
    }
    case "remover":
      return estado.filter((i) => i.varianteId !== acao.varianteId);
    case "limpar":
      return [];
  }
}

export function motivoNaoAdicionou(estado: ItemCarrinho[], varianteId: string, max: number): string {
  if (max < 1) return "Esse tamanho não tem estoque agora";
  if (estado.length >= MAX_LINHAS && !estado.some((i) => i.varianteId === varianteId)) return `Seu carrinho chegou a ${MAX_LINHAS} itens diferentes. Envie este pedido e comece outro`;
  return "Você já tem o máximo disponível desta peça no carrinho";
}

export type VarianteIndexada = { produto: ProdutoRevista; cor: CorRevista; variante: VarianteRevista; max: number };

export function indexarVariantes(dados: Pick<DadosCarrinho, "produtos">): Map<string, VarianteIndexada> {
  const idx = new Map<string, VarianteIndexada>();
  for (const produto of dados.produtos)
    for (const cor of produto.cores)
      for (const variante of cor.variantes) idx.set(variante.id, { produto, cor, variante, max: maxNoCarrinho(variante.status, variante.quantidade) });
  return idx;
}

export function reconciliar(itens: ItemCarrinho[], dados: Pick<DadosCarrinho, "produtos">): { itens: ItemCarrinho[]; avisos: Aviso[] } {
  const idx = indexarVariantes(dados);
  const avisos: Aviso[] = [];
  const saida: ItemCarrinho[] = [];
  let removidos = 0;
  for (const i of itens) {
    const v = idx.get(i.varianteId);
    if (!v) {
      removidos++;
      continue;
    }
    // Esgotado (max 0) fica na lista com a quantidade que a cliente tinha, fora dos totais.
    let quantidade = i.quantidade;
    if (v.max > 0 && quantidade > v.max) {
      quantidade = v.max;
      avisos.push({ tipo: "ajustado", texto: `Ajustamos ${v.produto.nome} · ${v.cor.nome} · ${v.variante.tamanho} para ${v.max} ${v.max === 1 ? "unidade" : "unidades"}, o que resta.` });
    }
    saida.push({ varianteId: i.varianteId, produtoId: v.produto.id, corId: v.cor.id, quantidade });
  }
  if (removidos) {
    avisos.unshift({
      tipo: "removido",
      texto: removidos === 1 ? "Uma peça do seu carrinho saiu do catálogo e foi removida." : `${removidos} peças do seu carrinho saíram do catálogo e foram removidas.`,
    });
  }
  return { itens: saida, avisos };
}

// Chave do último envio, se ainda serve: mesmo carrinho e menos de uma hora. Reenviar com ela devolve o pedido já criado
// (a resposta pode ter se perdido na rede) em vez de criar outro.
export function chaveDoEnvio(texto: string | null, assinatura: string, agora: number): string | null {
  try {
    const e = JSON.parse(texto ?? "null") as { chave?: unknown; assinatura?: unknown; em?: unknown } | null;
    const vale = e !== null && e.assinatura === assinatura && typeof e.em === "number" && agora - e.em < 3_600_000;
    return vale && typeof e.chave === "string" && /^[0-9a-f-]{36}$/.test(e.chave) ? e.chave : null;
  } catch {
    return null;
  }
}

// Pedido criado que talvez ainda não tenha sido mandado no WhatsApp. Vale até o pedido expirar (36h).
export type PedidoCriado = { numero: number; link: string };
export function lerPedidoCriado(texto: string | null, agora: number): PedidoCriado | null {
  try {
    const p = JSON.parse(texto ?? "null") as { numero?: unknown; link?: unknown; em?: unknown } | null;
    if (p === null || typeof p.em !== "number" || agora - p.em >= 36 * 3_600_000) return null;
    return typeof p.numero === "number" && typeof p.link === "string" && p.link.startsWith("https://wa.me/") ? { numero: p.numero, link: p.link } : null;
  } catch {
    return null;
  }
}

export function totais(itens: ItemCarrinho[], dados: Pick<DadosCarrinho, "produtos">): { pecas: number; centavos: number } {
  const idx = indexarVariantes(dados);
  let pecas = 0;
  let centavos = 0;
  for (const i of itens) {
    const v = idx.get(i.varianteId);
    if (!v || v.max < 1) continue;
    pecas += i.quantidade;
    centavos += i.quantidade * v.produto.preco_centavos;
  }
  return { pecas, centavos };
}

export function faltaParaMinimo(t: { pecas: number; centavos: number }, loja: DadosCarrinho["loja"]): string | null {
  const minimo = loja.pedido_minimo_valor;
  if (minimo === null || !(minimo > 0)) return null;
  if (loja.pedido_minimo_tipo === "pecas") {
    const falta = minimo - t.pecas;
    if (falta <= 0) return null;
    return `${falta === 1 ? "Falta 1 peça" : `Faltam ${falta} peças`} para o pedido mínimo de ${minimo}`;
  }
  if (loja.pedido_minimo_tipo === "valor") {
    const falta = minimo - t.centavos;
    if (falta <= 0) return null;
    return `Faltam ${formatarPreco(falta)} para o pedido mínimo de ${formatarPreco(minimo)}`;
  }
  return null;
}
