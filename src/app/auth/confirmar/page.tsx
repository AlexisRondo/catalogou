import { Suspense } from "react";
import { Botao } from "@/components/ui/Botao";
import { confirmarLink } from "../../(conta)/acoes";
import { Moldura } from "../../(conta)/moldura";

// O link do e-mail vale uma vez só. Abrir a página não gasta o link: antivírus e prévias de e-mail abrem o endereço antes da pessoa.
async function Conteudo({ searchParams }: { searchParams: PageProps<"/auth/confirmar">["searchParams"] }) {
  const p = await searchParams;
  const campo = (nome: string) => (typeof p[nome] === "string" ? p[nome] : "");
  return (
    <form action={confirmarLink} className="flex flex-col gap-4">
      <p>{campo("type") === "recovery" ? "Toque em Continuar para escolher a nova senha." : "Toque em Continuar para confirmar seu e-mail."}</p>
      {["token_hash", "type", "next"].map((nome) => <input key={nome} type="hidden" name={nome} value={campo(nome)} />)}
      <Botao type="submit" className="w-full">Continuar</Botao>
    </form>
  );
}

export default function Page({ searchParams }: PageProps<"/auth/confirmar">) {
  return (
    <Moldura titulo="Falta um toque">
      <Suspense fallback={null}>
        <Conteudo searchParams={searchParams} />
      </Suspense>
    </Moldura>
  );
}
