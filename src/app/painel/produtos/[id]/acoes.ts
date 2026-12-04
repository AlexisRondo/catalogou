"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { lerCodigo } from "@/lib/codigo";
import { MAX_CARACTERES_TAMANHO, MAX_TAMANHOS, lerGradeLivre } from "@/lib/grade";
import { invalidarVitrine } from "@/lib/invalidar";
import { paraCentavos } from "@/lib/preco";
import { apagarImagens, caminhosDaFoto } from "@/lib/storage";
import type { Estado } from "../../../(conta)/acoes";
import { idValido, usuarioELoja } from "../../sessao";

const GENERICO = "Não foi possível concluir. Tente novamente.";
const NAO_ENCONTRADO = "Produto não encontrado. Atualize a página.";

// `aviso`: tamanhos com estoque que sairiam (`perdidos`); a tela pede confirmação e reenvia essa lista em `confirmados`.
export type EstadoDados = (NonNullable<Estado> & { aviso?: string; perdidos?: string[]; voltou?: boolean }) | undefined;

function texto(form: FormData, campo: string): string {
  const v = form.get(campo);
  return typeof v === "string" ? v : "";
}

export async function salvarDados(_: EstadoDados, form: FormData): Promise<EstadoDados> {
  const id = texto(form, "id");
  if (!idValido(id)) return { erro: NAO_ENCONTRADO };
  const nome = texto(form, "nome").trim();
  if (nome.length < 2 || nome.length > 80) return { erro: "O nome precisa ter de 2 a 80 caracteres." };
  const categoriaId = texto(form, "categoria_id");
  if (!idValido(categoriaId)) return { erro: "Escolha uma categoria." };
  const preco = paraCentavos(texto(form, "preco"));
  if (preco === null) return { erro: "Informe o preço em reais, por exemplo 129,90." };
  const descricao = texto(form, "descricao").replace(/\r\n/g, "\n");
  if (descricao.length > 1000) return { erro: "A descrição pode ter até 1000 caracteres." };
  const tamanhos = lerGradeLivre(texto(form, "tamanhos"));
  if (tamanhos.some((t) => t.length > MAX_CARACTERES_TAMANHO)) {
    return { erro: `Cada tamanho pode ter até ${MAX_CARACTERES_TAMANHO} caracteres.` };
  }
  const lidoCodigo = lerCodigo(texto(form, "codigo"));
  if (!lidoCodigo.ok) return { erro: lidoCodigo.erro };
  const codigo = lidoCodigo.codigo;
  const destaque = form.get("destaque") === "on";
  // Só os campos que a lojista mudou nesta tela são gravados: os outros podem ter mudado em outro aparelho.
  const mudados = texto(form, "mudados").split(",");
  const mudou = (campo: string) => mudados.includes(campo);

  const { supabase, loja } = await usuarioELoja(`/painel/produtos/${id}`);
  const { data: atual, error: erroBusca } = await supabase
    .from("produtos").select("tamanhos, categoria_id").eq("id", id).eq("loja_id", loja.id).maybeSingle();
  if (erroBusca) return { erro: GENERICO };
  if (!atual) return { erro: NAO_ENCONTRADO };

  // Tamanhos que saem levam o estoque junto: pede confirmação antes se algum tem estoque.
  const removidos = mudou("tamanhos") ? atual.tamanhos.filter((t) => !tamanhos.includes(t)) : [];
  if (removidos.length > 0) {
    const { data: cores, error: erroCores } = await supabase
      .from("cores").select("id").eq("produto_id", id).eq("loja_id", loja.id);
    if (erroCores) return { erro: GENERICO };
    if (cores.length > 0) {
      const { data: comEstoque, error: erroEstoque } = await supabase
        .from("variantes").select("tamanho").eq("loja_id", loja.id)
        .in("cor_id", cores.map((c) => c.id)).in("tamanho", removidos).gt("estoque", 0);
      if (erroEstoque) return { erro: GENERICO };
      const perdidos = removidos.filter((t) => comEstoque.some((v) => v.tamanho === t));
      // Só pula o aviso se TODO tamanho que perde estoque agora já foi confirmado pela lojista.
      const confirmados = texto(form, "confirmados").split(",").filter(Boolean);
      if (perdidos.some((t) => !confirmados.includes(t))) {
        return { aviso: `Os tamanhos ${perdidos.join(", ")} sairão e o estoque deles será perdido.`, perdidos };
      }
    }
  }

  // Mudou de categoria: vai para o fim da nova (ordem = maior ordem de lá + 1).
  let ordem: { ordem: number } | Record<string, never> = {};
  if (mudou("categoria_id") && atual.categoria_id !== categoriaId) {
    const { data: ultimo, error: erroOrdem } = await supabase
      .from("produtos").select("ordem").eq("categoria_id", categoriaId).eq("loja_id", loja.id)
      .order("ordem", { ascending: false }).limit(1).maybeSingle();
    if (erroOrdem) return { erro: GENERICO };
    ordem = { ordem: ultimo ? ultimo.ordem + 1 : 0 };
  }

  const antes = await statusDo(supabase, loja.id, id);
  const { data, error } = await supabase
    .from("produtos")
    .update({
      ...(mudou("nome") && { nome }),
      ...(mudou("categoria_id") && { categoria_id: categoriaId }),
      ...(mudou("preco") && { preco_centavos: preco }),
      ...(mudou("descricao") && { descricao }),
      ...(mudou("tamanhos") && { tamanhos }),
      ...(mudou("destaque") && { destaque }),
      ...(mudou("codigo") && { codigo }),
      ...ordem,
    })
    .eq("id", id).eq("loja_id", loja.id).select("id");
  if (error) {
    if (error.code === "23505") return { erro: `Já existe um produto com o código ${codigo}.` };
    if (error.code === "23503") return { erro: "Categoria não encontrada. Atualize a página." };
    if (error.code === "23514") return { erro: `Confira os dados. Use no máximo ${MAX_TAMANHOS} tamanhos.` };
    return { erro: GENERICO };
  }
  if (!data?.length) return { erro: NAO_ENCONTRADO };
  const depois = await statusDo(supabase, loja.id, id);
  invalidarVitrine(loja.id);
  refresh();
  return { ok: "Produto salvo.", voltou: antes === "publicado" && depois === "rascunho" };
}

