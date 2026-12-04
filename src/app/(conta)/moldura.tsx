import Link from "next/link";
import type { ReactNode } from "react";
import { MarcaPalavra } from "@/components/marca/Marca";

// Abstração justificada por repetição real: usada em 3+ páginas (entrar, cadastro, painel...).
// Conta e admin ficam fora do layout do painel, então a cor de ação caramelo é fixada aqui.
// Folha de papel: logo no alto, em faixa com fio; o corpo tem largura de leitura também no computador.
export function Moldura({ titulo, acao, children }: { titulo: string; acao?: ReactNode; children: ReactNode }) {
  return (
    <div data-destaque="caramelo" className="min-h-screen bg-papel">
      <header className="border-b border-linha">
        <div className="mx-auto flex h-14 w-full max-w-[480px] items-center justify-between px-5">
          <Link href="/" aria-label="Catalogou, página inicial" className="inline-flex min-h-11 items-center">
            <MarcaPalavra altura={24} />
          </Link>
          {acao}
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-[480px] flex-col gap-5 px-5 pb-8 pt-7 lg:pt-12">
        <h1 className="t-titulo">{titulo}</h1>
        {children}
      </main>
    </div>
  );
}
