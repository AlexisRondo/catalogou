import type { DadosRevista, ProdutoRevista } from "@/lib/vitrine";
import { formatarPreco } from "@/lib/preco";
import { maxNoCarrinho, semEstoque, textoStatus } from "@/lib/status";
import type { DefinicaoFerramenta } from "./modelo";
import type { EventoAssistente, ItemCartao } from "./eventos";

// Regra de negócio fixa: as ferramentas só leem a vitrine pública da loja (status, nunca quantidade acima de 4).
export type ContextoFerramentas = { dados: DadosRevista; carrinho: Map<string, number> };
export type SaidaFerramenta = { conteudo: string; erro?: true; evento?: EventoAssistente; recusa?: true };

const MAX_PRODUTOS = 8;

export function normalizar(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
}

const ok = (dados: unknown, extra: Omit<SaidaFerramenta, "conteudo"> = {}): SaidaFerramenta => ({ conteudo: JSON.stringify(dados), ...extra });
const erro = (mensagem: string): SaidaFerramenta => ({ conteudo: JSON.stringify({ erro: mensagem }), erro: true });
const invalida = () => erro("entrada inválida");

type Objeto = Record<string, unknown>;
const ehObjeto = (x: unknown): x is Objeto => typeof x === "object" && x !== null && !Array.isArray(x);
// Texto opcional com limite; undefined = ausente; null = inválido.
function textoOpc(o: Objeto, chave: string, max: number): string | undefined | null {
  const x = o[chave];
  if (x === undefined) return undefined;
  return typeof x === "string" && x.length <= max ? x : null;
}

function resumo(p: ProdutoRevista, dados: DadosRevista, cores = p.cores) {
  return {
    id: p.id,
    nome: p.nome,
    preco: formatarPreco(p.preco_centavos),
    categoria: dados.categorias.find((c) => c.id === p.categoria_id)?.nome ?? "",
    destaque: p.destaque,
    novidade: p.novidade,
    cores: cores.map((c) => ({
      id: c.id,
      nome: c.nome,
      tamanhos: c.variantes.map((v) => ({ tamanho: v.tamanho, status: textoStatus(v.status, v.quantidade) })),
    })),
  };
}

function lista(produtos: ProdutoRevista[], dados: DadosRevista, cores?: (p: ProdutoRevista) => ProdutoRevista["cores"]): SaidaFerramenta {
  return ok({ total: produtos.length, produtos: produtos.slice(0, MAX_PRODUTOS).map((p) => resumo(p, dados, cores?.(p))) });
}

function buscar(entrada: unknown, { dados }: ContextoFerramentas): SaidaFerramenta {
  if (!ehObjeto(entrada)) return invalida();
  const texto = textoOpc(entrada, "texto", 80);
  const categoria = textoOpc(entrada, "categoria", 60);
  const cor = textoOpc(entrada, "cor", 40);
  const tamanho = textoOpc(entrada, "tamanho", 10);
  if (texto === null || categoria === null || cor === null || tamanho === null) return invalida();

  const palavras = normalizar(texto ?? "").split(" ").filter((w) => w.length >= 2);
  const cat = categoria ? normalizar(categoria) : "";
  const corN = cor ? normalizar(cor) : "";
  const tam = tamanho ? tamanho.trim().toLowerCase() : "";
  const nomeCategoria = new Map(dados.categorias.map((c) => [c.id, normalizar(c.nome)]));
  const coresFiltradas = new Map<string, ProdutoRevista["cores"]>();

  const achados = dados.produtos.filter((p) => {
    const catNome = nomeCategoria.get(p.categoria_id) ?? "";
    if (cat && !catNome.includes(cat)) return false;
    const palheiro = normalizar([p.nome, p.descricao, catNome, ...p.cores.map((c) => c.nome)].join(" "));
    for (const w of palavras) {
      if (!palheiro.includes(w) && !(w.length > 3 && w.endsWith("s") && palheiro.includes(w.slice(0, -1)))) return false;
    }
    let cores = p.cores;
    if (corN) cores = cores.filter((c) => normalizar(c.nome).includes(corN));
    if (tam) {
      cores = cores.filter((c) => c.variantes.some((v) => v.tamanho.toLowerCase() === tam && (v.status === "disponivel" || v.status === "ultimas")));
    }
    if (cores.length === 0) return false;
    coresFiltradas.set(p.id, cores);
    return true;
  });
  return lista(achados, dados, (p) => (corN ? coresFiltradas.get(p.id) : undefined) ?? p.cores);
}

function detalhes(entrada: unknown, { dados }: ContextoFerramentas): SaidaFerramenta {
  if (!ehObjeto(entrada) || typeof entrada.produto_id !== "string") return invalida();
  const p = dados.produtos.find((x) => x.id === entrada.produto_id);
  if (!p) return erro("produto não encontrado");
  return ok({ ...resumo(p, dados), descricao: p.descricao.slice(0, 500) });
}

function mostrar(entrada: unknown, { dados }: ContextoFerramentas): SaidaFerramenta {
  if (!ehObjeto(entrada) || !Array.isArray(entrada.itens) || entrada.itens.length < 1 || entrada.itens.length > 6) return invalida();
  const itens: ItemCartao[] = [];
  for (const it of entrada.itens) {
    if (!ehObjeto(it) || typeof it.produto_id !== "string") return invalida();
    if (it.cor_id !== undefined && typeof it.cor_id !== "string") return invalida();
    if (it.tamanho !== undefined && typeof it.tamanho !== "string") return invalida();
    const p = dados.produtos.find((x) => x.id === it.produto_id);
    if (!p) continue;
    const c = typeof it.cor_id === "string" ? p.cores.find((x) => x.id === it.cor_id) : undefined;
    const t = c && typeof it.tamanho === "string" ? c.variantes.find((v) => v.tamanho === it.tamanho) : undefined;
    itens.push({ produtoId: p.id, corId: c?.id ?? null, tamanho: t?.tamanho ?? null });
  }
  const dado = { mostrados: itens.length, ignorados: entrada.itens.length - itens.length };
  return itens.length > 0 ? ok(dado, { evento: { tipo: "produtos", itens } }) : ok(dado);
}

