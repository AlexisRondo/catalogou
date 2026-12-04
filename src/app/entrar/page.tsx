import Link from "next/link";
import { Suspense } from "react";
import { entrar } from "../(conta)/acoes";
import { Formulario } from "../(conta)/formulario";
import { Moldura } from "../(conta)/moldura";
import { caminhoInternoSeguro } from "@/lib/validacao";

// searchParams é dado da requisição: fica dentro de Suspense (cacheComponents).
async function Conteudo({ searchParams }: { searchParams: Promise<{ volta?: string; erro?: string }> }) {
  const { volta, erro } = await searchParams;
  return (
    <>
      {erro === "link-invalido" ? (
        <p role="alert" className="text-base text-erro">Link inválido ou expirado.</p>
      ) : null}
      <Formulario acao={entrar} campos={["email", "senha-atual"]} botao="Entrar" volta={caminhoInternoSeguro(volta, "/painel")} />
    </>
  );
}

export default function Page({ searchParams }: PageProps<"/entrar">) {
  return (
    <Moldura titulo="Entrar">
      <Suspense fallback={null}>
        <Conteudo searchParams={searchParams as Promise<{ volta?: string; erro?: string }>} />
      </Suspense>
      <div>
        <p className="text-base"><Link href="/senha/recuperar" className="inline-flex min-h-11 items-center font-medium underline underline-offset-[3px]">Esqueci minha senha</Link></p>
        <p className="text-base">Não tem conta? <Link href="/cadastro" className="inline-flex min-h-11 items-center font-medium underline underline-offset-[3px]">Criar conta</Link></p>
      </div>
    </Moldura>
  );
}
