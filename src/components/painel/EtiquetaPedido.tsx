import { prazoReativar } from "@/lib/pedidos-dia";

export type SituacaoPedido = "pendente" | "expirado" | "confirmado" | "cancelado";

const CORES: Record<SituacaoPedido, string> = {
  pendente: "bg-pendente-fundo text-pendente",
  expirado: "bg-esgotado-fundo text-esgotado",
  confirmado: "bg-ok-fundo text-ok",
  cancelado: "bg-esgotado-fundo text-esgotado",
};
const TEXTOS = { pendente: "Pendente", confirmado: "Confirmado", cancelado: "Cancelado" } as const;

// Regra de negócio fixa (situação do pedido). Pílula, como EtiquetaStatus (MASTER 5.1).
// "texto" troca o texto padrão (o detalhe do pedido mostra o prazo exato).
export function EtiquetaPedido({ situacao, expiraEm, texto }: { situacao: SituacaoPedido; expiraEm: string; texto?: string }) {
  return (
    <span className={`inline-flex items-center rounded-pilula px-[9px] py-1 text-xs/[1.2] font-medium whitespace-nowrap ${CORES[situacao]}`}>
      {texto ?? (situacao === "expirado" ? `Expirado · reativar até ${prazoReativar(expiraEm)}` : TEXTOS[situacao])}
    </span>
  );
}
