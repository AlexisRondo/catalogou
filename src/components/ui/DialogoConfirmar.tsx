"use client";

// API: const [confirmar, dialogo] = useConfirmar(); renderize {dialogo} em qualquer lugar (inclusive dentro de <form>: não há <form> interno) e use `if (await confirmar({ titulo, texto, rotuloConfirmar, perigo })) ...` (true = confirmou; Esc/Cancelar = false).
// Um novo confirmar() com outro pendente resolve o anterior com false; ao desmontar, o pendente resolve false. Clicar no fundo NÃO fecha (comportamento nativo do <dialog>).
// Abstração justificada por repetição real: cancelar pedido, remover item, suspender e recusar loja.
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Botao } from "./Botao";

export type OpcoesConfirmar = { titulo: string; texto: string; rotuloConfirmar: string; rotuloCancelar?: string; perigo?: boolean };

export function useConfirmar(): [(o: OpcoesConfirmar) => Promise<boolean>, ReactNode] {
  const ref = useRef<HTMLDialogElement>(null);
  const resolver = useRef<((ok: boolean) => void) | null>(null);
  const [opcoes, setOpcoes] = useState<OpcoesConfirmar | null>(null);
  const id = useId();

  const confirmar = useCallback((o: OpcoesConfirmar) => new Promise<boolean>((resolve) => {
    resolver.current?.(false);
    resolver.current = resolve;
    setOpcoes({ ...o });
  }), []);

  // Abre o <dialog> modal depois que o texto foi renderizado; o navegador prende o foco e devolve ao botão de origem ao fechar.
  useEffect(() => {
    const d = ref.current;
    if (opcoes && d && !d.open) {
      d.returnValue = "";
      d.showModal();
    }
  }, [opcoes]);

  useEffect(() => () => { resolver.current?.(false); resolver.current = null; }, []);

  const dialogo = (
    <dialog
      ref={ref}
      aria-labelledby={`${id}-titulo`}
      aria-describedby={`${id}-texto`}
      onClose={(e) => {
        resolver.current?.(e.currentTarget.returnValue === "ok");
        resolver.current = null;
        setOpcoes(null);
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-[420px] rounded-campo border border-linha bg-branco p-6 text-tinta backdrop:bg-tinta/40"
    >
      {opcoes ? (
        <div className="flex flex-col gap-4">
          <h2 id={`${id}-titulo`} className="t-subtitulo">{opcoes.titulo}</h2>
          <p id={`${id}-texto`} className="text-base text-tinta-2">{opcoes.texto}</p>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Botao variante="secundario" onClick={() => ref.current?.close("cancelar")}>{opcoes.rotuloCancelar ?? "Cancelar"}</Botao>
            <Botao variante={opcoes.perigo ? "perigo" : "principal"} onClick={() => ref.current?.close("ok")}>{opcoes.rotuloConfirmar}</Botao>
          </div>
        </div>
      ) : null}
    </dialog>
  );
  return [confirmar, dialogo];
}
