import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { MessageCircle } from "lucide-react";
import { formatarWhatsapp } from "@/lib/loja";
import { linkWhatsapp, mensagemAviso, numeroPedido } from "@/lib/pedido";
import { JANELA_REATIVAR_MS, formatarRestante, quandoAs, quandoRelativo } from "@/lib/pedidos-dia";
import { formatarPreco } from "@/lib/preco";
import { AvisoErro } from "@/components/painel/AvisoErro";
import { Cartao } from "@/components/painel/Cartao";
import { EtiquetaPedido } from "@/components/painel/EtiquetaPedido";
import { TelaPainel } from "@/components/painel/TelaPainel";
import { idValido, usuarioELoja } from "../../sessao";
import { agora, quando } from "../ListaPedidos";
import { DetalhePedido, type Situacao } from "./DetalhePedido";

const ROTULOS: Record<string, string> = { pendente: "Pendente", expirado: "Expirado", confirmado: "Confirmado", cancelado: "Cancelado" };
const SITUACOES: readonly string[] = ["pendente", "expirado", "confirmado", "cancelado"];

const voltar = <Link href="/painel/pedidos" className="-mb-2 flex min-h-11 items-center self-start text-sm underline">Voltar para pedidos</Link>;

// O título da tela é o número do pedido, que só se conhece depois de carregar; erros e carregamento usam "Pedido".
const Moldura = ({ titulo = "Pedido", children }: { titulo?: string; children: React.ReactNode }) => (
  <TelaPainel titulo={titulo} acima={voltar}>{children}</TelaPainel>
);

