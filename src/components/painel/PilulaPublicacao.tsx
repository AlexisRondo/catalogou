// Abstração justificada por repetição real: lista de produtos, topo do produto e bloco "Na revista".
export function PilulaPublicacao({ publicado }: { publicado: boolean }) {
  return (
    <span className={`inline-flex items-center rounded-pilula px-[9px] py-1 text-xs/[1.2] font-medium whitespace-nowrap ${publicado ? "bg-ok-fundo text-ok" : "bg-esgotado-fundo text-esgotado"}`}>
      {publicado ? "Publicado" : "Rascunho"}
    </span>
  );
}