export async function apagarProduto(id: string): Promise<Estado> {
  if (!idValido(id)) return { erro: NAO_ENCONTRADO };
  const { supabase, loja } = await usuarioELoja(`/painel/produtos/${id}`);

  const { data: existe, error: erroBusca } = await supabase
    .from("produtos").select("id").eq("id", id).eq("loja_id", loja.id).maybeSingle();
  if (erroBusca) return { erro: GENERICO };
  if (!existe) return { erro: NAO_ENCONTRADO };

  // Os caminhos são lidos antes (a linha, em cascata, os leva junto); os arquivos só saem depois que o banco apagou.
  const { data: cores, error: erroFotos } = await supabase
    .from("cores").select("fotos(caminho)").eq("produto_id", id).eq("loja_id", loja.id);
  if (erroFotos) return { erro: GENERICO };

  const { data, error } = await supabase.from("produtos").delete().eq("id", id).eq("loja_id", loja.id).select("id");
  if (error) return { erro: GENERICO };
  if (!data?.length) return { erro: NAO_ENCONTRADO };
  await limparStorage(supabase, cores.flatMap((c) => c.fotos.flatMap((f) => caminhosDaFoto(f.caminho))));
  invalidarVitrine(loja.id);
  redirect("/painel/produtos");
}

// ---------------------------------------------------------------------------
// Cores, fotos, estoque e publicação
// ---------------------------------------------------------------------------

// `voltou`: o banco devolveu o produto publicado para rascunho (ficou sem foto ou sem tamanho).
export type EstadoCor = (NonNullable<Estado> & { voltou?: boolean }) | undefined;

const MAX_FOTOS = 5;
const HEX = /^#[0-9a-f]{6}$/;
const NOME_FOTO = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(webp|jpg)$/i;
type Cliente = Awaited<ReturnType<typeof usuarioELoja>>["supabase"];

function lerCor(nome: string, hex: string): { nome: string; hex: string } | string {
  const n = typeof nome === "string" ? nome.trim() : "";
  if (n.length < 1 || n.length > 30) return "O nome da cor precisa ter de 1 a 30 caracteres.";
  const h = typeof hex === "string" ? hex.toLowerCase() : "";
  if (!HEX.test(h)) return "Escolha uma cor válida.";
  return { nome: n, hex: h };
}

