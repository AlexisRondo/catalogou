import { Minus, Plus } from "lucide-react";
import { EtiquetaStatus } from "@/components/ui/EtiquetaStatus";
import { semEstoque } from "@/lib/status";
import type { VarianteRevista } from "@/lib/vitrine";

// Quantidade em cada tamanho (revista.md 6): uma linha por tamanho, com − n + de 44px e o status; sem estoque, só o status.
// `limite`: quantas ainda cabem, já descontado o carrinho. O + no limite continua tocável e avisa o motivo (onLimite).
// `chamar`: toque no Adicionar apagado; o grupo ganha data-chamar e os + dos tamanhos com estoque piscam.
export function SeletorTamanho({ linhas, chamar = false, onAlterar, onLimite }: {
  linhas: { variante: VarianteRevista; quantidade: number; limite: number }[]; chamar?: boolean;
  onAlterar: (varianteId: string, quantidade: number) => void; onLimite: (variante: VarianteRevista) => void;
}) {
  // aria-disabled (e não disabled) para o foco não se perder quando a quantidade chega ao limite.
  const botao = "flex h-11 w-11 baixa:h-9! baixa:w-9! shrink-0 items-center justify-center rounded-pilula border border-borda-campo aria-disabled:opacity-45";
  return (
    <div role="group" aria-label="Tamanho" data-chamar={chamar ? "" : undefined} className="flex flex-col gap-1 baixa:gap-0.5!">
      {linhas.map(({ variante: v, quantidade, limite }) => (
        <div key={v.id} data-tamanho={v.tamanho} className="flex gap-2">
          <span className={`flex min-w-10 items-center text-base font-medium ${semEstoque(v.status) ? "h-8 text-tinta-3" : "h-11 baixa:h-9!"}`}>{v.tamanho}</span>
          {/* Na coluna estreita do PC, o selo cai para baixo do − n +, alinhado com ele. */}
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            {semEstoque(v.status) ? null : (
              <div className="flex items-center">
                <button type="button" aria-label={`Diminuir ${v.tamanho}`} aria-disabled={quantidade === 0} onClick={() => quantidade > 0 && onAlterar(v.id, quantidade - 1)} className={botao}>
                  <Minus size={20} strokeWidth={1.5} aria-hidden="true" />
                </button>
                <span aria-live="polite" aria-atomic="true" className="w-8 text-center text-base font-medium tabular-nums">{quantidade}</span>
                <button
                  type="button"
                  aria-label={`Aumentar ${v.tamanho}`}
                  aria-disabled={quantidade >= limite}
                  onClick={() => (quantidade < limite ? onAlterar(v.id, quantidade + 1) : onLimite(v))}
                  className={`${botao} ${chamar ? "chamar-tamanho" : ""}`}
                >
                  <Plus size={20} strokeWidth={1.5} aria-hidden="true" />
                </button>
              </div>
            )}
            {v.status === "disponivel" ? null : <EtiquetaStatus status={v.status} quantidade={v.quantidade} />}
          </div>
        </div>
      ))}
    </div>
  );
}
