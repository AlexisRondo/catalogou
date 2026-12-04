"use client";

import { AvisoErro } from "@/components/painel/AvisoErro";
import { Botao } from "@/components/ui/Botao";

// Erro inesperado numa tela do painel (ex.: falha ao ler a loja da sessão): aviso no lugar de mandar para "Crie sua loja".
export default function ErroPainel({ retry }: { error: unknown; retry: () => void }) {
  return (
    <main className="mx-auto flex w-full max-w-[960px] flex-col items-start gap-4 px-5 py-6 lg:px-8 lg:py-8">
      <AvisoErro oque="esta tela" />
      <Botao variante="secundario" onClick={() => retry()}>Tentar de novo</Botao>
    </main>
  );
}
