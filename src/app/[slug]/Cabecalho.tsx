import { ChevronLeft, List, ShoppingBag } from "lucide-react";
import { urlPublica } from "@/lib/fotos-url";

// MASTER 5.5 e revista.md 2: 56px, fundo --mesa; "‹ Revistas" à esquerda (sem ele na loja com uma revista só), nome ou logo
// no meio, sumário e sacola à direita. Logo abaixo do nome, `indicador` ("2 de 11"), no mesmo lugar em todas as páginas, só no
// celular e no tablet (no PC o rodapé já mostra); decorativo, quem anuncia a página é a região aria-live da Revista. `pulso` sobe a cada peça adicionada (o contador pulsa); `recente` mostra "Adicionado" junto da sacola (desktop).
export function Cabecalho({ nome, logo, voltar, quantidadeSacola, pulso, recente, onSumario, onSacola, sumarioAberto, indicador }: {
  nome: string; logo: string | null; voltar: (() => void) | null; quantidadeSacola: number; pulso: number; recente: string | null; indicador: string;
  onSumario: () => void; onSacola: () => void; sumarioAberto: boolean;
}) {
  return (
    <header className="flex h-14 shrink-0 items-center gap-2 px-3">
      <div className="flex flex-1 basis-0">
        {voltar ? (
          <button type="button" onClick={voltar} className="-ml-1 flex h-11 items-center gap-0.5 pr-2 text-base font-medium">
            <ChevronLeft size={24} strokeWidth={1.5} aria-hidden="true" />
            Revistas
          </button>
        ) : null}
      </div>
      <div className="flex min-w-0 max-w-[50%] flex-col items-center">
        {logo ? (
          // eslint-disable-next-line @next/next/no-img-element -- logo único de 512px do Storage
          <img src={urlPublica(logo)} alt={nome} height={32} className="h-8 w-auto max-w-full object-contain" />
        ) : (
          <p className="max-w-full truncate font-titulo text-xl/[1.2] font-semibold">{nome}</p>
        )}
        <p aria-hidden="true" className="text-xs/[1.3] text-tinta-2 tabular-nums pc:hidden">{indicador}</p>
      </div>
      <div className="relative flex flex-1 basis-0 items-center justify-end">
        <button type="button" aria-label="Abrir sumário" aria-haspopup="dialog" aria-expanded={sumarioAberto} onClick={onSumario} className="flex h-11 w-11 items-center justify-center">
          <List size={24} strokeWidth={1.5} aria-hidden="true" />
        </button>
        <button type="button" aria-haspopup="dialog" aria-label={quantidadeSacola ? `Abrir sacola, ${quantidadeSacola} ${quantidadeSacola === 1 ? "peça" : "peças"}` : "Abrir sacola"} onClick={onSacola} className="relative flex h-11 w-11 items-center justify-center">
          <ShoppingBag size={24} strokeWidth={1.5} aria-hidden="true" />
          {quantidadeSacola > 0 ? (
            <span key={pulso} aria-hidden="true" className={`absolute top-1 right-0 flex h-5 min-w-5 items-center justify-center rounded-pilula bg-destaque px-1 text-xs/[1.2] font-semibold text-sobre-destaque ${pulso > 0 ? "pulsa" : ""}`}>
              {quantidadeSacola}
            </span>
          ) : null}
        </button>
        {recente ? (
          <p aria-hidden="true" className="absolute top-full right-0 z-30 hidden rounded-campo bg-destaque px-3 py-1.5 text-sm/[1.4] font-medium whitespace-nowrap text-sobre-destaque shadow-flutuante pc:block">{recente}</p>
        ) : null}
      </div>
    </header>
  );
}
