import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { AvisoErro } from "@/components/painel/AvisoErro";
import { Cartao } from "@/components/painel/Cartao";
import { TelaPainel } from "@/components/painel/TelaPainel";
import { classeBotao } from "@/components/ui/Botao";
import { JANELA_REATIVAR_MS, dataDoDia, inicioDeOntem, organizarPedidos, resumoDoDia, type PedidoResumo } from "@/lib/pedidos-dia";
import { usuarioELoja } from "../sessao";
import { ListaDoDia, agora } from "./ListaPedidos";

const LIMITE_ESPERANDO = 200;
const LIMITE_CONFIRMADOS = 50;
const CAMPOS = "id, numero, cliente_nome, criado_em, expira_em, confirmado_em, pecas, total_centavos, situacao";

type Linha = { id: string | null; numero: number | null; cliente_nome: string | null; criado_em: string | null; expira_em: string | null;
  confirmado_em: string | null; pecas: number | null; total_centavos: number | null; situacao: string | null };

const paraResumo = (p: Linha): PedidoResumo => ({
  id: p.id!, numero: p.numero!, cliente: p.cliente_nome ?? "", pecas: p.pecas ?? 0, totalCentavos: p.total_centavos ?? 0,
  criadoEm: p.criado_em!, expiraEm: p.expira_em!, confirmadoEm: p.confirmado_em, situacao: p.situacao as PedidoResumo["situacao"],
});

async function Conteudo() {
  await connection();
  const { supabase, loja } = await usuarioELoja("/painel/pedidos");
  const t = agora();
  const data = <p className="-mt-3 text-sm text-tinta-2">{dataDoDia(t)}</p>;
  const pedidos = () => supabase.from("pedidos_painel").select(CAMPOS).eq("loja_id", loja.id);

  const [pendentes, expirados, confirmados] = await Promise.all([
    pedidos().eq("situacao", "pendente").order("expira_em", { ascending: true }).limit(LIMITE_ESPERANDO + 1),
    pedidos().eq("situacao", "expirado").gt("expira_em", new Date(t - JANELA_REATIVAR_MS).toISOString()).order("expira_em", { ascending: true }).limit(LIMITE_ESPERANDO),
    pedidos().eq("situacao", "confirmado").gte("confirmado_em", new Date(inicioDeOntem(t)).toISOString()).order("confirmado_em", { ascending: false }).limit(LIMITE_CONFIRMADOS + 1),
  ]);
  if (pendentes.error || expirados.error || confirmados.error) return <AvisoErro oque="os pedidos" />;

  const dia = organizarPedidos(
    [...pendentes.data.slice(0, LIMITE_ESPERANDO), ...expirados.data, ...confirmados.data.slice(0, LIMITE_CONFIRMADOS)].map(paraResumo), t,
  );
  const vazio = dia.esperando.length + dia.podeReativar.length + dia.confirmados.length === 0;

  // "Nenhum pedido ainda" só quando a loja não tem pedido nenhum (os antigos e cancelados ficam em "todos").
  let semPedidos = false;
  if (vazio) {
    const { count, error } = await supabase.from("pedidos_painel").select("id", { count: "exact", head: true }).eq("loja_id", loja.id);
    semPedidos = !error && count === 0;
  }

  if (semPedidos) {
    return (
      <>
      {data}
      <Cartao className="flex flex-col items-start gap-3">
        <p className="text-base text-tinta-2">Nenhum pedido ainda</p>
        {loja.status === "aprovada" ? (
          <a href={`/${loja.slug}`} target="_blank" rel="noopener noreferrer" className={classeBotao("secundario")}>Ver minha revista</a>
        ) : (
          <>
            <p className="text-base text-tinta-2">Sua revista fica no ar depois da aprovação.</p>
            <Link href="/painel/loja" className={classeBotao("secundario")}>Ver situação da loja</Link>
          </>
        )}
      </Cartao>
      </>
    );
  }

  // O número de pedidos fica em negrito: "4 pedidos esperando você, ..."
  const resumo = resumoDoDia(dia.esperando, t);
  const [, destaque = "", resto = resumo] = resumo.match(/^(\d+ pedidos?)(.*)$/) ?? [];
  return (
    <>
      {data}
      <p className="tabular-nums">{destaque ? <b className="font-semibold">{destaque}</b> : null}{resto}</p>
      <ListaDoDia
        {...dia} agora={t}
        maisEsperando={pendentes.data.length > LIMITE_ESPERANDO} maisConfirmados={confirmados.data.length > LIMITE_CONFIRMADOS}
      />
      <p><Link href="/painel/pedidos/todos" className="inline-flex min-h-11 items-center underline">Ver todos os pedidos</Link></p>
      <p className="text-sm text-tinta-2">Pedido pendente expira 36 horas depois que chega. O estoque só desconta quando você confirma.</p>
    </>
  );
}

export default function Page() {
  return (
    <TelaPainel titulo="Pedidos">
      <Suspense fallback={<p className="text-sm text-tinta-2">Carregando...</p>}>
        <Conteudo />
      </Suspense>
    </TelaPainel>
  );
}
