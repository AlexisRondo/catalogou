import { textoStatus, type StatusPublico } from "@/lib/status";

const CORES: Record<StatusPublico, string> = {
  disponivel: "bg-ok-fundo text-ok",
  ultimas: "bg-ultimas-fundo text-ultimas",
  esgotado: "bg-esgotado-fundo text-esgotado",
  volta_em_breve: "bg-breve-fundo text-breve",
};

// MASTER 5.1: selo de status em pílula.
export function EtiquetaStatus({ status, quantidade = null }: { status: StatusPublico; quantidade?: number | null }) {
  return (
    <span className={`inline-flex items-center rounded-pilula px-[9px] py-1 text-xs/[1.2] font-medium whitespace-nowrap ${CORES[status]}`}>
      {textoStatus(status, quantidade)}
    </span>
  );
}
