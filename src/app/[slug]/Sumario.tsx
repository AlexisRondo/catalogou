"use client";

import { useEffect, useRef } from "react";
import { ChevronLeft, X } from "lucide-react";
import { EtiquetaStatus } from "@/components/ui/EtiquetaStatus";
import { caminhoVersao, urlPublica } from "@/lib/fotos-url";
import { formatarPreco } from "@/lib/preco";
import type { Pagina } from "@/lib/revista";
import { statusDoProdutoSemEstoque } from "@/lib/status";
import type { ProdutoRevista } from "@/lib/vitrine";

// MASTER 5.10: gaveta pela esquerda (celular e PC) com os produtos da revista aberta. <dialog> modal nativo: foco preso, Esc fecha, foco volta ao botão.
export function Sumario({ paginas, produtos, paginaAtual, onEscolher, onVerRevistas, onFechar }: {
  paginas: Pagina[]; produtos: Map<string, ProdutoRevista>; paginaAtual: number; onEscolher: (pagina: number) => void;
  onVerRevistas: (() => void) | null; onFechar: () => void;
}) {
  const dialogo = useRef<HTMLDialogElement | null>(null);
  // Abre uma vez, ao montar (um ref com função nova a cada render reabriria a gaveta ao fechar).
  useEffect(() => {
    if (dialogo.current && !dialogo.current.open) dialogo.current.showModal();
  }, []);
  const itens = paginas.flatMap((p, i) => {
    const produto = p.tipo === "produto" ? produtos.get(p.produtoId) : undefined;
    return produto ? [{ produto, pagina: i }] : [];
  });
  return (
    <dialog
      ref={dialogo}
      aria-labelledby="titulo-sumario"
      onClose={onFechar}
      onClick={(e) => {
        if (e.target === e.currentTarget) e.currentTarget.close();
      }}
      className="gaveta-esq m-0 h-dvh max-h-none w-[min(85vw,360px)] max-w-none overflow-hidden bg-papel p-0 text-tinta shadow-folha backdrop:bg-[rgb(28_26_23/.4)] inset-y-0 left-0 right-auto"
    >
      <div className="flex h-full flex-col">
        <div className="flex items-center justify-between px-5 pt-3 pb-1">
          <h2 id="titulo-sumario" className="font-titulo text-2xl/[1.2] font-semibold">Sumário</h2>
          <button type="button" aria-label="Fechar sumário" onClick={() => dialogo.current?.close()} className="-mr-3 flex h-11 w-11 items-center justify-center">
            <X size={24} strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>
        {onVerRevistas ? (
          <button
            type="button"
            onClick={() => {
              dialogo.current?.close();
              onVerRevistas();
            }}
            className="flex min-h-12 items-center gap-1 border-b border-linha px-4 text-left text-base font-medium"
          >
            <ChevronLeft size={20} strokeWidth={1.5} aria-hidden="true" />
            Ver todas as revistas
          </button>
        ) : null}
        <ul className="min-h-0 flex-1 overflow-y-auto pb-[max(1rem,env(safe-area-inset-bottom))]">
          {itens.map(({ produto, pagina }) => {
            const foto = produto.cores.find((c) => c.fotos.length > 0)?.fotos[0];
            const semEstoque = statusDoProdutoSemEstoque(produto.cores.flatMap((c) => c.variantes));
            const atual = pagina === paginaAtual;
            return (
              <li key={produto.id}>
                <button
                  type="button"
                  aria-current={atual ? "true" : undefined}
                  onClick={() => {
                    onEscolher(pagina);
                    dialogo.current?.close();
                  }}
                  className={`flex min-h-[72px] w-full items-center gap-3 border-l-[3px] py-2 pr-4 pl-[13px] text-left ${atual ? "border-destaque" : "border-transparent"}`}
                >
                  <span className="aspect-[4/5] w-14 shrink-0 bg-mesa">
                    {foto ? (
                      // eslint-disable-next-line @next/next/no-img-element -- miniatura de 160px do Storage (MASTER 6)
                      <img src={urlPublica(caminhoVersao(foto.caminho, 160))} alt="" width={56} height={70} loading="lazy" decoding="async" className="h-full w-full object-cover" />
                    ) : null}
                  </span>
                  <span className="flex min-w-0 flex-col items-start gap-0.5">
                    <span className={`text-base/[1.3] ${atual ? "font-semibold" : ""}`}>{produto.nome}</span>
                    <span className="text-sm/[1.4] tabular-nums text-tinta-2">{formatarPreco(produto.preco_centavos)}</span>
                    {semEstoque ? <EtiquetaStatus status={semEstoque} /> : null}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </dialog>
  );
}
