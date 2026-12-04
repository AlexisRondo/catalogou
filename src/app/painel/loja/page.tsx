import { BookOpen, ChevronRight } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { AvisoErro } from "@/components/painel/AvisoErro";
import { Bloco } from "@/components/painel/Bloco";
import { TelaPainel } from "@/components/painel/TelaPainel";
import { CORES_DESTAQUE, type NomeCor } from "@/lib/cores";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { urlPublica } from "@/lib/fotos-url";
import { formatarWhatsapp } from "@/lib/loja";
import { BotaoReenviar, FormularioEditarLoja } from "../formularios";
import { CartaoLink } from "./CartaoLink";
import { FormularioLoja } from "./FormularioLoja";

// Situação da loja: pílula e frase (a recusada mostra o motivo no lugar da frase).
const SITUACAO = {
  pendente: { pilula: "Em análise", frase: "Avisaremos aqui quando sua loja for aprovada.", cores: "bg-pendente-fundo text-pendente" },
  aprovada: { pilula: "Aprovada", frase: "Sua loja está no ar.", cores: "bg-ok-fundo text-ok" },
  recusada: { pilula: "Recusada", frase: "", cores: "bg-esgotado-fundo text-esgotado" },
  suspensa: { pilula: "Suspensa", frase: "Fale com o suporte.", cores: "bg-esgotado-fundo text-esgotado" },
} as const;

async function Conteudo() {
  await connection();
  const supabase = await criarClienteServidor();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/entrar?volta=/painel/loja");

  const { data: loja, error } = await supabase
    .from("lojas")
    .select("id, nome, slug, whatsapp, status, motivo_recusa, informacoes, pedido_minimo_tipo, pedido_minimo_valor, assistente_ligada, limite_ia_dia, logo_caminho, cor_destaque")
    .eq("dono_id", user.id)
    .maybeSingle();
  // Falha de leitura não é "sem loja": avisa em vez de mandar para "Crie sua loja".
  if (error) return <AvisoErro oque="sua loja" />;
  if (!loja) redirect("/painel");

  // Sem linha hoje = 0 mensagens; erro de leitura (null) esconde a linha de uso.
  const { data: uso, error: erroUso } = await supabase.from("ia_uso_hoje").select("mensagens").eq("loja_id", loja.id).maybeSingle();
  const usoHoje = erroUso ? null : (uso?.mensagens ?? 0);

  const tipo = loja.pedido_minimo_tipo === "pecas" || loja.pedido_minimo_tipo === "valor" ? loja.pedido_minimo_tipo : "nenhum";
  // NEXT_PUBLIC_SITE_URL malformada não derruba a página (cai no endereço relativo).
  let site = "";
  let dominio = "";
  try {
    const url = new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "");
    site = url.origin;
    dominio = url.host;
  } catch {}
  const href = `/${loja.slug}`;
  const link = `${site}${href}`;
  const situacao = SITUACAO[loja.status as keyof typeof SITUACAO] ?? SITUACAO.suspensa;
  return (
    <div className="flex flex-col gap-3 lg:max-w-[640px]">
      {/* Faixa com a cor, a logo e o nome da loja. */}
      <section aria-label="Situação da loja" className="relative isolate flex min-h-36 items-center gap-4 overflow-hidden rounded-cartao bg-menu px-5 py-6 text-branco">
        <svg aria-hidden viewBox="0 0 400 160" preserveAspectRatio="none" className="absolute inset-0 -z-10 h-full w-full">
          <path d="M400 0V160H250C330 130 300 60 400 0Z" className="fill-areia opacity-25" />
          <path d="M400 60V160H310C365 140 350 95 400 60Z" className="fill-areia opacity-40" />
        </svg>
        {loja.logo_caminho ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={urlPublica(loja.logo_caminho)} alt="" width={64} height={64} className="h-16 w-16 shrink-0 rounded-pilula bg-branco object-cover" />
        ) : null}
        <div className="flex min-w-0 flex-col gap-2">
          <p className="break-words font-titulo text-[28px]/[1.1] font-semibold">{loja.nome}</p>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
            <span className={`inline-flex items-center rounded-pilula px-[9px] py-1 text-xs/[1.2] font-medium whitespace-nowrap ${situacao.cores}`}>{situacao.pilula}</span>
            <span>{loja.status === "recusada" ? (loja.motivo_recusa ?? "Sem motivo informado.") : situacao.frase}</span>
          </div>
        </div>
      </section>
      {loja.status === "recusada" ? <Bloco><BotaoReenviar /></Bloco> : null}
      {loja.status === "aprovada" ? <Bloco><CartaoLink link={link} href={href} /></Bloco> : null}
      <Bloco compacto>
        <Link href="/painel/revistas" className="flex min-h-14 items-center gap-3 py-2">
          <BookOpen size={22} strokeWidth={1.5} aria-hidden className="shrink-0 text-menu" />
          <span className="flex flex-1 flex-col">
            <span className="font-medium">Revistas</span>
            <span className="text-sm text-tinta-2">Capas, título da coleção e links</span>
          </span>
          <ChevronRight size={20} strokeWidth={1.5} aria-hidden className="shrink-0 text-tinta-2" />
        </Link>
      </Bloco>
      <Bloco>
        <FormularioEditarLoja nome={loja.nome} slug={loja.slug} whatsapp={formatarWhatsapp(loja.whatsapp)} nomeEditavel={loja.status === "pendente" || loja.status === "recusada"} dominio={dominio} />
      </Bloco>
      <FormularioLoja
        informacoes={loja.informacoes}
        tipo={tipo}
        minimoValor={loja.pedido_minimo_valor}
        assistenteLigada={loja.assistente_ligada}
        usoHoje={usoHoje}
        limiteDia={loja.limite_ia_dia}
        logoCaminho={loja.logo_caminho}
        corDestaque={loja.cor_destaque in CORES_DESTAQUE ? (loja.cor_destaque as NomeCor) : "caramelo"}
      />
    </div>
  );
}

export default function Page() {
  return (
    <TelaPainel titulo="Loja">
      <Suspense fallback={<p className="text-sm text-tinta-2">Carregando...</p>}>
        <Conteudo />
      </Suspense>
    </TelaPainel>
  );
}
