"use server";

import { refresh } from "next/cache";
import { CORES_DESTAQUE } from "@/lib/cores";
import { invalidarVitrine } from "@/lib/invalidar";
import { paraCentavos } from "@/lib/preco";
import { apagarImagens } from "@/lib/storage";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import type { Estado } from "../../(conta)/acoes";
import { usuarioELoja } from "../sessao";

const GENERICO = "Não foi possível concluir. Tente novamente.";
const CAMINHO_LOGO = /^[0-9a-f-]{36}\/logo\/[0-9a-f-]{36}\.(webp|jpg)$/;

function texto(form: FormData, campo: string): string {
  const v = form.get(campo);
  return typeof v === "string" ? v : "";
}

export async function salvarConfiguracoes(_: Estado, form: FormData): Promise<Estado> {
  // CRLF -> LF: o navegador envia quebras CRLF e o limite conta caracteres.
  const informacoes = texto(form, "informacoes").replace(/\r\n/g, "\n");
  if (informacoes.length > 2000) return { erro: "As informações podem ter até 2000 caracteres." };

  const cor = texto(form, "cor_destaque");
  if (!Object.hasOwn(CORES_DESTAQUE, cor)) return { erro: "Escolha uma das cores de destaque da lista." };

  const tipo = texto(form, "minimo_tipo");
  let minimo: { pedido_minimo_tipo: string | null; pedido_minimo_valor: number | null };
  if (tipo === "pecas") {
    const t = texto(form, "minimo_valor").trim();
    const n = /^\d{1,6}$/.test(t) ? Number(t) : 0;
    if (n < 1) return { erro: "Informe a quantidade mínima de peças (um número inteiro maior que zero)." };
    minimo = { pedido_minimo_tipo: "pecas", pedido_minimo_valor: n };
  } else if (tipo === "valor") {
    const c = paraCentavos(texto(form, "minimo_valor"));
    if (c === null) return { erro: "Informe o valor mínimo em reais, por exemplo 300,00." };
    minimo = { pedido_minimo_tipo: "valor", pedido_minimo_valor: c };
  } else {
    minimo = { pedido_minimo_tipo: null, pedido_minimo_valor: null };
  }

  // Só os campos que a lojista mudou nesta tela são gravados: os outros podem ter mudado em outro aparelho.
  const mudados = texto(form, "mudados").split(",");
  const mudou = (campo: string) => mudados.includes(campo);

  const { supabase, loja } = await usuarioELoja("/painel/loja");
  const { error } = await supabase
    .from("lojas")
    .update({
      ...(mudou("informacoes") && { informacoes }),
      ...(mudou("cor_destaque") && { cor_destaque: cor }),
      ...(mudou("minimo") && minimo),
      ...(mudou("assistente_ligada") && { assistente_ligada: form.get("assistente_ligada") === "on" }),
    })
    .eq("id", loja.id);
  if (error) return { erro: GENERICO };
  invalidarVitrine(loja.id);
  refresh();
  return { ok: "Configurações salvas." };
}

// Falha ao limpar o Storage não desfaz o que já foi gravado: só registra.
async function limparStorage(supabase: Awaited<ReturnType<typeof criarClienteServidor>>, caminhos: string[]) {
  try {
    await apagarImagens(supabase, caminhos);
  } catch (e) {
    console.error("Falha ao apagar logo no Storage", e);
  }
}

// O navegador já enviou o arquivo; aqui o caminho é revalidado antes de gravar.
export async function salvarLogo(caminho: string): Promise<Estado> {
  const { supabase, loja } = await usuarioELoja("/painel/loja");
  if (!CAMINHO_LOGO.test(caminho) || caminho.includes("..") || !caminho.startsWith(`${loja.id}/logo/`)) {
    return { erro: GENERICO };
  }
  const nome = caminho.slice(caminho.lastIndexOf("/") + 1);
  const { data: objetos } = await supabase.storage.from("fotos").list(`${loja.id}/logo`, { search: nome });
  if (!objetos?.some((o) => o.name === nome)) return { erro: GENERICO };

  const { error } = await supabase.from("lojas").update({ logo_caminho: caminho }).eq("id", loja.id);
  if (error) {
    await limparStorage(supabase, [caminho]);
    return { erro: GENERICO };
  }
  if (loja.logo_caminho && loja.logo_caminho !== caminho) await limparStorage(supabase, [loja.logo_caminho]);
  invalidarVitrine(loja.id);
  refresh();
  return { ok: "Logo atualizada." };
}

export async function removerLogo(): Promise<Estado> {
  const { supabase, loja } = await usuarioELoja("/painel/loja");
  if (!loja.logo_caminho) return undefined;
  const { error } = await supabase.from("lojas").update({ logo_caminho: null }).eq("id", loja.id);
  if (error) return { erro: GENERICO };
  await limparStorage(supabase, [loja.logo_caminho]);
  invalidarVitrine(loja.id);
  refresh();
  return { ok: "Logo removida." };
}
