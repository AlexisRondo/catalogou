import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { numeroPedido } from "@/lib/pedido";
import { JANELA_REATIVAR_MS } from "@/lib/pedidos-dia";
import { formatarPreco } from "@/lib/preco";
import { AvisoErro } from "@/components/painel/AvisoErro";
import { Cartao } from "@/components/painel/Cartao";
import { TelaPainel } from "@/components/painel/TelaPainel";
import { classeBotao } from "@/components/ui/Botao";
import { usuarioELoja } from "../../sessao";
import { ListaPedidos, agora, type LinhaPedido } from "../ListaPedidos";

const POR_PAGINA = 50;

const ABAS = [
  { chave: "pendentes", texto: "Pendentes", situacao: "pendente", vazio: "Nenhum pedido pendente" },
  { chave: "expirados", texto: "Expirados", situacao: "expirado", vazio: "Nenhum pedido expirado" },
  { chave: "confirmados", texto: "Confirmados", situacao: "confirmado", vazio: "Nenhum pedido confirmado" },
  { chave: "cancelados", texto: "Cancelados", situacao: "cancelado", vazio: "Nenhum pedido cancelado" },
] as const;

type Params = Promise<{ aba?: string | string[]; pagina?: string | string[] }>;
const primeiro = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

async function Conteudo({ searchParams }: { searchParams: Params }) {
  const sp = await searchParams;
  const aba = ABAS.find((a) => a.chave === primeiro(sp.aba)) ?? ABAS[0];
  const bruta = Number(primeiro(sp.pagina));
  const pagina = Number.isInteger(bruta) && bruta >= 1 && bruta <= 10000 ? bruta : 1;
  await connection();
  const { supabase, loja } = await usuarioELoja("/painel/pedidos/todos");

  let consulta = supabase
    .from("pedidos_painel")
    .select("id, numero, cliente_nome, criado_em, expira_em, pecas, total_centavos")
    .eq("loja_id", loja.id).eq("situacao", aba.situacao);
  // Expirado só aparece por 36h depois de vencer; depois some do painel (mas não do banco).
  if (aba.situacao === "expirado") consulta = consulta.gt("expira_em", new Date(agora() - JANELA_REATIVAR_MS).toISOString());
  // Pede uma linha a mais para saber se há próxima página.
  const de = (pagina - 1) * POR_PAGINA;
  const { data, error } = await consulta.order("criado_em", { ascending: false }).range(de, de + POR_PAGINA);

  const t0 = agora();
  const linhas: LinhaPedido[] = (data ?? []).slice(0, POR_PAGINA).map((p) => ({
    id: p.id, numero: numeroPedido(p.numero), cliente: p.cliente_nome, pecas: p.pecas ?? 0,
    total: formatarPreco(p.total_centavos ?? 0), chegou: p.criado_em, situacao: aba.situacao, expiraEm: p.expira_em,
    expiraEmHoras: aba.situacao === "pendente" ? Math.max(1, Math.ceil((new Date(p.expira_em).getTime() - t0) / 3600000)) : null,
  }));
  const mais = (data?.length ?? 0) > POR_PAGINA;
  // Lista vazia: "Nenhum pedido ainda" só quando a loja não tem pedido nenhum; se a contagem falhar, fica o texto da aba.
  let semPedidos = false;
  if (!error && linhas.length === 0) {
    const { count } = await supabase.from("pedidos_painel").select("id", { count: "exact", head: true }).eq("loja_id", loja.id);
    semPedidos = count === 0;
  }
  const href = (a: string, n: number) => `/painel/pedidos/todos?aba=${a}${n > 1 ? `&pagina=${n}` : ""}`;

  return (
    <>
      <Link href="/painel/pedidos" className="-mt-2 flex min-h-11 items-center self-start text-sm underline">Voltar para pedidos</Link>
      <nav aria-label="Situação dos pedidos" className="overflow-x-auto border-b border-linha">
        <ul className="flex justify-between sm:justify-start">
          {ABAS.map((a) => (
            <li key={a.chave}>
              <Link
                href={href(a.chave, 1)} aria-current={a.chave === aba.chave ? "page" : undefined}
                className={`flex min-h-11 items-center border-b-2 px-1 text-sm sm:px-3 font-medium ${a.chave === aba.chave ? "border-destaque text-tinta" : "border-transparent text-tinta-2"}`}
              >
                {a.texto}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      {error ? (
        <AvisoErro oque="os pedidos" />
      ) : linhas.length === 0 ? (
        <Cartao className="flex flex-col items-start gap-3">
          <p className="text-base text-tinta-2">{semPedidos ? "Nenhum pedido ainda" : aba.vazio}</p>
          {loja.status === "aprovada" ? (
            <a href={`/${loja.slug}`} target="_blank" rel="noopener noreferrer" className={classeBotao("secundario")}>Ver minha revista</a>
          ) : (
            <>
              <p className="text-base text-tinta-2">Sua revista fica no ar depois da aprovação.</p>
              <Link href="/painel/loja" className={classeBotao("secundario")}>Ver situação da loja</Link>
            </>
          )}
        </Cartao>
      ) : (
        <Cartao semPadding className="overflow-hidden"><ListaPedidos linhas={linhas} /></Cartao>
      )}
      {pagina > 1 || mais ? (
        // Compacto e com quebra de linha: os três itens cabem em 360px sem rolagem horizontal.
        <nav aria-label="Páginas" className="flex flex-wrap items-center justify-between gap-2 text-sm">
          {pagina > 1 ? <Link href={href(aba.chave, pagina - 1)} className={classeBotao("secundario", "compacto")}>Anteriores</Link> : <span />}
          <span className="text-tinta-2">Página {pagina}</span>
          {mais ? <Link href={href(aba.chave, pagina + 1)} className={classeBotao("secundario", "compacto")}>Próximos</Link> : <span />}
        </nav>
      ) : null}
    </>
  );
}

export default function Page({ searchParams }: { searchParams: Params }) {
  return (
    <TelaPainel titulo="Todos os pedidos">
      <Suspense fallback={<p className="text-sm text-tinta-2">Carregando...</p>}>
        <Conteudo searchParams={searchParams} />
      </Suspense>
    </TelaPainel>
  );
}
