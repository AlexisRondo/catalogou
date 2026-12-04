"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { decidirDeslize, decidirInicioDoToque } from "@/lib/navegacao";

// VIRADA DE REVISTA (revista.md 3, ajustes de 2026-12-02). Monta só a unidade atual e as vizinhas (±1), empilhadas na mesma
// célula do grid. A atual tem data-virada="atual"; as outras ficam inertes e escondidas pelo CSS (globals.css, [data-virada]).
// Ao mudar `indice` com `direcao` ≠ 0, a que sai recebe "sai-frente"/"sai-tras" e a que entra parte de "vem-frente"/"vem-tras"
// (é o estado em que as vizinhas esperam) até "atual": quem gira a folha na lombada é a transição CSS, e a que sai continua à
// vista até o giro terminar. Uma nova virada no meio da anterior recomeça dos valores do momento, sem esperar o fim.
// `direcao` 0 (sumário, endereço) troca sem animar.
//
// Gestos: não segue o dedo. No fim do gesto, decidirDeslize(dx, dy) decide se vira (`onVirar`). Mouse e caneta decidem no
// pointerup. O dedo (ajustes de 2026-12-02) decide nos primeiros 6px, por decidirInicioDoToque, se o gesto é de virar ou de
// rolar, e nunca faz os dois: no de virar, a revista segura a rolagem (preventDefault no touchmove, ouvinte nativo não
// passivo) e decide no touchend; no de rolar, o navegador rola e a página não vira. Se o navegador já tiver começado a rolar
// (touchmove não cancelável), conta como rolar. Se o ponteiro andou mais de 10px, o clique seguinte é engolido: deslizar nunca escolhe tamanho nem abre o
// visor. Teclado, setas e sumário ficam na Revista e só mudam `indice`.
export type PropsTransicao = {
  indice: number;
  direcao: -1 | 0 | 1;
  total: number;
  renderUnidade: (i: number) => ReactNode; // uma página (celular) ou um spread (PC)
  desktop: boolean; // PC: gira uma página do spread de cada vez, em 800ms
  onVirar: (delta: 1 | -1) => void;
  onConcluir: () => void;
};

// `desistiu`: a virada desfaz outra ainda no meio do giro.
type Saida = { de: number; frente: boolean; desistiu: boolean };
type Gesto = { id: number; x: number; y: number; andou: boolean };

// Rede de segurança do onConcluir: a que sai some quando o giro termina (600ms no celular, 800ms no PC, 120ms no movimento
// reduzido). Se essa transição não rodar (ex.: A→B→A no mesmo quadro, a que sai já estava escondida), conclui assim mesmo.
const espera = (desktop: boolean) => (desktop ? 800 : 600) + 150;

// Eventos de dentro de <dialog> (tela cheia) chegam aqui pela árvore do React: nunca viram página.
const dentroDeDialogo = (e: { target: EventTarget | null }) => (e.target as Element | null)?.closest("dialog") != null;

