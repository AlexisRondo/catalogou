"use client";

import { ShoppingBag } from "lucide-react";
import { Botao } from "@/components/ui/Botao";
import { formatarPreco } from "@/lib/preco";
import { useCarrinho } from "./ProvedorCarrinho";

const pecasTexto = (n: number) => `${n} ${n === 1 ? "peça" : "peças"}`;

// MASTER 5.6 (na revista, a barra de papel da Fase 13): faixa própria de 64px abaixo da página (a página encolhe, a barra
// nunca cobre nada), com o total à esquerda e o "Ver carrinho" contornado à direita. A faixa inteira é o botão.
// Só celular e tablet de toque: no PC (mesmo em janela estreita) o carrinho abre pela sacola.
export function BarraCarrinho() {
  const { pecas, centavos, falta, abrir } = useCarrinho();
  if (pecas < 1) return null;
  return (
    <div
      data-barra-carrinho
      className="barra-carrinho h-[calc(64px_+_env(safe-area-inset-bottom))] shrink-0 border-t border-linha bg-papel pb-[env(safe-area-inset-bottom)] text-tinta shadow-[0_-6px_20px_rgb(28_26_23/.10)] pc:hidden"
    >
      <button type="button" aria-haspopup="dialog" onClick={abrir} className="flex h-full w-full items-center justify-between gap-3 pr-3 pl-5 text-left">
        <span className="flex min-w-0 flex-col">
          <span className="truncate text-base/[1.2] font-medium tabular-nums">{pecasTexto(pecas)} · {formatarPreco(centavos)}</span>
          {falta ? <span className="line-clamp-2 text-sm/[1.2] text-tinta-2">{falta}</span> : null}
        </span>
        <span data-ver-carrinho className="flex h-11 shrink-0 items-center gap-2 rounded-pilula border border-tinta pr-4 pl-3.5 text-base font-medium">
          <ShoppingBag size={20} strokeWidth={1.5} aria-hidden="true" />
          Ver carrinho
        </span>
      </button>
    </div>
  );
}

// Avisos de reconciliação (peça que saiu do catálogo, quantidade ajustada): aparecem uma vez e a cliente dispensa.
export function AvisoCarrinho() {
  const { avisos, dispensarAvisos } = useCarrinho();
  if (!avisos.length) return null;
  return (
    <div role="status" className="absolute inset-x-3 top-16 z-40 mx-auto flex max-w-md items-start gap-2 rounded-campo border border-linha bg-papel p-3 shadow-flutuante">
      <ul className="flex-1 text-sm/[1.4] text-tinta">
        {avisos.map((t) => <li key={t}>{t}</li>)}
      </ul>
      <Botao variante="texto" className="-my-2 -mr-1 shrink-0" onClick={dispensarAvisos}>Entendi</Botao>
    </div>
  );
}
