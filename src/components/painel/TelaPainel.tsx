import type { ReactNode } from "react";

// Abstração justificada por repetição real: moldura de todas as telas do painel (título, ação, largura máxima).
// "acima" é um bloco antes do título (ex.: link Voltar). Com a barra lateral (grupo "painel" com nav[data-painel]) o conteúdo fica à esquerda, junto dela; sem ela fica centralizado.
export function TelaPainel({ titulo, acao, acima, children }: { titulo: string; acao?: ReactNode; acima?: ReactNode; children: ReactNode }) {
  return (
    <main className="mx-auto group-has-[nav[data-painel]]/painel:lg:mx-0 flex w-full max-w-[960px] flex-col gap-4 px-5 pb-6 pt-9 lg:px-8 lg:py-8">
      {acima}
      <div className="flex items-center justify-between gap-3">
        <h1 className="t-titulo">{titulo}</h1>
        {acao}
      </div>
      {children}
    </main>
  );
}
