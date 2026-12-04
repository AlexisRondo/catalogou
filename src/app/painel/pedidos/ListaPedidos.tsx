import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { EtiquetaPedido, type SituacaoPedido } from "@/components/painel/EtiquetaPedido";
import { numeroPedido } from "@/lib/pedido";
import { formatarRestante, prazoCurto, quandoAs, quandoRelativo, type PedidoResumo } from "@/lib/pedidos-dia";
import { formatarPreco } from "@/lib/preco";
import { BotaoReativar } from "./BotaoReativar";

export type LinhaPedido = {
  id: string; numero: string; cliente: string; pecas: number; total: string; chegou: string; expiraEmHoras: number | null;
  situacao: SituacaoPedido; expiraEm: string;
};

export const agora = () => Date.now(); // fora dos componentes: a regra de pureza do React não vale para helpers

export const quando = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

const pecas = (n: number) => `${n} ${n === 1 ? "peça" : "peças"}`;
const TH = "px-4 py-3 text-left text-sm font-medium text-tinta-2";

// Celular: linhas de 56px+ (MASTER 5.12). Computador (≥1024px): tabela simples.
export function ListaPedidos({ linhas }: { linhas: LinhaPedido[] }) {
  return (
    <>
      <ul className="flex flex-col lg:hidden">
        {linhas.map((l) => (
          <li key={l.id} className="border-t border-linha first:border-t-0">
            <Link href={`/painel/pedidos/${l.id}`} className="flex min-h-14 flex-col gap-1 px-4 py-3">
              <span className="flex items-baseline justify-between gap-2">
                <span className="min-w-0 truncate font-medium">{l.numero} · {l.cliente}</span>
                <span className="shrink-0 text-sm">{l.total}</span>
              </span>
              <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-tinta-2">
                <EtiquetaPedido situacao={l.situacao} expiraEm={l.expiraEm} />
                <span>{pecas(l.pecas)}</span>
                {l.expiraEmHoras !== null ? <span>expira em {l.expiraEmHoras}h</span> : null}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <table className="hidden w-full lg:table">
        <thead>
          <tr className="border-b border-linha">
            <th scope="col" className={TH}>Pedido</th>
            <th scope="col" className={TH}>Peças</th>
            <th scope="col" className={TH}>Total</th>
            <th scope="col" className={TH}>Situação</th>
            <th scope="col" className={TH}>Chegou</th>
          </tr>
        </thead>
        <tbody>
          {linhas.map((l) => (
            <tr key={l.id} className="border-t border-linha first:border-t-0">
              <td className="px-4 py-2">
                <Link href={`/painel/pedidos/${l.id}`} className="flex min-h-11 items-center font-medium underline">{l.numero} · {l.cliente}</Link>
              </td>
              <td className="px-4 py-2 text-sm">{l.pecas}</td>
              <td className="px-4 py-2 text-sm">{l.total}</td>
              <td className="px-4 py-2 text-sm">
                <span className="flex flex-wrap items-center gap-2">
                  <EtiquetaPedido situacao={l.situacao} expiraEm={l.expiraEm} />
                  {l.expiraEmHoras !== null ? <span className="text-tinta-2">expira em {l.expiraEmHoras}h</span> : null}
                </span>
              </td>
              <td className="px-4 py-2 text-sm text-tinta-2">{quando(l.chegou)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

// ---------- Lista do dia (/painel/pedidos) ----------

type Base = PedidoResumo;
const MINUSCULA = (s: string) => s[0].toLowerCase() + s.slice(1);
const MAIUSCULA = (s: string) => s[0].toUpperCase() + s.slice(1);
const pecasTotal = (p: Base) => `${pecas(p.pecas)}, ${formatarPreco(p.totalCentavos)}`;
const TITULO_BLOCO = "flex items-baseline justify-between gap-3 px-5 pb-2 pt-5 text-base font-semibold lg:justify-start lg:px-0 lg:pt-4";
const NOTA_BLOCO = "text-sm font-normal text-tinta-2";
const CABECALHO = "px-3 py-2 text-sm font-medium text-tinta-2 whitespace-nowrap first:pl-0 last:pr-0";
const CELULA = "h-14 whitespace-nowrap border-b border-linha px-3 first:pl-0 last:pr-0 [tr:last-child>&]:border-b-0";

function Bloco({ titulo, nota, children }: { titulo: string; nota: string; children: ReactNode }) {
  return (
    <section aria-label={titulo} className="-mx-5 flex flex-col lg:mx-0 lg:mb-4 lg:rounded-cartao lg:border lg:border-linha lg:bg-branco lg:px-5 lg:pb-2">
      <h2 className={TITULO_BLOCO}>{titulo} <span className={NOTA_BLOCO}>{nota}</span></h2>
      {children}
    </section>
  );
}

const LISTA = "mx-3 rounded-cartao border border-linha bg-branco lg:hidden [&>li+li]:border-t [&>li]:border-linha [&>li:first-child]:rounded-t-cartao [&>li:last-child]:rounded-b-cartao";
const LINHA = "flex min-h-[76px] items-center gap-3 py-3 pl-4 pr-2.5";

function Cod({ p }: { p: Base }) {
  return <span className="font-medium"><span className="mr-2 text-tinta-2">{numeroPedido(p.numero)}</span>{" "}{p.cliente}</span>;
}

// Mesmo visual de Cod, mas leva ao pedido; a margem negativa dá os 44px de toque sem aumentar a linha.
function CodLink({ p }: { p: Base }) {
  return <Link href={`/painel/pedidos/${p.id}`} className="-my-2.5 flex min-h-11 items-center"><Cod p={p} /></Link>;
}
const LINK_CEL = "flex min-h-11 items-center";

export function ListaDoDia({ esperando, podeReativar, confirmados, agora: t, maisEsperando, maisConfirmados }: {
  esperando: (Base & { restanteMs: number; urgente: boolean })[];
  podeReativar: (Base & { reativarAte: string })[];
  confirmados: Base[];
  agora: number;
  maisEsperando: boolean;
  maisConfirmados: boolean;
}) {
  const excesso = <p className="px-5 pt-2 text-sm text-tinta-2 lg:px-0">Há mais pedidos do que cabem aqui. <Link href="/painel/pedidos/todos" className="underline">Ver os demais em todos os pedidos</Link></p>;
  const cabecalhoTabela = (colunas: string[]) => (
    <thead>
      <tr>
        {colunas.map((c) => <th key={c} scope="col" className={`${CABECALHO} ${c === "Peças" || c === "Total" ? "text-right" : "text-left"}`}>{c}</th>)}
        <th scope="col" className={`${CABECALHO} text-left`}><span className="sr-only">Ação</span></th>
      </tr>
    </thead>
  );
  return (
    <div className="flex flex-col">
      {esperando.length > 0 ? (
        <Bloco titulo="Esperando você" nota="expira primeiro em cima">
          <ul className={LISTA}>
            {esperando.map((p) => (
              <li key={p.id} data-urgente={p.urgente ? "" : undefined} className={p.urgente ? "shadow-[inset_3px_0_0_var(--color-pendente)]" : undefined}>
                <Link href={`/painel/pedidos/${p.id}`} className={`${LINHA} tabular-nums`}>
                  <span className="min-w-0 flex-1">
                    <Cod p={p} />
                    <span className="block text-sm leading-snug text-tinta-2">{pecasTotal(p)}</span>
                    <span className="block text-sm leading-snug text-tinta-2">Chegou {quandoRelativo(p.criadoEm, t)}</span>
                  </span>
                  <span className={`shrink-0 text-right leading-tight ${p.urgente ? "text-pendente" : ""}`}>
                    <b className="block text-xl font-semibold">{formatarRestante(p.restanteMs)}</b>
                    <small className={`text-[13px] ${p.urgente ? "" : "text-tinta-2"}`}>{prazoCurto(p.expiraEm, t)}</small>
                  </span>
                  <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-tinta-2" />
                </Link>
              </li>
            ))}
          </ul>
          <table className="hidden w-full border-t border-linha text-[15px] tabular-nums lg:table">
            {cabecalhoTabela(["Pedido", "Cliente", "Peças", "Total", "Chegou", "Expira"])}
            <tbody>
              {esperando.map((p) => {
                const prazo = prazoCurto(p.expiraEm, t);
                return (
                  <tr key={p.id} data-urgente={p.urgente ? "" : undefined}>
                    <td className={`${CELULA} ${p.urgente ? "relative before:absolute before:inset-y-0 before:-left-5 before:w-[3px] before:bg-pendente" : ""}`}>{numeroPedido(p.numero)}</td>
                    <td className={CELULA}>{p.cliente}</td>
                    <td className={`${CELULA} text-right`}>{p.pecas}</td>
                    <td className={`${CELULA} text-right`}>{formatarPreco(p.totalCentavos)}</td>
                    <td className={CELULA}>{MAIUSCULA(quandoRelativo(p.criadoEm, t))}</td>
                    <td className={`${CELULA} ${p.urgente ? "text-pendente" : ""}`}><b className="font-semibold">em {formatarRestante(p.restanteMs)}</b>, {prazo.startsWith("até ") ? `às ${prazo.slice(4)}` : prazo}</td>
                    <td className={`${CELULA} text-right`}><Link href={`/painel/pedidos/${p.id}`} aria-label={`Abrir pedido ${numeroPedido(p.numero)}`} className="inline-flex min-h-11 items-center text-tinta underline">Abrir</Link></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {maisEsperando ? excesso : null}
        </Bloco>
      ) : null}

      {podeReativar.length > 0 ? (
        <Bloco titulo="Pode reativar" nota={String(podeReativar.length)}>
          <ul className={LISTA}>
            {podeReativar.map((p) => (
              <li key={p.id} className="grid grid-cols-[1fr_auto] items-center gap-x-3 px-4 py-3.5 tabular-nums">
                <span className="min-w-0">
                  <CodLink p={p} />
                  <span className="mt-0.5 block leading-snug text-tinta-2">{pecasTotal(p)}. Expirou {quandoAs(p.expiraEm, t)}. Dá para reativar até {quandoAs(p.reativarAte, t)}.</span>
                </span>
                <BotaoReativar pedidoId={p.id} numero={numeroPedido(p.numero)} />
              </li>
            ))}
          </ul>
          <table className="hidden w-full border-t border-linha text-[15px] tabular-nums lg:table">
            <caption className="sr-only">Pedidos que dá para reativar</caption>
            <tbody>
              {podeReativar.map((p) => (
                <tr key={p.id}>
                  <td className={`${CELULA} w-24`}><Link href={`/painel/pedidos/${p.id}`} className={LINK_CEL}>{numeroPedido(p.numero)}</Link></td>
                  <td className={`${CELULA} leading-tight`}><Link href={`/painel/pedidos/${p.id}`} className="flex h-full min-h-11 flex-col justify-center">{p.cliente}<span className="block text-[13px] text-tinta-2">{pecasTotal(p)}</span></Link></td>
                  <td className={CELULA}>Expirou {quandoAs(p.expiraEm, t)}. Dá para reativar até {quandoAs(p.reativarAte, t)}.</td>
                  <td className={`${CELULA} text-right`}><BotaoReativar pedidoId={p.id} numero={numeroPedido(p.numero)} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Bloco>
      ) : null}

      {confirmados.length > 0 ? (
        <Bloco titulo="Confirmados" nota="desde ontem">
          <ul className={LISTA}>
            {confirmados.map((p) => (
              <li key={p.id}>
                <Link href={`/painel/pedidos/${p.id}`} className={`${LINHA} tabular-nums`}>
                  <span className="min-w-0 flex-1">
                    <Cod p={p} />
                    <span className="block text-sm leading-snug text-tinta-2">{pecasTotal(p)}</span>
                  </span>
                  <span className="shrink-0 rounded-pilula bg-ok-fundo px-[9px] py-1 text-xs/[1.2] font-medium text-ok">{MAIUSCULA(quandoRelativo(p.confirmadoEm!, t))}</span>
                  <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-tinta-2" />
                </Link>
              </li>
            ))}
          </ul>
          <table className="hidden w-full border-t border-linha text-[15px] tabular-nums lg:table">
            <caption className="sr-only">Pedidos confirmados desde ontem</caption>
            <tbody>
              {confirmados.map((p) => (
                <tr key={p.id}>
                  <td className={`${CELULA} w-24`}>{numeroPedido(p.numero)}</td>
                  <td className={`${CELULA} leading-tight`}>{p.cliente}<span className="block text-[13px] text-tinta-2">{pecasTotal(p)}</span></td>
                  <td className={CELULA}><span className="rounded-pilula bg-ok-fundo px-[9px] py-1 text-xs/[1.2] font-medium text-ok">Confirmado {MINUSCULA(quandoRelativo(p.confirmadoEm!, t))}</span></td>
                  <td className={`${CELULA} text-right`}><Link href={`/painel/pedidos/${p.id}`} aria-label={`Abrir pedido ${numeroPedido(p.numero)}`} className="inline-flex min-h-11 items-center underline">Abrir</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
          {maisConfirmados ? excesso : null}
        </Bloco>
      ) : null}
    </div>
  );
}
