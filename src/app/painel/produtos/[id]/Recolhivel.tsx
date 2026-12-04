import type { ReactNode } from "react";

// Abstração justificada por repetição real (dados da peça, cartão da cor e nome da cor): abre e fecha em 150ms, sem transição com movimento reduzido.
// O conteúdo fechado continua montado, só invisível: não se perde número digitado nem envio de foto em andamento.
export function Recolhivel({ id, aberto, children }: { id: string; aberto: boolean; children: ReactNode }) {
  return (
    <div
      id={id}
      className={`grid grid-cols-1 duration-150 motion-reduce:transition-none ${aberto ? "grid-rows-[1fr] transition-[grid-template-rows]" : "invisible grid-rows-[0fr] transition-[grid-template-rows,visibility]"}`}
    >
      {/* A folga lateral deixa o anel de foco aparecer inteiro apesar do corte; `relative` prende aqui os campos sr-only, que alongariam a página. */}
      <div className="relative -mx-1 min-h-0 overflow-hidden px-1">{children}</div>
    </div>
  );
}
