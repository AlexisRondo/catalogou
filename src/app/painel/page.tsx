import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { AvisoErro } from "@/components/painel/AvisoErro";
import { Botao } from "@/components/ui/Botao";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { Moldura } from "../(conta)/moldura";
import { FormularioCriarLoja } from "./formularios";

async function Conteudo() {
  await connection();
  const supabase = await criarClienteServidor();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/entrar?volta=/painel");

  const { data: loja, error } = await supabase
    .from("lojas")
    .select("status")
    .eq("dono_id", user.id)
    .maybeSingle();

  // NEXT_PUBLIC_SITE_URL malformada não derruba a página.
  let dominio = "";
  try {
    const url = new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "");
    dominio = url.host;
  } catch {}

  const sair = (
    <form action="/sair" method="post">
      <Botao type="submit" variante="texto" className="-mr-2">Sair</Botao>
    </form>
  );

  // Falha de leitura não é "sem loja": avisa em vez de oferecer criar outra.
  if (error) {
    return (
      <Moldura titulo="Minha loja" acao={sair}>
        <AvisoErro oque="sua loja" />
      </Moldura>
    );
  }

  if (!loja) {
    return (
      <Moldura titulo="Minha loja" acao={sair}>
        <p className="text-base text-tinta-2">Crie sua loja para começar. Ela será analisada antes de ir ao ar.</p>
        <FormularioCriarLoja dominio={dominio} />
      </Moldura>
    );
  }

  // Q3: loja aprovada vai para os pedidos; as demais situações, para a tela da loja.
  redirect(loja.status === "aprovada" ? "/painel/pedidos" : "/painel/loja");
}

// A Moldura (com o logo) só aparece quando a pessoa não tem loja; quem tem loja é redirecionada e não vê dois logos.
export default function Page() {
  return (
    <Suspense fallback={<p className="min-h-screen bg-papel px-5 py-7 text-sm text-tinta-2">Carregando...</p>}>
      <Conteudo />
    </Suspense>
  );
}
