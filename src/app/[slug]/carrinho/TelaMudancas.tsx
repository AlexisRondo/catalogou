"use client";

import { Botao } from "@/components/ui/Botao";
import { EtiquetaStatus } from "@/components/ui/EtiquetaStatus";
import { caminhoVersao, urlPublica } from "@/lib/fotos-url";
import { formatarPreco } from "@/lib/preco";
import type { StatusPublico } from "@/lib/status";
import { useCarrinho } from "./ProvedorCarrinho";

export type ItemMudanca = { texto: string; foto: string | null; status: StatusPublico; quantidade: number | null };

// MASTER 5.8: substitui o formulário quando o estoque ou o preço mudou entre o carrinho e o envio.
export function TelaMudancas({ itens, enviando, erroGeral, onRevisar, onEnviar }: {
  itens: ItemMudanca[]; enviando: boolean; erroGeral: string | null; onRevisar: () => void; onEnviar: () => void;
}) {
  const { pecas, centavos, falta } = useCarrinho();
  const bloqueado = pecas < 1 || falta !== null || enviando;
  const motivo = pecas < 1 ? "Nenhuma peça disponível no carrinho." : falta;
  return (
    <>
      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-3">
        <h3 className="font-titulo text-xl/[1.3] font-semibold">Algumas peças mudaram enquanto você escolhia</h3>
        <ul className="mt-3 flex flex-col">
          {itens.map((it, i) => (
            <li key={i} className="flex gap-3 border-b border-linha py-3 last:border-b-0">
              <div className="h-[50px] w-10 shrink-0 overflow-hidden rounded-campo bg-mesa">
                {it.foto ? (
                  // eslint-disable-next-line @next/next/no-img-element -- miniatura de 160px do Storage (MASTER 6)
                  <img src={urlPublica(caminhoVersao(it.foto, 160))} alt="" width={40} height={50} loading="lazy" className="h-full w-full object-cover" />
                ) : null}
              </div>
              <div className="flex min-w-0 flex-1 flex-col items-start gap-1.5">
                <p className="text-base/[1.5]">{it.texto}</p>
                <EtiquetaStatus status={it.status} quantidade={it.quantidade} />
              </div>
            </li>
          ))}
        </ul>
      </div>
      <div className="shrink-0 border-t border-linha px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div className="flex items-baseline justify-between text-base/[1.5]">
          <p className="text-tinta-2">{pecas} {pecas === 1 ? "peça" : "peças"}</p>
          <p className="text-xl/[1.3] font-semibold tabular-nums">{formatarPreco(centavos)}</p>
        </div>
        {motivo ? <p id="ajuste-motivo" className="mt-1 text-sm/[1.4] text-tinta-2">{motivo}</p> : null}
        {erroGeral ? <p role="alert" className="mt-1 text-sm/[1.4] text-erro">{erroGeral}</p> : null}
        <Botao className="mt-3 w-full" disabled={bloqueado} aria-describedby={motivo ? "ajuste-motivo" : undefined} onClick={onEnviar}>{enviando ? "Enviando…" : "Enviar pedido ajustado"}</Botao>
        <Botao variante="texto" className="mt-1 w-full" onClick={onRevisar} disabled={enviando}>Voltar ao carrinho</Botao>
      </div>
    </>
  );
}
