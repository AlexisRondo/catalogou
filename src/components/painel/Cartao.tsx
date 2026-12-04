import type { ReactNode } from "react";

// Abstração justificada por repetição real: o cartão branco do painel aparece em todas as telas.
export function Cartao({ children, className = "", semPadding = false }: { children: ReactNode; className?: string; semPadding?: boolean }) {
  return <div className={`rounded-campo border border-linha bg-branco ${semPadding ? "" : "p-4"} ${className}`}>{children}</div>;
}
