"use client";

import { useState, useTransition } from "react";
import { Botao } from "@/components/ui/Botao";
import { Mensagem } from "@/components/painel/Mensagem";
import type { Estado } from "../../(conta)/acoes";
import { reativarPedido } from "./acoes";

// Ao reativar, a página é atualizada pelo servidor e a linha passa para "Esperando você".
export function BotaoReativar({ pedidoId, numero }: { pedidoId: string; numero: string }) {
  const [msg, setMsg] = useState<Estado>();
  const [ocupado, iniciar] = useTransition();

  function reativar() {
    setMsg(undefined);
    iniciar(async () => {
      try {
        setMsg(await reativarPedido(pedidoId));
      } catch {
        setMsg({ erro: "Não foi possível concluir. Tente novamente." });
      }
    });
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <Botao variante="secundario" tamanho="compacto" disabled={ocupado} onClick={reativar} aria-label={`Reativar pedido ${numero}`}>Reativar</Botao>
      <Mensagem msg={msg} />
    </div>
  );
}
