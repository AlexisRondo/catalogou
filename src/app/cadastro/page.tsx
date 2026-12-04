import Link from "next/link";
import { cadastrar } from "../(conta)/acoes";
import { Formulario } from "../(conta)/formulario";
import { Moldura } from "../(conta)/moldura";

export default function Page() {
  return (
    <Moldura titulo="Criar conta">
      <p className="-mt-2.5 text-base text-tinta-2">Depois de criar a conta, você cadastra sua loja. Ela vai ao ar depois de aprovada.</p>
      <Formulario acao={cadastrar} campos={["email", "senha-nova"]} botao="Criar conta" />
      <p className="text-base">
        Já tem conta? <Link href="/entrar" className="inline-flex min-h-11 items-center font-medium underline underline-offset-[3px]">Entrar</Link>
      </p>
    </Moldura>
  );
}