export function Transicao({ indice, direcao, total, renderUnidade, desktop, onVirar, onConcluir }: PropsTransicao) {
  const raiz = useRef<HTMLDivElement | null>(null);
  const gesto = useRef<Gesto | null>(null);
  const engolirClique = useRef(false);
  const esperando = useRef(false); // virada animada aguardando o transitionend da que sai
  const reserva = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const concluirRef = useRef(onConcluir);
  const onVirarRef = useRef(onVirar); // os ouvintes nativos de toque são registrados uma vez só

  // Uma vez por virada: pelo transitionend da que sai ou pela reserva, o que vier primeiro.
  const concluir = () => {
    clearTimeout(reserva.current);
    reserva.current = undefined;
    esperando.current = false;
    concluirRef.current();
  };
  // Giro terminado: a que saiu volta a ser vizinha comum. Sem isso, ela guardaria a camada de quem sai e, na próxima virada para
  // ela, apareceria na frente antes da metade do giro.
  const terminar = () => {
    concluir();
    setSaida(null);
  };

  // A unidade que está saindo, derivada da mudança de `indice` durante o render (sem um quadro com o estado antigo).
  const [anterior, setAnterior] = useState(indice);
  const [saida, setSaida] = useState<Saida | null>(null);
  const animar = direcao !== 0 && Math.abs(indice - anterior) === 1;
  if (indice !== anterior) {
    setAnterior(indice);
    setSaida(animar ? { de: anterior, frente: indice > anterior, desistiu: saida?.de === indice } : null);
  }

  useLayoutEffect(() => {
    concluirRef.current = onConcluir;
    onVirarRef.current = onVirar;
  });
  useLayoutEffect(() => {
    // Virada anterior ainda sem concluir (nova virada no meio dela): conclui agora, para nunca ficar sem.
    if (esperando.current) concluir();
    // Só anima quando a que entra já estava montada como vizinha; senão, conclui na hora.
    if (saida !== null && saida.de !== indice) {
      esperando.current = true;
      reserva.current = setTimeout(terminar, espera(desktop));
    } else {
      concluir();
    }
    // Só a mudança de índice dispara (onConcluir muda a cada render da Revista).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [indice]);

  // Clique depois de deslizar: engolido na captura, antes de qualquer botão (inclusive ouvintes nativos dentro da página).
  // A marca só vale para o clique que fecha o gesto: ela cai logo depois do pointerup (o toque que desliza nem gera clique)
  // e em qualquer tecla, para Enter/Espaço, .click() e leitores de tela nunca perderem um clique.
  useEffect(() => {
    const el = raiz.current!;
    const aoClicar = (e: MouseEvent) => {
      if (!engolirClique.current) return;
      engolirClique.current = false;
      e.stopPropagation();
      e.preventDefault();
    };
    const aoTeclar = () => {
      engolirClique.current = false;
    };
    // Toque de um dedo só; null com dois dedos (pinça) ou dentro do visor.
    let toque: { x: number; y: number; modo: "virar" | "rolar" | null } | null = null;
    const aoTocar = (e: TouchEvent) => {
      const t = e.touches[0];
      toque = e.touches.length === 1 && !dentroDeDialogo(e) ? { x: t.clientX, y: t.clientY, modo: null } : null;
    };
    const aoMover = (e: TouchEvent) => {
      if (e.touches.length > 1) toque = null;
      if (!toque) return;
      if (toque.modo === null) {
        const t = e.touches[0];
        const modo = decidirInicioDoToque(t.clientX - toque.x, t.clientY - toque.y);
        toque.modo = modo === "virar" && !e.cancelable ? "rolar" : modo;
      }
      if (toque.modo === "virar") e.preventDefault();
    };
    const aoSoltar = (e: TouchEvent) => {
      const ini = toque;
      toque = null;
      const t = e.changedTouches[0];
      if (!ini || ini.modo !== "virar" || !t || e.touches.length > 0) return;
      const delta = decidirDeslize(t.clientX - ini.x, t.clientY - ini.y);
      if (delta !== 0) onVirarRef.current(delta);
    };
    const aoCancelar = () => {
      toque = null;
    };
    el.addEventListener("click", aoClicar, true);
    el.addEventListener("keydown", aoTeclar, true);
    el.addEventListener("touchstart", aoTocar, { passive: true });
    el.addEventListener("touchmove", aoMover, { passive: false });
    el.addEventListener("touchend", aoSoltar);
    el.addEventListener("touchcancel", aoCancelar);
    return () => {
      el.removeEventListener("click", aoClicar, true);
      el.removeEventListener("keydown", aoTeclar, true);
      el.removeEventListener("touchstart", aoTocar);
      el.removeEventListener("touchmove", aoMover);
      el.removeEventListener("touchend", aoSoltar);
      el.removeEventListener("touchcancel", aoCancelar);
      clearTimeout(reserva.current);
    };
  }, []);

  const estado = (i: number) => {
    if (i === indice) return "atual";
    if (saida?.de === i) return saida.frente ? "sai-frente" : "sai-tras";
    return i < indice ? "vem-tras" : "vem-frente";
  };

  const unidades: ReactNode[] = [];
  for (let i = Math.max(0, indice - 1); i <= Math.min(total - 1, indice + 1); i++) {
    const atual = i === indice;
    const saindo = saida?.de === i;
    unidades.push(
      <div
        key={i}
        data-virada={estado(i)}
        inert={!atual}
        aria-hidden={!atual}
        className="flex min-h-0 min-w-0 justify-center [grid-area:1/1]"
        onTransitionEnd={(e) => {
          // O visibility da que sai muda só no fim do giro (atraso no CSS): é o fim da virada.
          if (e.target !== e.currentTarget || e.propertyName !== "visibility" || !saindo || !esperando.current) return;
          terminar();
        }}
      >
        {renderUnidade(i)}
      </div>,
    );
  }

  return (
    <div
      ref={raiz}
      data-giro={desktop ? "pc" : "celular"}
      data-desistiu={saida?.desistiu ? "" : undefined}
      data-sem-animar={direcao === 0 ? "" : undefined}
      // pan-y: o arraste vertical rola as informações do produto; o horizontal fica com a revista. A pinça continua dando zoom.
      className="absolute inset-0 grid touch-pan-y touch-pinch-zoom grid-cols-1 grid-rows-1 overflow-clip select-none"
      style={{ overflowClipMargin: "8px" }}
      onPointerDown={(e) => {
        // Outro dedo no meio do gesto: ignora. Um ponteiro primário novo sempre recomeça (gesto perdido nunca trava a revista).
        if (gesto.current && gesto.current.id !== e.pointerId && !e.isPrimary) return;
        engolirClique.current = false;
        gesto.current = null;
        if (dentroDeDialogo(e) || (e.pointerType === "mouse" && e.button !== 0)) return;
        gesto.current = { id: e.pointerId, x: e.clientX, y: e.clientY, andou: false };
      }}
      onPointerMove={(e) => {
        const g = gesto.current;
        if (!g || g.id !== e.pointerId || g.andou) return;
        if (Math.abs(e.clientX - g.x) > 10 || Math.abs(e.clientY - g.y) > 10) {
          g.andou = true;
          engolirClique.current = true;
          // Captura o ponteiro: o pointerup chega aqui mesmo se soltar sobre uma seta ou fora da janela.
          e.currentTarget.setPointerCapture(e.pointerId);
        }
      }}
      onPointerUp={(e) => {
        const g = gesto.current;
        if (!g || g.id !== e.pointerId) return;
        gesto.current = null;
        setTimeout(() => {
          engolirClique.current = false;
        }, 0);
        if (e.pointerType === "touch") return; // o dedo decide no touchend
        const delta = decidirDeslize(e.clientX - g.x, e.clientY - g.y);
        if (delta !== 0) onVirar(delta);
      }}
      onPointerCancel={(e) => {
        if (gesto.current?.id !== e.pointerId) return;
        gesto.current = null;
        engolirClique.current = false;
      }}
    >
      {unidades}
    </div>
  );
}