async function Conteudo({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!idValido(id)) notFound();
  await connection();
  const { supabase, loja } = await usuarioELoja(`/painel/pedidos/${id}`);

  const limiteMs = agora() - JANELA_REATIVAR_MS;
  const limite = new Date(limiteMs).toISOString();
  const { data: p, error: erroPedido } = await supabase.from("pedidos_painel").select("*").eq("id", id).eq("loja_id", loja.id).maybeSingle();
  if (erroPedido) return <Moldura><AvisoErro oque="o pedido" /></Moldura>;
  if (!p || !p.situacao || !SITUACOES.includes(p.situacao)) notFound();
  // Expirado há mais de 36h some do painel (continua no banco).
  if (p.situacao === "expirado" && new Date(p.expira_em).getTime() <= limiteMs) notFound();
  const situacao = p.situacao as Situacao;

  const [{ data: itens, error: erroItens }, { data: anteriores, error: erroAnteriores }] = await Promise.all([
    supabase.from("pedido_itens")
      .select("id, variante_id, produto_codigo, produto_nome, cor_nome, tamanho, preco_centavos, quantidade")
      .eq("pedido_id", id).eq("loja_id", loja.id).order("ordem"),
    supabase.from("pedidos_painel").select("id, numero, situacao, criado_em")
      .eq("loja_id", loja.id).eq("cliente_whatsapp", p.cliente_whatsapp).neq("id", id)
      .or(`situacao.neq.expirado,expira_em.gt.${limite}`)
      .order("criado_em", { ascending: false }).limit(10),
  ]);

  if (erroItens) return <Moldura><AvisoErro oque="os itens do pedido" /></Moldura>;

  // Foto e estoque vêm da variante. A foto é acessória: se a consulta falhar, os itens aparecem sem foto e sem aviso de erro.
  // O estoque de cada peça só interessa a quem ainda vai decidir (pendente ou expirado).
  const fotoDaVariante = new Map<string, string>();
  const estoqueDaVariante = new Map<string, number>();
  const varianteIds = (itens ?? []).flatMap((i) => (i.variante_id ? [i.variante_id] : []));
  if (varianteIds.length) {
    const { data: vars, error: erroVars } = await supabase.from("variantes").select("id, cor_id, estoque").eq("loja_id", loja.id).in("id", varianteIds);
    const corIds = [...new Set((vars ?? []).map((v) => v.cor_id))];
    if (!erroVars && (situacao === "pendente" || situacao === "expirado")) for (const v of vars ?? []) estoqueDaVariante.set(v.id, v.estoque);
    if (!erroVars && corIds.length) {
      const { data: fotos, error: erroFotos } = await supabase.from("fotos").select("cor_id, caminho").eq("loja_id", loja.id).in("cor_id", corIds).order("ordem").order("id");
      if (!erroFotos) {
        const porCor = new Map<string, string>();
        for (const f of fotos ?? []) if (!porCor.has(f.cor_id)) porCor.set(f.cor_id, f.caminho);
        for (const v of vars ?? []) {
          const caminho = porCor.get(v.cor_id);
          if (caminho) fotoDaVariante.set(v.id, caminho);
        }
      }
    }
  }

  const itensAviso = (itens ?? []).map((i) => ({
    produto_codigo: i.produto_codigo, produto_nome: i.produto_nome, cor_nome: i.cor_nome,
    tamanho: i.tamanho, quantidade: i.quantidade, preco_centavos: i.preco_centavos,
  }));
  const dadosAviso = { numero: p.numero, lojaNome: loja.nome, clienteNome: p.cliente_nome, itens: itensAviso };
  const avisos: Partial<Record<Situacao, { rotulo: string; href: string }>> = {
    pendente: p.ajustado_em ? { rotulo: "Avisar ajuste", href: linkWhatsapp(p.cliente_whatsapp, mensagemAviso("ajuste", dadosAviso)) } : undefined,
    confirmado: { rotulo: "Avisar confirmação", href: linkWhatsapp(p.cliente_whatsapp, mensagemAviso("confirmacao", dadosAviso)) },
    cancelado: { rotulo: "Avisar cancelamento", href: linkWhatsapp(p.cliente_whatsapp, mensagemAviso("cancelamento", dadosAviso)) },
  };

  const local = [p.cidade, p.uf].filter(Boolean).join("/");
  const t = agora();
  // Pendente mostra o prazo exato; os outros usam o texto padrão da pílula.
  const prazo = quandoAs(p.expira_em, t);
  const textoPilula = situacao === "pendente" ? `Expira ${/^[0-9]/.test(prazo) ? "em " : ""}${prazo}, em ${formatarRestante(new Date(p.expira_em).getTime() - t)}` : undefined;
  const pecas = (itens ?? []).reduce((soma, i) => soma + i.quantidade, 0);
  const primeiroNome = p.cliente_nome.split(" ")[0];
  return (
    <Moldura titulo={`Pedido ${numeroPedido(p.numero)}`}>
      <DetalhePedido
        pedidoId={p.id} situacao={situacao} numero={numeroPedido(p.numero)}
        topo={
          <header className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 flex-col gap-1">
              <div><EtiquetaPedido situacao={situacao} expiraEm={p.expira_em} texto={textoPilula} /></div>
              <p className="font-semibold lg:font-normal lg:text-tinta-2">{p.cliente_nome}</p>
              <p className="text-sm text-tinta-2">
                {formatarWhatsapp(p.cliente_whatsapp)}{local ? ` · ${local}` : ""}. Chegou {quandoRelativo(p.criado_em, t)}.
              </p>
              {p.observacao ? <p className="whitespace-pre-line text-sm">Obs.: {p.observacao}</p> : null}
            </div>
            <a
              href={linkWhatsapp(p.cliente_whatsapp, "")} target="_blank" rel="noopener noreferrer"
              aria-label={`Conversar com ${primeiroNome} no WhatsApp`}
              className="inline-flex size-11 shrink-0 items-center justify-center gap-2 rounded-pilula border border-tinta font-semibold lg:size-auto lg:min-h-11 lg:px-4 lg:text-sm"
            >
              <MessageCircle aria-hidden="true" size={20} strokeWidth={1.5} />
              <span className="hidden lg:inline">WhatsApp</span>
            </a>
          </header>
        }
        itens={(itens ?? []).map((i) => ({
          id: i.id, removida: i.variante_id === null, codigo: i.produto_codigo,
          foto: i.variante_id ? (fotoDaVariante.get(i.variante_id) ?? null) : null,
          produto: i.produto_nome, cor: i.cor_nome, tamanho: i.tamanho,
          precoUnitario: formatarPreco(i.preco_centavos), valor: formatarPreco(i.preco_centavos * i.quantidade), quantidade: i.quantidade,
          estoque: i.variante_id ? (estoqueDaVariante.get(i.variante_id) ?? null) : null,
        }))}
        pecas={pecas} total={formatarPreco(p.total_centavos ?? 0)} aviso={avisos[situacao]}
      />

      {erroAnteriores ? (
        <AvisoErro oque="os outros pedidos desta cliente" />
      ) : anteriores?.length ? (
        <Cartao>
          <section aria-labelledby="anteriores" className="flex flex-col gap-1">
            <h2 id="anteriores" className="t-subtitulo">Outros pedidos desta cliente</h2>
            <ul className="flex flex-col text-sm">
              {anteriores.map((a) => (
                <li key={a.id}>
                  <Link href={`/painel/pedidos/${a.id}`} className="flex min-h-11 items-center underline">
                    {numeroPedido(a.numero)} · {ROTULOS[a.situacao ?? ""] ?? a.situacao} · {quando(a.criado_em)}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </Cartao>
      ) : null}
    </Moldura>
  );
}

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<Moldura><p className="text-sm text-tinta-2">Carregando...</p></Moldura>}>
      <Conteudo params={params} />
    </Suspense>
  );
}
