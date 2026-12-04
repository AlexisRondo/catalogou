import type { Ref } from "react";
import { MessageSquare } from "lucide-react";

// MASTER 5.9 (2026-12-04): balão com "IA" em --destaque, sem brilho. Celular: círculo de 48px flutuando na linha do Adicionar. PC:
// círculo de 52px no canto do rodapé. `convite`: a frase que apresenta a assistente, por alguns segundos (a Revista decide quando), acima do botão no celular e ao lado dele no PC;
// não recebe toques e fica fora do leitor de tela, porque o botão já diz o que é. Fica no pacote inicial (o chat vem por dynamic).
export function BotaoAssistente({ oculto, convite, onAbrir, ref }: { oculto: boolean; convite: boolean; onAbrir: () => void; ref?: Ref<HTMLButtonElement> }) {
  return (
    <button
      ref={ref}
      type="button"
      hidden={oculto}
      aria-label="Conversar com a assistente de IA"
      aria-haspopup="dialog"
      onClick={onAbrir}
      className="relative flex h-12 w-12 items-center justify-center rounded-pilula bg-destaque text-sobre-destaque shadow-flutuante transition-transform duration-150 active:scale-[.98] pc:h-[52px] pc:w-[52px]"
    >
      <MessageSquare size={32} strokeWidth={1.25} aria-hidden="true" />
      <span aria-hidden="true" className="absolute inset-x-0 top-1/2 -translate-y-[calc(50%+1px)] text-center text-xs/none font-semibold">IA</span>
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute right-0 bottom-[calc(100%+10px)] w-max rounded-cartao rounded-br-[4px] bg-tinta px-3.5 py-2 text-[15px]/[1.4] font-medium text-papel shadow-flutuante transition-[opacity,visibility] duration-300 pc:top-1/2 pc:right-[calc(100%+10px)] pc:bottom-auto pc:-translate-y-1/2 pc:rounded-br-cartao ${convite ? "" : "invisible opacity-0"}`}
      >
        Ficou com dúvida? Pergunte à IA
      </span>
    </button>
  );
}