async function statusDo(supabase: Cliente, lojaId: string, produtoId: string): Promise<string | null> {
  const { data } = await supabase.from("produtos").select("status").eq("id", produtoId).eq("loja_id", lojaId).maybeSingle();
  return data?.status ?? null;
}

// Compara com o status de antes: o banco rebaixa o produto sozinho quando ele fica incompleto.
async function resultado(supabase: Cliente, lojaId: string, produtoId: string, antes: string | null, ok: string): Promise<EstadoCor> {
  const depois = await statusDo(supabase, lojaId, produtoId);
  invalidarVitrine(lojaId);
  refresh();
  return { ok, voltou: antes === "publicado" && depois === "rascunho" };
}

async function limparStorage(supabase: Cliente, caminhos: string[]) {
  try {
    await apagarImagens(supabase, caminhos);
  } catch (e) {
    console.error("Falha ao apagar fotos no Storage", e);
  }
}

export async function adicionarCor(produtoId: string, nome: string, hex: string): Promise<EstadoCor> {
  if (!idValido(produtoId)) return { erro: NAO_ENCONTRADO };
  const cor = lerCor(nome, hex);
  if (typeof cor === "string") return { erro: cor };
  const { supabase, loja } = await usuarioELoja(`/painel/produtos/${produtoId}`);
  const { data: ultima, error: erroOrdem } = await supabase
    .from("cores").select("ordem").eq("produto_id", produtoId).eq("loja_id", loja.id)
    .order("ordem", { ascending: false }).limit(1).maybeSingle();
  if (erroOrdem) return { erro: GENERICO };
  // As variantes (uma por tamanho) nascem por trigger no banco.
  const { error } = await supabase.from("cores").insert({ loja_id: loja.id, produto_id: produtoId, ...cor, ordem: ultima ? ultima.ordem + 1 : 0 });
  if (error) return { erro: error.code === "23503" ? NAO_ENCONTRADO : GENERICO };
  invalidarVitrine(loja.id);
  refresh();
  return { ok: "Cor adicionada." };
}

export async function salvarCor(corId: string, nome: string, hex: string): Promise<EstadoCor> {
  if (!idValido(corId)) return { erro: NAO_ENCONTRADO };
  const cor = lerCor(nome, hex);
  if (typeof cor === "string") return { erro: cor };
  const { supabase, loja } = await usuarioELoja("/painel/produtos");
  const { data, error } = await supabase.from("cores").update(cor).eq("id", corId).eq("loja_id", loja.id).select("id");
  if (error) return { erro: GENERICO };
  if (!data?.length) return { erro: NAO_ENCONTRADO };
  invalidarVitrine(loja.id);
  refresh();
  return { ok: "Cor salva." };
}

export async function apagarCor(corId: string): Promise<EstadoCor> {
  if (!idValido(corId)) return { erro: NAO_ENCONTRADO };
  const { supabase, loja } = await usuarioELoja("/painel/produtos");
  const { data: cor, error: erroBusca } = await supabase
    .from("cores").select("produto_id, fotos(caminho)").eq("id", corId).eq("loja_id", loja.id).maybeSingle();
  if (erroBusca) return { erro: GENERICO };
  if (!cor) return { erro: NAO_ENCONTRADO };
  const antes = await statusDo(supabase, loja.id, cor.produto_id);
  const { data, error } = await supabase.from("cores").delete().eq("id", corId).eq("loja_id", loja.id).select("id");
  if (error) return { erro: GENERICO };
  if (!data?.length) return { erro: NAO_ENCONTRADO };
  await limparStorage(supabase, cor.fotos.flatMap((f) => caminhosDaFoto(f.caminho)));
  return resultado(supabase, loja.id, cor.produto_id, antes, "Cor apagada.");
}

