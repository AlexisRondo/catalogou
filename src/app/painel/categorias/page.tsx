import { connection } from "next/server";
import { Suspense } from "react";
import { AbasProdutos } from "@/components/painel/AbasProdutos";
import { AvisoErro } from "@/components/painel/AvisoErro";
import { TelaPainel } from "@/components/painel/TelaPainel";
import { usuarioELoja } from "../sessao";
import { ListaCategorias } from "./ListaCategorias";

async function Conteudo() {
  await connection();
  const { supabase, loja } = await usuarioELoja("/painel/categorias");

  const { data: categorias, error } = await supabase
    .from("categorias").select("id, nome").eq("loja_id", loja.id).order("ordem").order("id");
  if (error) return <AvisoErro oque="as categorias" />;
  return <ListaCategorias categorias={categorias} />;
}

export default function Page() {
  return (
    <TelaPainel titulo="Produtos">
      <AbasProdutos ativa="categorias" />
      <Suspense fallback={<p className="text-sm text-tinta-2">Carregando...</p>}>
        <Conteudo />
      </Suspense>
    </TelaPainel>
  );
}
