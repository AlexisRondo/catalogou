// Regra de negócio fixa: formato da mensagem do pedido (docs/escopo-mvp.md §3) e dados da cliente.
import { formatarWhatsapp, normalizarWhatsapp } from "./loja";
import { formatarPreco } from "./preco";

export type ItemMensagem = { produto_codigo: string | null; produto_nome: string; cor_nome: string; tamanho: string; quantidade: number; preco_centavos: number };
export type ClientePedido = { nome: string; whatsapp: string; cidade: string | null; uf: string | null; observacao: string | null };
export type Mudanca = { variante_id: string; tipo: "indisponivel" | "quantidade" | "preco"; quantidade?: number; preco_centavos?: number };

export const UFS: readonly string[] = [
  "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA",
  "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO",
];

export function numeroPedido(n: number): string {
  return `#${String(n).padStart(4, "0")}`;
}

export function linhaItem(i: ItemMensagem): string {
  return `• ${i.produto_codigo ?? i.produto_nome} - ${i.cor_nome} - ${i.tamanho}(*${i.quantidade})`;
}

export function resumoTotal(itens: ItemMensagem[]): string {
  const pecas = itens.reduce((s, i) => s + i.quantidade, 0);
  const total = itens.reduce((s, i) => s + i.quantidade * i.preco_centavos, 0);
  return `${pecas} ${pecas === 1 ? "peça" : "peças"} · ${formatarPreco(total)}`;
}

export function mensagemPedido(p: { numero: number; lojaNome: string; cliente: ClientePedido; itens: ItemMensagem[] }): string {
  const { cliente: c } = p;
  const num = numeroPedido(p.numero);
  const local = [c.cidade, c.uf].filter(Boolean).join("/");
  return [
    `*Pedido ${num} – ${p.lojaNome}*`,
    `Cliente: ${c.nome} · ${formatarWhatsapp(c.whatsapp)}`,
    ...(local ? [`Cidade: ${local}`] : []),
    "",
    ...p.itens.map(linhaItem),
    "",
    `Total: ${resumoTotal(p.itens)}`,
    ...(c.observacao ? [`Obs.: ${c.observacao}`] : []),
    "_Valores sujeitos à confirmação da loja._",
    `Pedido ${num}`,
  ].join("\n");
}

export function mensagemAviso(
  tipo: "ajuste" | "confirmacao" | "cancelamento",
  p: { numero: number; lojaNome: string; clienteNome: string; itens: ItemMensagem[] },
): string {
  const oi = `Oi, ${p.clienteNome.trim().split(/\s+/)[0]}!`;
  const pedido = `${numeroPedido(p.numero)} na ${p.lojaNome}`;
  if (tipo === "confirmacao") return `${oi} Seu pedido ${pedido} foi confirmado e já está em separação. Total: ${resumoTotal(p.itens)}.`;
  if (tipo === "cancelamento") return `${oi} Seu pedido ${pedido} foi cancelado. Se quiser, é só chamar por aqui.`;
  return [
    `${oi} Precisei ajustar seu pedido ${pedido}. Ficou assim:`, "",
    ...p.itens.map(linhaItem), "",
    `Total: ${resumoTotal(p.itens)}`, "", "Pode confirmar se está tudo certo?",
  ].join("\n");
}

export function linkWhatsapp(numeroLoja: string, texto: string): string {
  return `https://wa.me/${numeroLoja}?text=${encodeURIComponent(texto)}`;
}

type Entrada = { nome: unknown; whatsapp: unknown; cidade: unknown; uf: unknown; observacao: unknown };

const texto = (v: unknown): string => (typeof v === "string" ? v.trim() : "");
const ouNulo = (v: unknown): string | null => texto(v) || null;

export function validarCliente(e: Entrada): { ok: true; cliente: ClientePedido } | { ok: false; erros: Partial<Record<keyof ClientePedido, string>> } {
  const erros: Partial<Record<keyof ClientePedido, string>> = {};
  const nome = texto(e.nome);
  const bruto = texto(e.whatsapp);
  const whatsapp = normalizarWhatsapp(bruto);
  const cidade = ouNulo(e.cidade);
  const uf = ouNulo(e.uf);
  const observacao = ouNulo(e.observacao);
  if (nome.length < 2 || nome.length > 80) erros.nome = "Informe seu nome (2 a 80 letras).";
  if (!whatsapp) erros.whatsapp = "Informe um WhatsApp com DDD, ex.: (11) 98888-7777.";
  if (cidade && cidade.length > 60) erros.cidade = "Cidade com até 60 letras.";
  if (uf && !UFS.includes(uf)) erros.uf = "Escolha um estado da lista.";
  if (observacao && observacao.length > 500) erros.observacao = "Observação com até 500 letras.";
  if (Object.keys(erros).length > 0 || !whatsapp) return { ok: false, erros };
  return { ok: true, cliente: { nome, whatsapp, cidade, uf, observacao } };
}

export function textoMudanca(m: Mudanca, nome: string, precoAntigo: number): string {
  if (m.tipo === "indisponivel") return `${nome} esgotou e saiu do pedido.`;
  if (m.tipo === "quantidade") return `${nome}: só restam ${m.quantidade} (ajustamos seu carrinho).`;
  return `${nome} mudou de ${formatarPreco(precoAntigo)} para ${formatarPreco(m.preco_centavos ?? 0)}.`;
}
