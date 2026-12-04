"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { Children, useRef, useState, type ReactNode } from "react";

const SETA = "grid size-11 place-items-center rounded-pilula aria-disabled:cursor-default aria-disabled:opacity-35";

// A revista curta da home: rolagem horizontal nativa com scroll-snap (as páginas chegam prontas do servidor, em `children`).
// No PC, recuo maior para a sombra da folha não ser cortada pela faixa, e vão maior que o recuo mais as folhas e a sombra da vizinha (até 32px) para ela não aparecer.
// Setas, pontos e teclado só chamam scrollTo; a página atual vem de scrollLeft / largura de uma página (com o vão).
// Cada filho é o conteúdo de uma página; a folha (<section> com "Página N de total") é desenhada aqui, e o total vem só daqui.
export function RevistaHome({ children }: { children: ReactNode }) {
  const paginas = Children.toArray(children);
  const total = paginas.length;
  const faixa = useRef<HTMLDivElement>(null);
  const [atual, setAtual] = useState(0);
  const [anuncio, setAnuncio] = useState("");
  // Página pedida e ainda não alcançada: toques seguidos contam a partir dela, não da que a rolagem suave ainda está passando.
  const destino = useRef<number | null>(null);

  function largura(el: HTMLDivElement) {
    const [a, b] = el.children as HTMLCollectionOf<HTMLElement>;
    return b ? b.offsetLeft - a.offsetLeft : el.clientWidth;
  }

  function ir(n: number) {
    const el = faixa.current;
    if (!el) return;
    const k = Math.max(0, Math.min(total - 1, n));
    destino.current = k;
    const reduzido = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollTo({ left: k * largura(el), behavior: reduzido ? "auto" : "smooth" });
  }

  const base = () => destino.current ?? atual;

  function marcar() {
    const el = faixa.current;
    if (!el) return;
    const k = Math.round(el.scrollLeft / largura(el));
    if (k === destino.current) destino.current = null;
    if (k === atual) return;
    setAtual(k);
    setAnuncio(`Página ${k + 1} de ${total}`);
  }

  return (
    <>
      <div
        ref={faixa}
        role="region"
        aria-roledescription="revista"
        aria-label={`Como funciona, em ${total} páginas`}
        tabIndex={0}
        onScroll={() => requestAnimationFrame(marcar)}
        onPointerDown={() => { destino.current = null; }}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") { e.preventDefault(); ir(base() + 1); }
          if (e.key === "ArrowLeft") { e.preventDefault(); ir(base() - 1); }
        }}
        className="flex min-h-0 flex-1 snap-x snap-mandatory gap-6 overflow-x-auto overscroll-x-contain px-3 pt-1 pb-4 md:gap-20 md:px-10 md:pb-10 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {paginas.map((conteudo, i) => (
          <section key={i} aria-roledescription="página" aria-label={`Página ${i + 1} de ${total}`} className="folhas-cel relative flex w-full flex-none snap-center flex-col overflow-hidden bg-papel">
            {conteudo}
            <div aria-hidden="true" className="lombada-folha pointer-events-none absolute inset-0" />
          </section>
        ))}
      </div>
      <div className="flex flex-none items-center justify-center gap-1 px-3">
        {/* aria-disabled em vez de disabled: nas pontas o botão continua focável, e o foco do teclado não cai no body. */}
        <button type="button" aria-label="Página anterior" aria-disabled={atual === 0} onClick={() => { if (atual > 0) ir(base() - 1); }} className={SETA}>
          <ChevronLeft size={24} strokeWidth={1.5} aria-hidden="true" />
        </button>
        {/* Pontos decorativos: quem navega são as setas, o teclado e o deslizar; o anúncio abaixo diz a página. */}
        <div aria-hidden="true" className="flex gap-0.5">
          {Array.from({ length: total }, (_, k) => (
            <button key={k} type="button" tabIndex={-1} onClick={() => ir(k)} className="grid h-11 w-6 place-items-center">
              <i className={`block h-[7px] rounded-pilula transition-[width] duration-200 ease-padrao motion-reduce:transition-none ${k === atual ? "w-[18px] bg-tinta" : "w-[7px] bg-[#A8A094]"}`} />
            </button>
          ))}
        </div>
        <button type="button" aria-label="Próxima página" aria-disabled={atual === total - 1} onClick={() => { if (atual < total - 1) ir(base() + 1); }} className={SETA}>
          <ChevronRight size={24} strokeWidth={1.5} aria-hidden="true" />
        </button>
      </div>
      <p className="sr-only" aria-live="polite">{anuncio}</p>
    </>
  );
}
