"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { caminhoVersao, urlPublica } from "@/lib/fotos-url";
import { decidirDeslize } from "@/lib/navegacao";
import { ZOOM_MAX, fechaAoSoltar, limitarZoom, zoomEm, type Zoom } from "@/lib/visor";

const INTEIRA: Zoom = { s: 1, x: 0, y: 0 };
const TOQUE_DUPLO_MS = 300;
const ZOOM_TOQUE_DUPLO = 2.5;

type Ponto = { x: number; y: number };

// Visor da foto inteira (revista.md 6, Fase 13). <dialog> modal nativo: foco preso e Esc fecha. No celular, abre com a versão
// de 800 (já em cache) e troca para a principal quando ela termina de carregar: a de 1200 nunca é pedida antes de abrir. A
// partir de 1024px a página já mostra a principal (sizes de Foto.tsx), então o visor abre direto nela.
// Gestos sobre a tela toda: pinça (dois ponteiros), toque duplo e roda do mouse dão zoom (até ZOOM_MAX); com zoom, arrastar
// move a foto. Na foto inteira, arrastar para baixo acompanha o dedo e fecha; deslizar na horizontal passa entre as fotos da cor.
// O transform é escrito direto na <img>, sem render do React a cada movimento. Abre na foto `inicial` (a que está à vista na página)
// e, ao fechar, devolve a foto em que parou (`onFechar(i)`), para a página mostrar a mesma.
export function TelaCheiaFotos({ fotos, inicial, nomeDaFoto, legenda, onFechar }: {
  fotos: { id: string; caminho: string }[]; inicial: number; nomeDaFoto: (i: number) => string; legenda: string; onFechar: (i: number) => void;
}) {
  const dialogo = useRef<HTMLDialogElement | null>(null);
  const imagem = useRef<HTMLImageElement | null>(null);
  const origem = useRef<Element | null>(null);
  const [atual, setAtual] = useState(inicial);
  const [carregadas, setCarregadas] = useState<ReadonlySet<string>>(() => new Set()); // fotos com a principal já baixada
  // Mesma condição do `sizes` de Foto.tsx: a partir de 1024px a página usa a principal. (Componente só do cliente: ssr: false.)
  const [principalDireto] = useState(() => window.matchMedia("(min-width: 1024px)").matches);
  const zoom = useRef<Zoom>(INTEIRA);
  const toques = useRef(new Map<number, Ponto>());
  const pinca = useRef<{ d: number; s: number } | null>(null);
  const arrasto = useRef<{ x: number; y: number; z: Zoom; moveu: boolean } | null>(null);
  const ultimoToque = useRef(-Infinity);

  const foto = fotos[atual];

  const aplicar = (animar: boolean) => {
    const img = imagem.current;
    if (!img) return;
    const reduzir = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    img.style.transition = animar && !reduzir ? "transform 200ms var(--ease-padrao), opacity 200ms" : "none";
    img.style.opacity = "1";
    const { s, x, y } = zoom.current;
    img.style.transform = `translate(${x}px, ${y}px) scale(${s})`;
  };
  const ampliar = (px: number, py: number, s: number, animar: boolean) => {
    const d = dialogo.current!;
    zoom.current = limitarZoom(zoomEm(zoom.current, px, py, s), d.clientWidth, d.clientHeight);
    aplicar(animar);
  };
  // A <img> da outra foto é nova (key): começa sem transform, na foto inteira.
  const ir = (delta: number) => {
    const destino = Math.min(fotos.length - 1, Math.max(0, atual + delta));
    if (destino === atual) return;
    zoom.current = INTEIRA;
    setAtual(destino);
  };
  const fechar = () => dialogo.current?.close();

  // Abre uma vez, ao montar, guardando quem tinha o foco para devolver ao fechar.
  useEffect(() => {
    const d = dialogo.current!;
    if (d.open) return;
    origem.current = document.activeElement;
    d.showModal();
  }, []);

  // A roda do mouse (e a pinça do touchpad, que chega como roda com Ctrl) precisa de preventDefault: ouvinte não passivo.
  useEffect(() => {
    const d = dialogo.current!;
    const aoRolar = (e: WheelEvent) => {
      e.preventDefault();
      const s = Math.min(ZOOM_MAX, Math.max(1, zoom.current.s * (e.deltaY < 0 ? 1.15 : 1 / 1.15)));
      ampliar(e.clientX, e.clientY, s, false);
    };
    d.addEventListener("wheel", aoRolar, { passive: false });
    return () => d.removeEventListener("wheel", aoRolar);
  });

  useEffect(() => {
    if (!foto || principalDireto || carregadas.has(foto.id)) return;
    const grande = new Image();
    grande.onload = () => setCarregadas((c) => new Set(c).add(foto.id));
    grande.src = urlPublica(foto.caminho);
    return () => {
      grande.onload = null;
    };
  }, [foto, carregadas, principalDireto]);

  const aoTocar = (e: PointerEvent<HTMLDialogElement>) => {
    if ((e.target as Element).closest("button")) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    toques.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (toques.current.size === 2) {
      const [a, b] = [...toques.current.values()];
      pinca.current = { d: Math.hypot(a.x - b.x, a.y - b.y), s: zoom.current.s };
      arrasto.current = null;
    } else if (toques.current.size === 1) {
      arrasto.current = { x: e.clientX, y: e.clientY, z: zoom.current, moveu: false };
    }
  };

  const aoMover = (e: PointerEvent<HTMLDialogElement>) => {
    if (!toques.current.has(e.pointerId)) return;
    toques.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const p = pinca.current;
    const a = arrasto.current;
    if (p && toques.current.size === 2) {
      const [t1, t2] = [...toques.current.values()];
      const s = Math.min(ZOOM_MAX, Math.max(1, (p.s * Math.hypot(t1.x - t2.x, t1.y - t2.y)) / p.d));
      ampliar((t1.x + t2.x) / 2, (t1.y + t2.y) / 2, s, false);
    } else if (a) {
      const dx = e.clientX - a.x;
      const dy = e.clientY - a.y;
      if (Math.abs(dx) + Math.abs(dy) > 6) a.moveu = true;
      if (a.z.s > 1) {
        const d = dialogo.current!;
        zoom.current = limitarZoom({ ...a.z, x: a.z.x + dx, y: a.z.y + dy }, d.clientWidth, d.clientHeight);
        aplicar(false);
      } else if (dy > Math.abs(dx) && imagem.current) {
        // Arrastar para baixo: a foto acompanha o dedo e vai esmaecendo.
        const img = imagem.current;
        img.style.transition = "none";
        img.style.transform = `translateY(${dy}px)`;
        img.style.opacity = String(Math.max(0.4, 1 - dy / 400));
      }
    }
  };

  const aoSoltar = (e: PointerEvent<HTMLDialogElement>) => {
    if (!toques.current.delete(e.pointerId)) return;
    if (pinca.current) {
      if (toques.current.size < 2) pinca.current = null;
      // O dedo que ficou continua movendo a foto ampliada, a partir de onde está (sem toque novo). Na foto inteira, nada.
      const [resto] = toques.current.values();
      if (toques.current.size === 1 && zoom.current.s > 1) arrasto.current = { ...resto, z: zoom.current, moveu: true };
      return;
    }
    const a = arrasto.current;
    arrasto.current = null;
    if (!a) return;
    const dx = e.clientX - a.x;
    const dy = e.clientY - a.y;
    if (zoom.current.s === 1 && a.moveu) {
      const lado = decidirDeslize(dx, dy);
      if (lado === 0 && fechaAoSoltar(dy)) return fechar();
      if (lado !== 0) ir(lado);
      aplicar(true);
      return;
    }
    if (!a.moveu && e.type === "pointerup") {
      // Toque duplo: amplia onde tocou, ou volta à foto inteira.
      if (e.timeStamp - ultimoToque.current < TOQUE_DUPLO_MS) {
        ampliar(e.clientX, e.clientY, zoom.current.s > 1 ? 1 : ZOOM_TOQUE_DUPLO, true);
        ultimoToque.current = -Infinity;
      } else {
        ultimoToque.current = e.timeStamp;
      }
    }
  };

  // Cancelado (o navegador tomou o gesto): só desfaz. Nunca troca a foto nem fecha com coordenadas velhas.
  const aoCancelar = (e: PointerEvent<HTMLDialogElement>) => {
    if (!toques.current.delete(e.pointerId)) return;
    pinca.current = null;
    arrasto.current = null;
    ultimoToque.current = -Infinity;
    aplicar(true);
  };

  const botaoRedondo = "flex items-center justify-center rounded-pilula bg-tinta/55 text-papel";

  // Portal no <body>: fora do contêiner de gestos da revista (os eventos ainda sobem pela árvore do React, e a Transicao os ignora).
  return createPortal(
    <dialog
      ref={dialogo}
      aria-label="Foto inteira"
      onClose={() => {
        const o = origem.current;
        if (o instanceof HTMLElement && o !== document.body) o.focus();
        onFechar(atual);
      }}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") ir(1);
        if (e.key === "ArrowLeft") ir(-1);
      }}
      onPointerDown={aoTocar}
      onPointerMove={aoMover}
      onPointerUp={aoSoltar}
      onPointerCancel={aoCancelar}
      className="visor fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none touch-none overflow-hidden border-0 bg-tinta p-0 text-papel backdrop:bg-tinta [&_:focus-visible]:outline-papel"
    >
      {foto ? (
        // eslint-disable-next-line @next/next/no-img-element -- versões próprias do Storage (ver Foto.tsx)
        <img
          key={foto.id}
          ref={imagem}
          src={urlPublica(principalDireto || carregadas.has(foto.id) ? foto.caminho : caminhoVersao(foto.caminho, 800))}
          alt={nomeDaFoto(atual)}
          draggable={false}
          className="absolute inset-0 h-full w-full origin-top-left object-contain select-none will-change-transform"
        />
      ) : null}
      <button type="button" aria-label="Fechar foto" onClick={fechar} className={`${botaoRedondo} absolute top-[calc(8px+env(safe-area-inset-top))] right-2 z-[2] h-12 w-12`}>
        <X size={24} strokeWidth={1.5} aria-hidden="true" />
      </button>
      {fotos.length > 1 ? (
        <>
          <p aria-live="polite" className="sr-only">{atual + 1} de {fotos.length}</p>
          <div className="pointer-events-none absolute inset-x-0 top-1/2 z-[2] hidden -translate-y-1/2 justify-between px-4 pc:flex">
            <button type="button" aria-label="Foto anterior" disabled={atual === 0} onClick={() => ir(-1)} className={`${botaoRedondo} pointer-events-auto h-14 w-14 disabled:opacity-30`}>
              <ChevronLeft size={28} strokeWidth={1.5} aria-hidden="true" />
            </button>
            <button type="button" aria-label="Próxima foto" disabled={atual === fotos.length - 1} onClick={() => ir(1)} className={`${botaoRedondo} pointer-events-auto h-14 w-14 disabled:opacity-30`}>
              <ChevronRight size={28} strokeWidth={1.5} aria-hidden="true" />
            </button>
          </div>
        </>
      ) : null}
      {/* Esmaecido funcional: a legenda clara continua legível sobre qualquer foto. */}
      <p className="pointer-events-none absolute inset-x-0 bottom-0 z-[2] bg-linear-to-b from-transparent to-tinta/70 px-5 pt-8 pb-[calc(16px+env(safe-area-inset-bottom))] text-center text-sm/[1.4] text-papel/85">
        {legenda}
      </p>
    </dialog>,
    document.body,
  );
}
