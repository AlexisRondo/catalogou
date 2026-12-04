import { useRef } from "react";
import { semEstoque } from "@/lib/status";
import type { CorRevista } from "@/lib/vitrine";
import { teclaDoGrupo } from "./radioGrupo";

const corSemEstoque = (c: CorRevista) => c.variantes.every((v) => semEstoque(v.status));

// MASTER 5.2: bolinhas de 28px em área de toque de 44px; selecionada com anel de 2px; sem estoque com traço diagonal.
// Toque (ajustes de 2026-12-02): no Android, o toque que para uma rolagem ainda em movimento não gera clique, mas os eventos de
// toque chegam; por isso, no dedo, a bolinha escolhe no touchend, se o dedo não andou mais de 10px, e o clique que vier depois
// repete a mesma escolha, sem efeito. No iPhone esse toque não chega à página de jeito nenhum (é do sistema); lá, o que evita
// o toque perdido é a rolagem das informações não quicar no fim (overscroll-none em PaginaProduto). Mouse, caneta e teclado
// continuam pelo clique.
// `pecas`: quantas peças já foram montadas em cada cor (revista.md 6); o número fica no canto da bolinha.
export function SeletorCor({ cores, pecas, selecionada, onEscolher }: { cores: CorRevista[]; pecas: number[]; selecionada: number; onEscolher: (i: number) => void }) {
  const inicio = useRef<{ x: number; y: number } | null>(null);
  return (
    <div role="radiogroup" aria-label="Cor" onKeyDown={teclaDoGrupo} className="-mx-2 flex flex-wrap">
      {cores.map((c, i) => {
        const marcada = i === selecionada;
        const sem = corSemEstoque(c);
        return (
          <button
            key={c.id}
            type="button"
            role="radio"
            aria-checked={marcada}
            tabIndex={marcada ? 0 : -1}
            aria-label={sem ? `${c.nome}, esgotada` : pecas[i] ? `${c.nome}, ${pecas[i]} ${pecas[i] === 1 ? "peça escolhida" : "peças escolhidas"}` : c.nome}
            onClick={() => onEscolher(i)}
            onTouchStart={(e) => {
              const t = e.touches[0];
              inicio.current = e.touches.length === 1 ? { x: t.clientX, y: t.clientY } : null;
            }}
            onTouchEnd={(e) => {
              const ini = inicio.current;
              inicio.current = null;
              const t = e.changedTouches[0];
              if (ini && t && e.touches.length === 0 && Math.abs(t.clientX - ini.x) <= 10 && Math.abs(t.clientY - ini.y) <= 10) onEscolher(i);
            }}
            onTouchCancel={() => {
              inicio.current = null;
            }}
            className="relative flex h-11 w-11 items-center justify-center"
          >
            <span
              className={`relative flex h-7 w-7 items-center justify-center overflow-hidden rounded-pilula shadow-[inset_0_0_0_1px_rgb(28_26_23/.15)] ${marcada ? "outline-2 outline-offset-2 outline-tinta" : ""}`}
              style={{ backgroundColor: c.hex }}
            >
              {sem ? <span aria-hidden="true" className="absolute h-px w-9 -rotate-45 bg-tinta-3 shadow-[0_0_0_1px_rgb(250_248_244/.7)]" /> : null}
            </span>
            {pecas[i] ? <span className="absolute top-0 right-0 min-w-[18px] rounded-pilula bg-tinta px-1 text-center text-xs/[18px] font-medium text-papel tabular-nums shadow-[0_0_0_2px_var(--color-papel)]">{pecas[i]}</span> : null}
          </button>
        );
      })}
    </div>
  );
}
