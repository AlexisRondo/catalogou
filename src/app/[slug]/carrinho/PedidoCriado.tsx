"use client";

import { Botao, classeBotao } from "@/components/ui/Botao";
import { numeroPedido } from "@/lib/pedido";

export function PedidoCriado({ numero, link, onFechar }: { numero: number; link: string; onFechar: () => void }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 px-5 pb-[max(1rem,env(safe-area-inset-bottom))] text-center">
      <h3 className="font-titulo text-2xl/[1.2] font-semibold">Seu pedido {numeroPedido(numero)} está pronto</h3>
      <p className="text-base/[1.5] text-tinta-2">Toque em enviar na conversa com a loja. Se você já enviou, pode fechar esta tela.</p>
      <a
        href={link}
        target="_blank"
        rel="noopener"
        className={`${classeBotao()} w-full`}
      >
        Abrir WhatsApp
      </a>
      <Botao variante="texto" onClick={onFechar}>Voltar para a revista</Botao>
    </div>
  );
}
