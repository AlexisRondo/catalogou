// Fronteira de segurança + serviço externo: único ponto que lê PEDIDO_SEGREDO e chama a RPC criar_pedido.
import "server-only";
import { createHmac } from "node:crypto";
import { criarClienteAnonimo } from "@/lib/supabase/anonimo";
import { linkWhatsapp, mensagemPedido, type ClientePedido, type ItemMensagem, type Mudanca } from "./pedido";

export type ResultadoEnvio =
  | { ok: true; numero: number; link: string }
  | { ok: false; motivo: "mudancas"; mudancas: Mudanca[] }
  | { ok: false; motivo: "minimo" | "limite" | "loja" | "invalido" | "erro"; mensagem: string };

const GENERICA = "Não foi possível enviar o pedido. Tente novamente.";
const MENSAGENS = {
  minimo: "O pedido não atinge o mínimo da loja.",
  limite: "Muitos pedidos em pouco tempo. Tente de novo mais tarde ou fale com a loja pelo WhatsApp.",
  loja: "Esta loja não está recebendo pedidos agora.",
  invalido: GENERICA,
} as const;

// Guarda só o HMAC do IP (nunca o IP) para o limite por origem.
// Na Vercel o x-forwarded-for é sobrescrito com o IP real da cliente (docs "Request headers"), então o primeiro valor é confiável lá.
export function origemDoPedido(cabecalhos: Headers, segredo: string): string {
  const ip = cabecalhos.get("x-forwarded-for")?.split(",")[0].trim() || cabecalhos.get("x-real-ip")?.trim() || "local";
  return createHmac("sha256", segredo).update(ip).digest("hex");
}

type Entrada = { lojaId: string; chave: string; cliente: ClientePedido; itens: { varianteId: string; quantidade: number; precoCentavos: number }[] };

type Resposta =
  | { ok: true; numero: number; loja_nome: string; loja_whatsapp: string; cliente: ClientePedido; itens: ItemMensagem[] }
  | { ok: false; motivo: "mudancas"; mudancas: Mudanca[] }
  | { ok: false; motivo: "minimo" | "limite" | "loja" | "invalido" };

export async function criarPedido(entrada: Entrada, cabecalhos: Headers): Promise<ResultadoEnvio> {
  const erro: ResultadoEnvio = { ok: false, motivo: "erro", mensagem: GENERICA };
  const segredo = process.env.PEDIDO_SEGREDO;
  if (!segredo || segredo.length < 32) {
    console.error("PEDIDO_SEGREDO ausente ou curto (mínimo 32 caracteres)");
    return erro;
  }
  const { data, error } = await criarClienteAnonimo().rpc("criar_pedido", {
    p_segredo: segredo,
    p_loja_id: entrada.lojaId,
    p_chave: entrada.chave,
    p_origem: origemDoPedido(cabecalhos, segredo),
    p_cliente: entrada.cliente,
    p_itens: entrada.itens.map((i) => ({ variante_id: i.varianteId, quantidade: i.quantidade, preco_centavos: i.precoCentavos })),
  });
  if (error || !data) {
    console.error("criar_pedido falhou", error);
    return erro;
  }
  const r = data as Resposta;
  if (r.ok) {
    // Cliente gravada no pedido: num reenvio idempotente a mensagem repete o pedido original, não o formulário atual.
    const texto = mensagemPedido({ numero: r.numero, lojaNome: r.loja_nome, cliente: r.cliente, itens: r.itens.map((i) => ({ ...i, produto_codigo: i.produto_codigo ?? null })) });
    return { ok: true, numero: r.numero, link: linkWhatsapp(r.loja_whatsapp, texto) };
  }
  if (r.motivo === "mudancas") return r;
  return { ok: false, motivo: r.motivo, mensagem: MENSAGENS[r.motivo] ?? GENERICA };
}
