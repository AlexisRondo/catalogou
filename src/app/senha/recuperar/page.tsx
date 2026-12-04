import Link from "next/link";
import { pedirRecuperacao } from "../../(conta)/acoes";
import { Formulario } from "../../(conta)/formulario";
import { Moldura } from "../../(conta)/moldura";

export default function Page() {
  return (
    <Moldura titulo="Recuperar senha">
      <p className="-mt-2.5 text-base text-tinta-2">Digite o e-mail da sua conta. Vamos mandar um link para você criar uma senha nova.</p>
      <Formulario acao={pedirRecuperacao} campos={["email"]} botao="Enviar link" />
      <p className="text-base"><Link href="/entrar" className="inline-flex min-h-11 items-center font-medium underline underline-offset-[3px]">Voltar para entrar</Link></p>
    </Moldura>
  );
}
