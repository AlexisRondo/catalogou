import { Package, PackageX, Plus, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { AbasProdutos } from "@/components/painel/AbasProdutos";
import { AvisoErro } from "@/components/painel/AvisoErro";
import { Cartao } from "@/components/painel/Cartao";
import { TelaPainel } from "@/components/painel/TelaPainel";
import { classeBotao } from "@/components/ui/Botao";
import { faltaParaPublicar, paraRepor, resumirCor } from "@/lib/estoque-resumo";
import { ListaProdutos, type Grupo } from "./ListaProdutos";
import { ParaRepor, type LinhaRepor } from "./ParaRepor";
import { usuarioELoja } from "../sessao";

const porOrdem = (a: { ordem: number; id: string }, b: { ordem: number; id: string }) => a.ordem - b.ordem || a.id.localeCompare(b.id);

async function Conteudo() {
  await connection();
  const { supabase, loja } = await usuarioELoja("/painel/produtos");

  const [{ data: categorias, error: erroCategorias }, { data: produtos, error: erroProdutos }] = await Promise.all([
    supabase.from("categorias").select("id, nome").eq("loja_id", loja.id).order("ordem").order("id"),
    supabase
      .from("produtos")
      .select("id, categoria_id, nome, preco_centavos, status, destaque, tamanhos, cores(id, nome, hex, ordem, fotos(id, caminho, ordem), variantes(id, tamanho, estoque, volta_em_breve, ordem))")
      .eq("loja_id", loja.id).order("ordem").order("id"),
  ]);
  if (erroCategorias || erroProdutos) return <AvisoErro oque="os produtos" />;

  if (!categorias.length) {
    return (
      <Cartao className="flex flex-col items-start gap-3">
        <p className="text-base text-tinta-2">Crie ao menos uma categoria antes de cadastrar produtos.</p>
        <Link href="/painel/categorias" className={classeBotao()}>Criar categoria</Link>
      </Cartao>
    );
  }

  if (!produtos.length) {
    return (
      <Cartao className="flex flex-col items-start gap-3">
        <p className="text-base text-tinta-2">Nenhum produto ainda</p>
        <Link href="/painel/produtos/novo" className={classeBotao()}>Cadastrar produto</Link>
      </Cartao>
    );
  }

  // Uma linha por tamanho, na ordem da lista (categoria, produto, cor, tamanho): alimenta o resumo e o "Para repor".
  const linhas: LinhaRepor[] = [];
  // Capa = foto de menor ordem da primeira cor COM foto (menor ordem; empate por id), igual à vitrine.
  const grupos: Grupo[] = categorias.map((c) => ({
    categoria: c,
    produtos: produtos.filter((p) => p.categoria_id === c.id).map((p) => {
      const cores = [...p.cores].sort(porOrdem);
      const primeiraCor = cores.find((cor) => cor.fotos.length > 0);
      const foto = primeiraCor ? [...primeiraCor.fotos].sort(porOrdem)[0] : undefined;
      for (const cor of cores) {
        for (const v of [...cor.variantes].sort(porOrdem)) {
          linhas.push({ id: v.id, tamanho: v.tamanho, estoque: v.estoque, voltaEmBreve: v.volta_em_breve, produto: p.nome, cor: cor.nome, foto: cor.fotos.length ? [...cor.fotos].sort(porOrdem)[0].caminho : null });
        }
      }
      return {
        id: p.id, nome: p.nome, precoCentavos: p.preco_centavos, publicado: p.status === "publicado",
        destaque: p.destaque, capa: foto?.caminho ?? null,
        cores: cores.map((cor) => ({ id: cor.id, nome: cor.nome, hex: cor.hex, resumo: resumirCor(cor.variantes.map((v) => ({ id: v.id, tamanho: v.tamanho, estoque: v.estoque, voltaEmBreve: v.volta_em_breve }))) })),
        falta: faltaParaPublicar({ tamanhos: p.tamanhos, temCorComFoto: primeiraCor !== undefined }),
      };
    }),
  }));

  const repor = paraRepor(linhas);
  const esgotados = linhas.filter((l) => l.estoque === 0).length;
  const voltaEmBreve = linhas.filter((l) => l.estoque === 0 && l.voltaEmBreve).length;
  const numeros = [
    { Icone: Package, n: produtos.length, texto: produtos.length === 1 ? "produto" : "produtos" },
    { Icone: TriangleAlert, n: repor.length, texto: repor.length === 1 ? "tamanho acabando" : "tamanhos acabando" },
    { Icone: PackageX, n: esgotados, texto: esgotados === 1 ? "tamanho esgotado" : "tamanhos esgotados" },
  ];

  return (
    <>
      <ul aria-label="Resumo" className="-mx-2 grid grid-cols-3 gap-2 lg:mx-0 lg:max-w-xl lg:gap-3">
        {numeros.map(({ Icone, n, texto }) => (
          <li key={texto} className="flex flex-col rounded-cartao border border-linha bg-branco p-3">
            <Icone size={20} strokeWidth={1.5} aria-hidden className="mb-1.5 text-menu" />
            <b className="text-2xl/[1.1] font-semibold tabular-nums">{n}</b>{" "}
            <span className="text-[13px]/[1.3] text-tinta-2">{texto}</span>
          </li>
        ))}
      </ul>
      <ParaRepor linhas={repor} esgotados={esgotados} voltaEmBreve={voltaEmBreve} />
      <ListaProdutos grupos={grupos} />
      <p className="text-sm text-tinta-2">Acabando: de 1 a 4 peças, quando a revista mostra &quot;Últimas unidades&quot;. Para mudar o estoque, abra o produto.</p>
    </>
  );
}

export default function Page() {
  return (
    <TelaPainel
      titulo="Produtos"
      acao={<Link href="/painel/produtos/novo" className={classeBotao("principal", "compacto")}><Plus size={20} strokeWidth={1.5} aria-hidden />Novo produto</Link>}
    >
      <AbasProdutos ativa="produtos" />
      <Suspense fallback={<p className="text-sm text-tinta-2">Carregando...</p>}>
        <Conteudo />
      </Suspense>
    </TelaPainel>
  );
}
