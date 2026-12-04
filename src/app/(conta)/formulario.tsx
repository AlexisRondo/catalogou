"use client";

// Abstração: o mesmo formulário aparece em 4 telas de conta (cadastro, entrar, recuperar, redefinir).
import { CircleAlert } from "lucide-react";
import Link from "next/link";
import { useActionState } from "react";
import { Botao } from "@/components/ui/Botao";
import { Campo } from "@/components/ui/Campo";
import type { Estado } from "./acoes";

type Campo = "email" | "senha-nova" | "senha-atual" | "senha-redefinir";

const CAMPOS = {
  email: { name: "email", label: "E-mail", type: "email", autoComplete: "email" },
  "senha-nova": { name: "senha", label: "Senha", type: "password", autoComplete: "new-password", dica: "Mínimo de 8 caracteres, com letras e números." },
  "senha-redefinir": { name: "senha", label: "Nova senha", type: "password", autoComplete: "new-password", dica: "Mínimo de 8 caracteres, com letras e números. Precisa ser diferente da atual." },
  "senha-atual": { name: "senha", label: "Senha", type: "password", autoComplete: "current-password" },
} as const;

export function Formulario({
  acao,
  campos,
  botao,
  volta,
}: {
  acao: (estado: Estado, form: FormData) => Promise<Estado>;
  campos: Campo[];
  botao: string;
  volta?: string;
}) {
  const [estado, enviar, pendente] = useActionState(acao, undefined);

  if (estado?.ok) {
    return <p role="status" className="rounded-campo bg-ok-fundo p-3 text-base text-ok">{estado.ok}</p>;
  }

  return (
    <form action={enviar} className="flex flex-col gap-4">
      {volta ? <input type="hidden" name="volta" value={volta} /> : null}
      {campos.map((c) => {
        const f = CAMPOS[c];
        return (
          <Campo
            key={c}
            rotulo={f.label}
            name={f.name}
            type={f.type}
            autoComplete={f.autoComplete}
            required
            ajuda={"dica" in f ? f.dica : undefined}
          />
        );
      })}
      {estado?.erro ? (
        <p role="alert" className="flex items-center gap-1 text-sm/[1.4] text-erro">
          <CircleAlert size={16} strokeWidth={1.5} aria-hidden="true" />
          {estado.erro}
        </p>
      ) : null}
      {estado?.link ? (
        <Link href={estado.link} className="inline-flex min-h-11 items-center text-base font-medium underline underline-offset-[3px]">Confirmar código do autenticador</Link>
      ) : null}
      <Botao type="submit" disabled={pendente} className="w-full">
        {pendente ? "Aguarde..." : botao}
      </Botao>
    </form>
  );
}
