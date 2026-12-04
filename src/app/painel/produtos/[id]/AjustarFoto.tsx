"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { Botao } from "@/components/ui/Botao";
import { encaixeInteira, molduraInicial, moverMoldura, type Ajuste } from "@/lib/ajuste-foto";

type Modo = "recortar" | "inteira";

// Tela "Ajustar foto" (MASTER 6): a foto não é 4:5, então a lojista escolhe entre recortar (moldura 4:5 arrastável)
// ou foto inteira sobre o próprio fundo desfocado. `aoEscolher(null)` pula a foto.
export function AjustarFoto(
  { url, largura, altura, aoEscolher }:
  { url: string; largura: number; altura: number; aoEscolher: (ajuste: Ajuste | null) => void },
) {
  const ref = useRef<HTMLDialogElement>(null);
  const foto = useRef<HTMLDivElement>(null);
  const resolvido = useRef(false);
  const arrasto = useRef<{ x: number; y: number } | null>(null);
  const id = useId();
  const [modo, setModo] = useState<Modo>("recortar");
  const [moldura, setMoldura] = useState(() => molduraInicial(largura, altura));

  useEffect(() => {
    ref.current?.showModal();
  }, []);

  function resolver(ajuste: Ajuste | null) {
    if (resolvido.current) return;
    resolvido.current = true;
    aoEscolher(ajuste);
  }

  function usar() {
    resolver(modo === "recortar" ? { modo, recorte: moldura } : { modo });
    ref.current?.close();
  }

  function mover(dx: number, dy: number) {
    setMoldura((m) => moverMoldura(m, dx, dy, largura, altura));
  }

  function aoArrastar(e: PointerEvent<HTMLDivElement>) {
    if (!arrasto.current || !foto.current) return;
    const k = largura / foto.current.clientWidth;
    mover((e.clientX - arrasto.current.x) * k, (e.clientY - arrasto.current.y) * k);
    arrasto.current = { x: e.clientX, y: e.clientY };
  }

  function aoTeclar(e: KeyboardEvent<HTMLDivElement>) {
    const passo = { ArrowLeft: [-0.02 * largura, 0], ArrowRight: [0.02 * largura, 0], ArrowUp: [0, -0.02 * altura], ArrowDown: [0, 0.02 * altura] }[e.key];
    if (!passo) return;
    e.preventDefault();
    mover(passo[0], passo[1]);
  }

  const { tela, foto: dentro } = encaixeInteira(largura, altura);
  const pct = (v: number, total: number) => `${(v / total) * 100}%`;

  return (
    // "visible": continua na tela mesmo se o cartão da cor fechar no meio de um envio de várias fotos.
    <dialog
      ref={ref} aria-labelledby={`${id}-titulo`} onClose={() => resolver(null)}
      className="visible m-auto max-h-[calc(100%-2rem)] w-[calc(100%-2rem)] max-w-[560px] overflow-y-auto rounded-campo border border-linha bg-branco p-6 text-tinta backdrop:bg-tinta/40"
    >
      <div className="flex flex-col gap-4">
        <h2 id={`${id}-titulo`} className="t-subtitulo">Ajustar foto</h2>
        <p className="text-sm text-tinta-2">Todas as fotos ficam em 4:5 (mais altas que largas). Escolha como esta foto vai caber.</p>
        <div
          ref={foto} className="relative mx-auto w-full select-none overflow-hidden bg-mesa"
          style={{ aspectRatio: `${largura} / ${altura}`, maxWidth: `min(100%, calc(50vh * ${largura / altura}))` }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={url} alt="" draggable={false} className="absolute inset-0 h-full w-full" />
          {modo === "recortar" ? (
            <div
              role="group" aria-label="Moldura do recorte; use as setas para mover" tabIndex={0}
              onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); arrasto.current = { x: e.clientX, y: e.clientY }; }}
              onPointerMove={aoArrastar}
              onPointerUp={() => { arrasto.current = null; }}
              onPointerCancel={() => { arrasto.current = null; }}
              onKeyDown={aoTeclar}
              className="absolute cursor-move touch-none border-2 border-branco shadow-[0_0_0_9999px_rgb(0_0_0/0.5)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco"
              style={{ left: pct(moldura.x, largura), top: pct(moldura.y, altura), width: pct(moldura.largura, largura), height: pct(moldura.altura, altura) }}
            />
          ) : null}
        </div>
        <fieldset className="grid grid-cols-2 gap-3">
          <legend className="mb-2 text-sm font-medium">Como encaixar</legend>
          <label className="flex cursor-pointer flex-col items-center gap-2 text-sm">
            <span className="relative block aspect-[4/5] w-24 overflow-hidden rounded-campo border border-linha bg-mesa">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={url} alt="" className="absolute max-w-none"
                style={{ width: pct(largura, moldura.largura), left: pct(-moldura.x, moldura.largura), top: pct(-moldura.y, moldura.altura) }}
              />
            </span>
            <span className="flex items-center gap-2">
              <input type="radio" name={`${id}-modo`} value="recortar" checked={modo === "recortar"} onChange={() => setModo("recortar")} />
              Recortar
            </span>
          </label>
          <label className="flex cursor-pointer flex-col items-center gap-2 text-sm">
            <span className="relative block aspect-[4/5] w-24 overflow-hidden rounded-campo border border-linha bg-mesa">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={url} alt="" className="absolute inset-0 h-full w-full scale-110 object-cover blur-md" />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={url} alt="" className="absolute max-w-none"
                style={{ width: pct(dentro.largura, tela.largura), left: pct(dentro.x, tela.largura), top: pct(dentro.y, tela.altura) }}
              />
            </span>
            <span className="flex items-center gap-2">
              <input type="radio" name={`${id}-modo`} value="inteira" checked={modo === "inteira"} onChange={() => setModo("inteira")} />
              Foto inteira
            </span>
          </label>
        </fieldset>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Botao variante="secundario" onClick={() => ref.current?.close()}>Cancelar</Botao>
          <Botao onClick={usar}>Usar foto</Botao>
        </div>
      </div>
    </dialog>
  );
}
