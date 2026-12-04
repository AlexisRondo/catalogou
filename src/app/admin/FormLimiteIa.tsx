"use client";

import { useActionState } from "react";
import { Botao } from "@/components/ui/Botao";
import { Campo } from "@/components/ui/Campo";
import { definirLimiteIa } from "./acoes";

export function FormLimiteIa({ id, limite }: { id: string; limite: number }) {
  const [estado, enviar, pendente] = useActionState(definirLimiteIa, undefined);
  return (
    <form action={enviar} className="flex w-full flex-col gap-2">
      <input type="hidden" name="id" value={id} />
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <Campo rotulo="Mensagens da assistente por dia" name="limite" inputMode="numeric" min={0} max={5000} required defaultValue={limite} />
        </div>
        <Botao type="submit" tamanho="compacto" variante="secundario" disabled={pendente} className="shrink-0 whitespace-nowrap">{pendente ? "Aguarde..." : "Salvar limite"}</Botao>
      </div>
      {estado?.erro ? <p role="alert" className="text-sm text-erro">{estado.erro}</p> : null}
      {estado?.ok ? <p role="status" className="text-sm text-ok">{estado.ok}</p> : null}
    </form>
  );
}