function adicionar(entrada: unknown, ctx: ContextoFerramentas): SaidaFerramenta {
  if (!ehObjeto(entrada) || typeof entrada.produto_id !== "string" || typeof entrada.cor_id !== "string" || typeof entrada.tamanho !== "string") return invalida();
  const q = entrada.quantidade ?? 1;
  if (typeof q !== "number" || !Number.isInteger(q) || q < 1 || q > 20) return invalida();

  const p = ctx.dados.produtos.find((x) => x.id === entrada.produto_id);
  const c = p?.cores.find((x) => x.id === entrada.cor_id);
  if (!p || !c) return erro("produto ou cor não encontrados");
  const v = c.variantes.find((x) => x.tamanho.toLowerCase() === (entrada.tamanho as string).trim().toLowerCase());
  if (!v) return erro(`Esse tamanho não existe nesta cor. Tamanhos: ${c.variantes.map((x) => x.tamanho).join(", ")}`);
  if (semEstoque(v.status)) return erro(`Não dá para adicionar: ${textoStatus(v.status, v.quantidade)}`);

  const livre = maxNoCarrinho(v.status, v.quantidade) - (ctx.carrinho.get(v.id) ?? 0);
  if (livre < 1) return erro("A cliente já tem o máximo disponível desta peça no carrinho");
  const quantidade = Math.min(q, livre);
  ctx.carrinho.set(v.id, (ctx.carrinho.get(v.id) ?? 0) + quantidade);
  return ok(
    { adicionado: `${p.nome} · ${c.nome} · ${v.tamanho}`, quantidade },
    { evento: { tipo: "carrinho", varianteId: v.id, produtoId: p.id, corId: c.id, quantidade } },
  );
}

const obj = (propriedades: Record<string, unknown> = {}, required: string[] = []) => ({ type: "object", properties: propriedades, required, additionalProperties: false });

export const FERRAMENTAS: DefinicaoFerramenta[] = [
  {
    nome: "buscar_produtos",
    descricao: "Procura produtos da loja por palavra, categoria, cor ou tamanho. Use sempre que a cliente pedir ou descrever uma peça. Devolve até 8.",
    esquema: obj({
      texto: { type: "string", maxLength: 80 },
      categoria: { type: "string", maxLength: 60 },
      cor: { type: "string", maxLength: 40 },
      tamanho: { type: "string", maxLength: 10 },
    }),
  },
  { nome: "ver_destaques", descricao: "Lista os produtos em destaque da loja. Use quando a cliente pedir sugestões ou os mais procurados.", esquema: obj() },
  { nome: "ver_novidades", descricao: "Lista as novidades da loja. Use quando a cliente perguntar o que chegou de novo.", esquema: obj() },
  {
    nome: "detalhes_produto",
    descricao: "Dá a descrição completa e a disponibilidade de um produto. Use quando a cliente quiser saber mais de uma peça.",
    esquema: obj({ produto_id: { type: "string" } }, ["produto_id"]),
  },
  { nome: "informacoes_loja", descricao: "Devolve as informações da loja (horário, endereço, pagamento, entrega). Use para dúvidas sobre a loja.", esquema: obj() },
  {
    nome: "mostrar_produtos",
    descricao: "Mostra cartões de produtos para a cliente na conversa (1 a 6). Use depois de achar peças; só aceita produtos devolvidos pelas outras ferramentas.",
    esquema: obj(
      {
        itens: {
          type: "array",
          minItems: 1,
          maxItems: 6,
          items: obj({ produto_id: { type: "string" }, cor_id: { type: "string" }, tamanho: { type: "string" } }, ["produto_id"]),
        },
      },
      ["itens"],
    ),
  },
  {
    nome: "adicionar_ao_carrinho",
    descricao: "Adiciona uma peça ao carrinho da cliente. Use só quando ela pedir claramente e já tiver escolhido cor e tamanho.",
    esquema: obj(
      { produto_id: { type: "string" }, cor_id: { type: "string" }, tamanho: { type: "string" }, quantidade: { type: "integer", minimum: 1, maximum: 20 } },
      ["produto_id", "cor_id", "tamanho"],
    ),
  },
  { nome: "recusar_fora_de_escopo", descricao: "Use quando o pedido não tiver relação com a loja, seus produtos ou o carrinho.", esquema: obj() },
];

export function executarFerramenta(nome: string, entrada: unknown, ctx: ContextoFerramentas): SaidaFerramenta {
  switch (nome) {
    case "buscar_produtos":
      return buscar(entrada, ctx);
    case "ver_destaques":
      return lista(ctx.dados.produtos.filter((p) => p.destaque), ctx.dados);
    case "ver_novidades":
      return lista(ctx.dados.produtos.filter((p) => p.novidade), ctx.dados);
    case "detalhes_produto":
      return detalhes(entrada, ctx);
    case "informacoes_loja":
      return ok({ informacoes_da_loja: ctx.dados.loja.informacoes });
    case "mostrar_produtos":
      return mostrar(entrada, ctx);
    case "adicionar_ao_carrinho":
      return adicionar(entrada, ctx);
    case "recusar_fora_de_escopo":
      return ok({ ok: true }, { recusa: true });
    default:
      return invalida();
  }
}
