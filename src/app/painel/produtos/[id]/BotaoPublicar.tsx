"use client";

import { Check } from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import { Botao } from "@/components/ui/Botao";
import type { Estado } from "../../../(conta)/acoes";
import { alterarPublicacao } from "./acoes";

export function BotaoPublicar({ produtoId, publicado, temPendencia }: { produtoId: string; publicado: boolean; temPendencia: () => boolean }) {
  const [msg, setMsg] = useState<Estado>();
  const [ocupado, iniciar] = useTransition();

  // Só a confirmação some sozinha; o erro fica até o próximo toque.
  useEffect(() => {
    if (!msg?.ok) return;
    const relogio = setTimeout(() => setMsg(undefined), 5000);
    return () => clearTimeout(relogio);
  }, [msg]);

  function alternar() {
    if (!publicado && temPendencia()) return setMsg({ erro: "Salve o produto antes de publicar." });
    setMsg(undefined);
    iniciar(async () => {
      try {
        setMsg(await alterarPublicacao(produtoId, !publicado));
      } catch {
        setMsg({ erro: "Não foi possível concluir. Tente novamente." });
      }
    });
  }

  return (
    <>
      <Botao variante={publicado ? "secundario" : "positivo"} onClick={alternar} disabled={ocupado} className="w-full">
        {ocupado ? "Aguarde..." : publicado ? "Tirar da revista" : "Publicar na revista"}
      </Botao>
      {msg?.erro ? <p role="alert" className="text-sm text-erro">{msg.erro}</p> : null}
      {/* No alto da tela, para não cobrir os botões do fim. A região existe antes do texto: é assim que o leitor de tela o anuncia. */}
      <div role="status" className="pointer-events-none fixed inset-x-5 top-[calc(.75rem+env(safe-area-inset-top))] z-30 flex justify-center">
        {msg?.ok ? (
          <p className="flex w-full max-w-[420px] items-center gap-2.5 rounded-campo bg-tinta px-4 py-3 font-medium text-papel shadow-flutuante">
            <Check size={20} strokeWidth={1.5} aria-hidden className="shrink-0" />
            {msg.ok}
          </p>
        ) : null}
      </div>
    </>
  );
}
