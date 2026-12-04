import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { redefinirSenha } from "../../(conta)/acoes";
import { Formulario } from "../../(conta)/formulario";
import { Moldura } from "../../(conta)/moldura";
import { criarClienteServidor } from "@/lib/supabase/servidor";

// Lê a sessão (dado da requisição): fica dentro de Suspense por causa do cacheComponents.
async function Conteudo() {
  await connection();
  const supabase = await criarClienteServidor();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) {
    return (
      <>
        <p role="alert" className="text-base text-erro">Link inválido ou expirado.</p>
        <p className="text-base"><Link href="/senha/recuperar" className="inline-flex min-h-11 items-center font-medium underline underline-offset-[3px]">Pedir um novo link</Link></p>
      </>
    );
  }
  return (
    <>
      {data.claims.aal === "aal2" && (
        <p role="status" className="text-base text-ok">Código confirmado. Agora escolha a nova senha.</p>
      )}
      <Formulario acao={redefinirSenha} campos={["senha-redefinir"]} botao="Salvar nova senha" />
    </>
  );
}

export default function Page() {
  return (
    <Moldura titulo="Nova senha">
      <Suspense fallback={null}>
        <Conteudo />
      </Suspense>
    </Moldura>
  );
}
