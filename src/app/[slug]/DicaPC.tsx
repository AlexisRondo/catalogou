"use client";

import { useEffect } from "react";

// Dica de folhear no PC, só na primeira visita (revista.md 4): fundo escurecido, a seta de caneta aponta para a seta lateral
// direita (destacada pela Revista) e o texto explica. Qualquer clique ou tecla fecha; clicar na seta destacada também vira.
// A geometria acompanha SetaLateral: 56px, a 12px da borda direita, centrada na altura da área das páginas.
export function DicaPC({ onFechar }: { onFechar: () => void }) {
  useEffect(() => {
    window.addEventListener("keydown", onFechar);
    return () => window.removeEventListener("keydown", onFechar);
  }, [onFechar]);

  return (
    <div data-dica-pc onClick={onFechar} className="dica-surge absolute inset-0 z-30 bg-[rgb(28_26_23/.68)] font-caneta text-papel">
      <p className="absolute top-[calc(50%-126px)] right-[222px] text-[40px]/[1.1]">Clique na seta para folhear</p>
      {/* Termina na horizontal, 2px antes da borda esquerda da seta (68px da borda), na altura do centro dela. */}
      <svg aria-hidden="true" width="150" height="104" viewBox="0 0 150 104" className="absolute top-[calc(50%-100px)] right-[70px] overflow-visible">
        <path className="dica-traco" d="M4 18 C 56 2, 76 98, 146 98" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
        <path className="dica-traco" d="M146 98 l-12 -7 M146 98 l-12 7" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
      <p className="absolute inset-x-0 top-[calc(50%+60px)] text-center text-[32px]">ou arraste a página, ou use ← →</p>
      <p className="absolute inset-x-0 bottom-6 text-center font-texto text-sm text-papel/85">Clique em qualquer lugar para começar</p>
    </div>
  );
}
