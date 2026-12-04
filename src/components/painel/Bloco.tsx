import type { ReactNode } from "react";

// Abstração justificada por repetição real: a tela Loja separa o conteúdo em cartões brancos (5 usos).
// "compacto" tira o recuo de cima e de baixo (linha inteira que é link).
export function Bloco({ children, compacto = false }: { children: ReactNode; compacto?: boolean }) {
  return <section className={`flex flex-col gap-3 rounded-cartao border border-linha bg-branco px-4 ${compacto ? "" : "py-4"}`}>{children}</section>;
}