// O navegador já enviou o arquivo; aqui o caminho é revalidado inteiro antes de gravar a linha.
export async function registrarFoto(produtoId: string, corId: string, caminho: string): Promise<EstadoCor> {
  if (!idValido(produtoId) || !idValido(corId) || typeof caminho !== "string") return { erro: NAO_ENCONTRADO };
  const { supabase, loja } = await usuarioELoja(`/painel/produtos/${produtoId}`);
  const prefixo = `${loja.id}/${produtoId}/${corId}/`;
  const nome = caminho.slice(prefixo.length);
  if (!caminho.startsWith(prefixo) || caminho.includes("..") || !NOME_FOTO.test(nome)) return { erro: GENERICO };

  // A partir daqui o objeto é da própria dona: qualquer falha o apaga para não deixar arquivo órfão.
  async function falhar(erro: string): Promise<EstadoCor> {
    await limparStorage(supabase, caminhosDaFoto(caminho));
    return { erro };
  }
  const { data: cor, error: erroCor } = await supabase
    .from("cores").select("id").eq("id", corId).eq("produto_id", produtoId).eq("loja_id", loja.id).maybeSingle();
  if (erroCor || !cor) return falhar(erroCor ? GENERICO : NAO_ENCONTRADO);

  // Os 3 arquivos (1200, 800 e 160) precisam existir antes de gravar a linha.
  const { data: objetos } = await supabase.storage.from("fotos").list(prefixo.slice(0, -1), { search: nome.slice(0, nome.lastIndexOf(".")) });
  const nomes = caminhosDaFoto(caminho).map((c) => c.slice(prefixo.length));
  if (!objetos || !nomes.every((n) => objetos.some((o) => o.name === n))) return falhar(GENERICO);

  const { data: fotos, error: erroFotos } = await supabase.from("fotos").select("ordem").eq("cor_id", corId).eq("loja_id", loja.id);
  if (erroFotos) return falhar(GENERICO);
  if (fotos.length >= MAX_FOTOS) return falhar("Máximo de 5 fotos por cor.");
  const usadas = new Set(fotos.map((f) => f.ordem));
  const ordem = [0, 1, 2, 3, 4].find((o) => !usadas.has(o));
  if (ordem === undefined) return falhar("Máximo de 5 fotos por cor.");

  const { error } = await supabase.from("fotos").insert({ loja_id: loja.id, cor_id: corId, caminho, ordem });
  if (error) return falhar(error.code === "23505" ? "Outra foto foi enviada ao mesmo tempo. Tente novamente." : GENERICO);
  invalidarVitrine(loja.id);
  refresh();
  return { ok: "Foto adicionada." };
}

export async function removerFoto(fotoId: string): Promise<EstadoCor> {
  if (!idValido(fotoId)) return { erro: NAO_ENCONTRADO };
  const { supabase, loja } = await usuarioELoja("/painel/produtos");
  const { data: foto, error: erroBusca } = await supabase
    .from("fotos").select("caminho, cor_id, cores(produto_id)").eq("id", fotoId).eq("loja_id", loja.id).maybeSingle();
  if (erroBusca) return { erro: GENERICO };
  if (!foto || !foto.cores) return { erro: NAO_ENCONTRADO };
  const produtoId = foto.cores.produto_id;
  const antes = await statusDo(supabase, loja.id, produtoId);
  const { error } = await supabase.from("fotos").delete().eq("id", fotoId).eq("loja_id", loja.id);
  if (error) return { erro: GENERICO };
  await limparStorage(supabase, caminhosDaFoto(foto.caminho));

  // Fecha o buraco na ordem (a capa é sempre a ordem 0): sobe cada foto para a menor posição livre.
  const { data: restantes } = await supabase.from("fotos").select("id, ordem").eq("cor_id", foto.cor_id).order("ordem").order("id");
  for (const [i, f] of (restantes ?? []).entries()) {
    if (f.ordem !== i) await supabase.from("fotos").update({ ordem: i }).eq("id", f.id).eq("loja_id", loja.id);
  }
  return resultado(supabase, loja.id, produtoId, antes, "Foto removida.");
}

export async function tornarCapa(fotoId: string): Promise<EstadoCor> {
  if (!idValido(fotoId)) return { erro: NAO_ENCONTRADO };
  const { supabase, loja } = await usuarioELoja("/painel/produtos");
  const { error } = await supabase.rpc("fotos_tornar_capa", { p_foto: fotoId });
  if (error) return { erro: error.code === "P0002" ? NAO_ENCONTRADO : GENERICO };
  invalidarVitrine(loja.id);
  refresh();
  return { ok: "Capa atualizada." };
}

