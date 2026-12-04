import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { AvisoErro } from "@/components/painel/AvisoErro";
import { Cartao } from "@/components/painel/Cartao";
import { TelaPainel } from "@/components/painel/TelaPainel";
import { classeBotao } from "@/components/ui/Botao";
import { usuarioELoja } from "../../sessao";
import { FormularioNovo } from "./FormularioNovo";

async function Conteudo() {
  await connection();
  const { supabase, loja } = await usuarioELoja("/painel/produtos/novo");
  const { data: categorias, error } = await supabase
    .from("categorias").select("id, nome").eq("loja_id", loja.id).order("ordem").order("id");
  if (error) return <AvisoErro oque="as categorias" />;
  if (!categorias.length) {
    return (
      <Cartao className="flex flex-col items-start gap-3">
        <p className="text-base text-tinta-2">Crie ao menos uma categoria antes de cadastrar produtos.</p>
        <Link href="/painel/categorias" className={classeBotao()}>Criar categoria</Link>
      </Cartao>
    );
  }
  return <Cartao><FormularioNovo categorias={categorias} /></Cartao>;
}

export default function Page() {
  return (
    <TelaPainel titulo="Novo produto">
      <Suspense fallback={<p className="text-sm text-tinta-2">Carregando...</p>}>
        <Conteudo />
      </Suspense>
    </TelaPainel>
  );
}
