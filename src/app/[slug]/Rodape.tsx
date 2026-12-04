import type { ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

// revista.md 2: 72px, grupo "‹ 5 de 32 ›" à esquerda, abas das revistas no meio (rolam na horizontal se não couberem;
// sem abas na loja com uma revista só) e o canto direito (`acao`) para o botão da assistente.
// Só no PC (tela larga ou mouse, mesmo em janela estreita): no celular não há rodapé (a etiqueta da página, as setas para leitor de tela e a assistente ficam na Revista).
export function Rodape({ indicador, podeVoltar, podeAvancar, onAnterior, onProxima, abas, atual, onAba, acao }: {
  indicador: string; podeVoltar: boolean; podeAvancar: boolean; onAnterior: () => void; onProxima: () => void;
  abas: { slug: string; titulo: string }[]; atual: string; onAba: (slug: string) => void; acao?: ReactNode;
}) {
  return (
    <footer className="hidden h-[calc(72px+env(safe-area-inset-bottom))] pc:flex shrink-0 items-start gap-3 px-3 pt-3 pb-[env(safe-area-inset-bottom)]">
      <div className="flex shrink-0 items-center">
        <button type="button" aria-label="Página anterior" disabled={!podeVoltar} onClick={onAnterior} className="flex h-11 w-11 items-center justify-center text-tinta disabled:opacity-30">
          <ChevronLeft size={24} strokeWidth={1.5} aria-hidden="true" />
        </button>
        <p className="min-w-[4.5rem] text-center text-sm/[1.4] font-medium tabular-nums text-tinta-3">{indicador}</p>
        <button type="button" aria-label="Próxima página" disabled={!podeAvancar} onClick={onProxima} className="flex h-11 w-11 items-center justify-center text-tinta disabled:opacity-30">
          <ChevronRight size={24} strokeWidth={1.5} aria-hidden="true" />
        </button>
      </div>
      <div className="min-w-0 flex-1">
        {abas.length ? (
          <nav aria-label="Revistas" className="flex overflow-x-auto">
            {/* mx-auto: centraliza quando cabe e deixa rolar desde o começo quando não cabe */}
            <ul className="mx-auto flex">
              {abas.map((a) => (
                <li key={a.slug} className="shrink-0">
                  <button
                    type="button"
                    aria-current={a.slug === atual ? "page" : undefined}
                    onClick={() => {
                      if (a.slug !== atual) onAba(a.slug); // a aba da revista aberta não faz nada (não volta à capa)
                    }}
                    className={`h-11 border-b-[3px] px-2.5 text-sm/[1.4] whitespace-nowrap ${a.slug === atual ? "border-destaque font-semibold text-tinta" : "border-transparent text-tinta-2"}`}
                  >
                    {a.titulo}
                  </button>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}
      </div>
      {acao ? <div className="shrink-0">{acao}</div> : null}
    </footer>
  );
}
