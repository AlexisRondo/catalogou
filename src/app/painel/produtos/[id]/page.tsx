import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { formatarPreco } from "@/lib/preco";
import { AvisoErro } from "@/components/painel/AvisoErro";
import { PilulaPublicacao } from "@/components/painel/PilulaPublicacao";
import { TelaPainel } from "@/components/painel/TelaPainel";
import { idValido, usuarioELoja } from "../../sessao";
import { EditorProduto } from "./EditorProduto";

// O título da tela é o nome do produto, que só se conhece depois de carregar; erro e carregamento usam "Produto".
function Moldura({ titulo = "Produto", pilula, children }: { titulo?: string; pilula?: ReactNode; children: ReactNode }) {
  return (
    <TelaPainel
      titulo={titulo}
      acima={
        <div className="-mb-2 -mt-3 flex items-center justify-between gap-3">
          <Link href="/painel/produtos" className="-ml-2 inline-flex min-h-11 items-center gap-1 pr-2 font-medium">
            <ChevronLeft size={24} strokeWidth={1.5} aria-hidden />
            Produtos
          </Link>
          {pilula}
        </div>
      }
    >
      {children}
    </TelaPainel>
  );
}

async function Conteudo({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!idValido(id)) notFound();
  await connection();
  const { supabase, loja } = await usuarioELoja(`/painel/produtos/${id}`);

  const [{ data: produto, error: erroProduto }, { data: categorias, error: erroCategorias }, { data: cores, error: erroCores }] = await Promise.all([
    supabase
      .from("produtos")
      .select("id, nome, codigo, categoria_id, preco_centavos, descricao, tamanhos, destaque, status")
      .eq("id", id).eq("loja_id", loja.id).maybeSingle(),
    supabase.from("categorias").select("id, nome").eq("loja_id", loja.id).order("ordem").order("id"),
    supabase
      .from("cores").select("id, nome, hex, fotos(id, caminho, ordem), variantes(id, tamanho, estoque, volta_em_breve, ordem)")
      .eq("produto_id", id).eq("loja_id", loja.id).order("ordem").order("id"),
  ]);
  if (erroProduto || erroCategorias || erroCores) return <Moldura><AvisoErro oque="o produto" /></Moldura>;
  if (!produto) notFound();

  const publicado = produto.status === "publicado";
  const preco = formatarPreco(produto.preco_centavos);
  return (
    <Moldura
      titulo={produto.nome}
      pilula={<span data-testid="status-produto" className="inline-flex"><PilulaPublicacao publicado={publicado} /></span>}
    >
      <p className="-mt-2.5 tabular-nums text-tinta-2">{preco} na revista {categorias.find((c) => c.id === produto.categoria_id)?.nome}</p>
      <EditorProduto
        lojaId={loja.id}
        status={publicado ? "publicado" : "rascunho"}
        dados={{
          id: produto.id, nome: produto.nome, codigo: produto.codigo ?? "", categoriaId: produto.categoria_id, categorias,
          preco: preco.replace(/^R\$\s*/, "").replace(/\s/g, ""), descricao: produto.descricao, tamanhos: produto.tamanhos, destaque: produto.destaque,
        }}
        cores={cores.map((c) => ({
          id: c.id, nome: c.nome, hex: c.hex, fotos: c.fotos,
          variantes: c.variantes.map((v) => ({ id: v.id, tamanho: v.tamanho, estoque: v.estoque, voltaEmBreve: v.volta_em_breve })),
        }))}
      />
    </Moldura>
  );
}

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<Moldura><p className="text-sm text-tinta-2">Carregando...</p></Moldura>}>
      <Conteudo params={params} />
    </Suspense>
  );
}