export type ItemEstoque = { id: string; estoque: number; voltaEmBreve: boolean; esperado: number };

export async function salvarEstoque(produtoId: string, itens: ItemEstoque[]): Promise<Estado> {
  if (!idValido(produtoId) || !Array.isArray(itens)) return { erro: NAO_ENCONTRADO };
  for (const i of itens) {
    if (!i || !idValido(i.id) || !Number.isInteger(i.estoque) || i.estoque < 0 || i.estoque > 99999 || !Number.isInteger(i.esperado) || i.esperado < 0 || i.esperado > 99999) {
      return { erro: "O estoque precisa ser um número inteiro de 0 a 99999." };
    }
  }
  if (new Set(itens.map((i) => i.id)).size !== itens.length) return { erro: GENERICO };

  const { supabase, loja } = await usuarioELoja(`/painel/produtos/${produtoId}`);
  const { data: cores, error: erroCores } = await supabase
    .from("cores").select("id").eq("produto_id", produtoId).eq("loja_id", loja.id);
  if (erroCores) return { erro: GENERICO };
  if (!cores.length) return { erro: NAO_ENCONTRADO };
  const { data: variantes, error: erroVar } = await supabase
    .from("variantes").select("id").eq("loja_id", loja.id).in("cor_id", cores.map((c) => c.id));
  if (erroVar) return { erro: GENERICO };
  const permitidos = new Set(variantes.map((v) => v.id));
  if (itens.some((i) => !permitidos.has(i.id))) return { erro: "A grade mudou. Atualize a página." };

  // Cada update só vale se o estoque ainda for o que a tela viu (Q7).
  const resultados = await Promise.all(itens.map((i) =>
    supabase.from("variantes")
      .update({ estoque: i.estoque, volta_em_breve: i.estoque > 0 ? false : i.voltaEmBreve === true })
      .eq("id", i.id).eq("loja_id", loja.id).eq("estoque", i.esperado).select("id"),
  ));
  // Mesmo em falha parcial, alguns updates podem ter passado: a vitrine precisa ser invalidada antes de devolver o erro.
  invalidarVitrine(loja.id);
  if (resultados.some((r) => r.error)) return { erro: GENERICO };
  const recusados = itens.filter((_, n) => !resultados[n].data?.length);
  if (recusados.length) {
    // A página é atualizada: a tabela volta a mostrar o estoque atual (que vira o novo esperado).
    refresh();
    const { data: atuais, error: erroLeitura } = await supabase
      .from("variantes").select("id, estoque, tamanho, cores(nome)").eq("loja_id", loja.id).in("id", recusados.map((i) => i.id));
    if (erroLeitura) return { erro: GENERICO };
    if (atuais.length < recusados.length) return { erro: "Item não encontrado. Atualize a página." };
    // Diz qual cor e tamanho mudou ("Azul · M: o estoque mudou para 9.") e se o resto foi salvo.
    const mudancas = atuais.map((a) => `${a.cores?.nome ?? ""} · ${a.tamanho}: o estoque mudou para ${a.estoque}.`).join(" ");
    const salvos = recusados.length < itens.length ? " Os outros foram salvos." : "";
    return { erro: `${mudancas} Confira e salve de novo.${salvos}` };
  }
  refresh();
  return { ok: "Estoque salvo." };
}

export async function alterarPublicacao(produtoId: string, publicar: boolean): Promise<Estado> {
  if (!idValido(produtoId)) return { erro: NAO_ENCONTRADO };
  const { supabase, loja } = await usuarioELoja(`/painel/produtos/${produtoId}`);
  const { data, error } = await supabase
    .from("produtos").update({ status: publicar ? "publicado" : "rascunho" }).eq("id", produtoId).eq("loja_id", loja.id).select("id");
  if (error) {
    if (error.code === "23514") return { erro: "Para publicar, cadastre pelo menos uma cor com foto e um tamanho." };
    return { erro: GENERICO };
  }
  if (!data?.length) return { erro: NAO_ENCONTRADO };
  invalidarVitrine(loja.id);
  refresh();
  return { ok: publicar ? "Peça publicada na revista." : "Peça fora da revista." };
}
