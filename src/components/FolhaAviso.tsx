import Link from "next/link";
import type { ReactNode } from "react";

// Repetição real: 3 telas de "não encontrada" (loja, nas duas rotas, e página). loja-publica.html, seção "Não encontrada":
// folha de papel centrada sobre a mesa, com folhas empilhadas e lombada, e "Feito com Catalogou" no pé.
export function FolhaAviso({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-1 items-center justify-center bg-mesa p-6 font-texto text-tinta">
      <div className="relative w-full max-w-sm bg-papel px-7 pt-10 pb-5 text-center folhas-cel">
        <h1 className="font-titulo text-[34px]/[1.1] font-medium text-balance">{titulo}</h1>
        <div className="mt-3 text-tinta-2">{children}</div>
        <p className="mt-7 text-[13px] text-tinta-3">
          <Link href="/" prefetch={false} className="inline-flex min-h-11 items-center underline underline-offset-[3px]">Feito com Catalogou</Link>
        </p>
        <span aria-hidden="true" className="lombada-folha pointer-events-none absolute inset-0" />
      </div>
    </main>
  );
}
