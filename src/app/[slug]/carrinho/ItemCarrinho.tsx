"use client";

import { Minus, Plus } from "lucide-react";
import { Botao } from "@/components/ui/Botao";
import { EtiquetaStatus } from "@/components/ui/EtiquetaStatus";
import { caminhoVersao, urlPublica } from "@/lib/fotos-url";
import { formatarPreco } from "@/lib/preco";
import type { LinhaCarrinho } from "./ProvedorCarrinho";

// MASTER 5.7: miniatura 64×80, nome, "Preta · M", etiqueta, quantidade − n + (o + para no máximo) e preço da linha.
export function LinhaDoCarrinho({ linha, onAlterar, onRemover }: { linha: LinhaCarrinho; onAlterar: (quantidade: number) => void; onRemover: () => void }) {
  const { produto, cor, variante, item, esgotado, max } = linha;
  const q = item.quantidade;
  const foto = cor.fotos[0]?.caminho;
  const noMaximo = q >= max;
  const nome = `${produto.nome}, ${cor.nome}, ${variante.tamanho}`;
  // aria-disabled (e não disabled) para o foco não se perder quando o + chega ao máximo.
  const botaoQtd = "flex h-11 w-11 items-center justify-center rounded-pilula border border-borda-campo aria-disabled:opacity-45";
  return (
    <li data-linha={item.varianteId} className="flex gap-3 border-b border-linha py-4 last:border-b-0">
      <div className="h-20 w-16 shrink-0 overflow-hidden rounded-campo bg-mesa">
        {foto ? (
          // eslint-disable-next-line @next/next/no-img-element -- miniatura de 160px do Storage (MASTER 6)
          <img src={urlPublica(caminhoVersao(foto, 160))} alt="" width={64} height={80} loading="lazy" className="h-full w-full object-cover" />
        ) : null}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <p className="text-base/[1.3] font-semibold">{produto.nome}</p>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <p className="text-sm/[1.4] text-tinta-2">{cor.nome} · {variante.tamanho}</p>
          <EtiquetaStatus status={variante.status} quantidade={variante.quantidade} />
        </div>
        {esgotado ? (
          <div>
            <Botao variante="texto" className="-ml-2" aria-label={`Remover ${nome}`} onClick={onRemover}>Remover</Botao>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center">
                <button type="button" aria-label={`Diminuir ${nome}`} onClick={() => onAlterar(q - 1)} className={botaoQtd}>
                  <Minus size={20} strokeWidth={1.5} aria-hidden="true" />
                </button>
                <span aria-live="polite" aria-atomic="true" className="w-9 text-center text-base font-medium tabular-nums">{q}</span>
                <button
                  type="button"
                  aria-label={`Aumentar ${nome}`}
                  aria-disabled={noMaximo}
                  onClick={() => !noMaximo && onAlterar(q + 1)}
                  className={botaoQtd}
                >
                  <Plus size={20} strokeWidth={1.5} aria-hidden="true" />
                </button>
              </div>
              <p className="text-base font-semibold tabular-nums">{formatarPreco(produto.preco_centavos * q)}</p>
            </div>
            <div className="flex items-center justify-between">
              {noMaximo ? <p className="text-sm/[1.4] text-tinta-3">Máximo disponível</p> : <span />}
              <Botao variante="texto" className="-mr-2 min-h-8 text-sm" aria-label={`Remover ${nome}`} onClick={onRemover}>Remover</Botao>
            </div>
          </>
        )}
      </div>
    </li>
  );
}
