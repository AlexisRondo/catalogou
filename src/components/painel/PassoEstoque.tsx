import { Minus, Plus } from "lucide-react";

const MAXIMO = 99999;
const BOTAO = "grid h-11 w-11 shrink-0 place-items-center rounded-pilula text-tinta disabled:opacity-40";

// Abstração justificada por repetição real: o mesmo campo "− número +" serve ao Para repor e a cada tamanho do cartão de cor.
// O texto fica em string, como no campo: quem usa decide a validação ao salvar. Digitação inválida conta como 0 nos botões.
export function PassoEstoque({ valor, onMudar, rotulo, nomeCurto }: {
  valor: string; onMudar: (v: string) => void; rotulo: string; nomeCurto: string;
}) {
  const n = /^\d{1,5}$/.test(valor.trim()) ? Number(valor) : 0;
  return (
    <span className="inline-flex shrink-0 items-center rounded-pilula border border-borda-campo bg-branco focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-foco">
      <button type="button" aria-label={`Tirar uma peça de ${nomeCurto}`} disabled={n <= 0} onClick={() => onMudar(String(Math.max(0, n - 1)))} className={BOTAO}>
        <Minus size={20} strokeWidth={1.5} aria-hidden />
      </button>
      <input
        inputMode="numeric" aria-label={rotulo} value={valor} onChange={(e) => onMudar(e.target.value)}
        className="h-11 w-14 border-0 bg-transparent text-center text-[17px] font-semibold tabular-nums text-tinta outline-none"
      />
      <button type="button" aria-label={`Pôr uma peça em ${nomeCurto}`} disabled={n >= MAXIMO} onClick={() => onMudar(String(Math.min(MAXIMO, n + 1)))} className={BOTAO}>
        <Plus size={20} strokeWidth={1.5} aria-hidden />
      </button>
    </span>
  );
}
