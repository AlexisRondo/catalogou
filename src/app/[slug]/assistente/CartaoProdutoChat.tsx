import { Botao } from "@/components/ui/Botao";
import { EtiquetaStatus } from "@/components/ui/EtiquetaStatus";
import type { CartaoChat } from "@/lib/ia/cartoes";
import { caminhoVersao, urlPublica } from "@/lib/fotos-url";
import { formatarPreco } from "@/lib/preco";
import { maxNoCarrinho } from "@/lib/status";

// MASTER 5.9: foto 72×90, nome, preço, etiqueta da variante; "Ver na revista" e "Adicionar" (só com variante e estoque).
export function CartaoProdutoChat({ cartao, onVer, onAdicionar }: { cartao: CartaoChat; onVer: () => void; onAdicionar: () => void }) {
  const { produto, cor, variante, foto } = cartao;
  const podeAdicionar = variante !== null && maxNoCarrinho(variante.status, variante.quantidade) > 0;
  return (
    <li className="flex gap-3 rounded-campo border border-linha bg-branco p-3">
      <div className="h-[90px] w-[72px] shrink-0 overflow-hidden rounded-campo bg-mesa">
        {foto ? (
          // eslint-disable-next-line @next/next/no-img-element -- miniatura de 160px do Storage (MASTER 6)
          <img src={urlPublica(caminhoVersao(foto, 160))} alt="" width={72} height={90} loading="lazy" className="h-full w-full object-cover" />
        ) : null}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="text-base/[1.3] font-semibold">{produto.nome}</p>
        <p className="text-sm/[1.4] text-tinta-2">
          {cor.nome}{variante ? ` · ${variante.tamanho}` : ""} · <span className="font-medium text-tinta tabular-nums">{formatarPreco(produto.preco_centavos)}</span>
        </p>
        {variante ? <div><EtiquetaStatus status={variante.status} quantidade={variante.quantidade} /></div> : null}
        <div className="mt-1 flex flex-wrap gap-2">
          <Botao variante="secundario" tamanho="compacto" className="min-h-10!" onClick={onVer}>Ver na revista</Botao>
          {podeAdicionar ? <Botao tamanho="compacto" className="min-h-10!" onClick={onAdicionar}>Adicionar</Botao> : null}
        </div>
      </div>
    </li>
  );
}
