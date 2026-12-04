import Link from "next/link";
import { headers } from "next/headers";
import { Suspense } from "react";
import { AvisoErro } from "@/components/painel/AvisoErro";
import { MarcaPalavra } from "@/components/marca/Marca";
import { Botao } from "@/components/ui/Botao";
import { exigirAdmin } from "@/lib/admin";
import { formatarWhatsapp } from "@/lib/loja";
import { custoEstimadoUs } from "@/lib/ia/custo";
import { AcoesLoja } from "./AcoesLoja";
import { FormLimiteIa } from "./FormLimiteIa";

const ABAS = [
  { id: "pendentes", status: "pendente", rotulo: "Pendentes" },
  { id: "aprovadas", status: "aprovada", rotulo: "Aprovadas" },
  { id: "recusadas", status: "recusada", rotulo: "Recusadas" },
  { id: "suspensas", status: "suspensa", rotulo: "Suspensas" },
] as const;

// Colunas da linha no computador: loja, WhatsApp e data (a mesma grade do cabeçalho).
const COLUNAS = "lg:grid-cols-[45%_minmax(0,1fr)_160px]";

type Uso30d = { mensagens: number; entrada: number; cache_escrita: number; cache_leitura: number; saida: number };

function UsoTrintaDias({ u }: { u: Uso30d | undefined }) {
  if (!u || u.mensagens === 0) return <p className="text-sm text-tinta-2">Últimos 30 dias: sem uso</p>;
  const custo = custoEstimadoUs({ entrada: u.entrada, cacheEscrita: u.cache_escrita, cacheLeitura: u.cache_leitura, saida: u.saida });
  return (
    <p className="text-sm text-tinta-2">
      Últimos 30 dias: {u.mensagens} mensagens · custo estimado US$ {custo.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
    </p>
  );
}

async function Conteudo({ searchParams }: { searchParams: Promise<{ aba?: string }> }) {
  const { aba } = await searchParams;
  const atual = ABAS.find((a) => a.id === aba) ?? ABAS[0];
  const { supabase } = await exigirAdmin(`/admin?aba=${atual.id}`);
  const host = (await headers()).get("host") ?? "";

  const { data, error } = await supabase.rpc("admin_listar_lojas");
  if (error) return <AvisoErro oque="as lojas" />;
  const lojas = data ?? [];
  // Erro de leitura do uso: a linha de 30 dias some, o resto da lista segue.
  const { data: usoData, error: erroUso } = await supabase.rpc("admin_uso_ia_30d");
  const uso = new Map((usoData ?? []).map((u) => [u.loja_id, u]));
  const contagem = (s: string) => lojas.filter((l) => l.status === s).length;
  const lista = lojas.filter((l) => l.status === atual.status);
  // O banco devolve o endereço da loja parecida; o aviso mostra o nome dela (a lista já traz todas as lojas).
  const nomeParecida = (slug: string) => lojas.find((x) => x.slug === slug)?.nome ?? slug;

  return (
    <>
      <nav aria-label="Situação das lojas" className="flex flex-wrap gap-2">
        {ABAS.map((a) => (
          <Link
            key={a.id}
            href={`/admin?aba=${a.id}`}
            aria-current={a.id === atual.id ? "page" : undefined}
            className={`flex min-h-11 items-center rounded-pilula border px-4 text-sm font-medium ${a.id === atual.id ? "border-tinta bg-tinta text-papel" : "border-linha bg-branco text-tinta"}`}
          >
            {a.rotulo}{a.status === "pendente" ? ` (${contagem("pendente")})` : ""}
          </Link>
        ))}
      </nav>
      {lista.length === 0 ? <p className="text-base text-tinta-2">Nenhuma loja aqui.</p> : (
        <div>
          {/* Computador: cabeçalho da tabela, com as mesmas colunas das linhas */}
          <div aria-hidden className={`hidden gap-x-4 border-t border-linha py-3 text-sm font-medium text-tinta-2 lg:grid ${COLUNAS}`}>
            <span>Loja</span><span>WhatsApp</span><span>Criada em</span>
          </div>
          <ul className="divide-y divide-linha border-y border-linha">
            {lista.map((l) => (
              <li key={l.id} className={`grid gap-x-4 gap-y-2.5 py-4 lg:gap-y-2 ${COLUNAS}`}>
                <div className="flex flex-col gap-1">
                  <p className="text-lg font-medium">{l.nome}</p>
                  {l.status === "aprovada" ? (
                    <a href={`/${l.slug}`} target="_blank" rel="noopener noreferrer" className="flex min-h-11 items-center text-sm text-tinta-2 underline">{host}/{l.slug}</a>
                  ) : (
                    <p className="text-sm text-tinta-2">{host}/{l.slug}</p>
                  )}
                </div>
                {/* Celular: WhatsApp e data numa linha só; computador: uma coluna para cada. */}
                <p className="text-sm text-tinta-2 lg:contents">
                  <span className="lg:text-base lg:text-tinta">{formatarWhatsapp(l.whatsapp)}</span>
                  <span className="lg:hidden">. Criada em </span>
                  <span className="lg:text-base lg:text-tinta">{new Date(l.criado_em).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}</span>
                </p>
                {l.parecida_com ? (
                  <p role="note" className="w-fit rounded-campo bg-pendente-fundo px-2.5 py-2 text-sm text-pendente lg:col-start-1 lg:row-start-2">Nome parecido com {nomeParecida(l.parecida_com)}</p>
                ) : null}
                {l.status === "recusada" && l.motivo_recusa ? <p className="text-sm text-tinta-2 lg:col-span-3">Motivo: {l.motivo_recusa}</p> : null}
                <div className="flex flex-col gap-3 lg:col-span-3 lg:flex-row lg:items-end lg:justify-between lg:gap-8">
                  <AcoesLoja id={l.id} nome={l.nome} slug={l.slug} status={l.status} />
                  <div className="flex flex-col gap-2 border-t border-linha pt-3 lg:w-[420px] lg:shrink-0 lg:border-t-0 lg:pt-0">
                    <FormLimiteIa id={l.id} limite={l.limite_ia_dia} />
                    {erroUso ? null : <UsoTrintaDias u={uso.get(l.id)} />}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

// Barra e título não trazem dado de loja: só o Conteudo, depois do exigirAdmin, lê o banco.
export default function Page({ searchParams }: PageProps<"/admin">) {
  // Admin fica fora do layout do painel: fixa aqui o caramelo e o fundo papel.
  return (
    <div data-destaque="caramelo" className="min-h-screen bg-papel">
      <header className="border-b border-linha">
        <div className="mx-auto flex h-14 w-full max-w-[1280px] items-center justify-between gap-2 px-5 lg:h-16 lg:px-8">
          <div className="flex items-center gap-4">
            <Link href="/" aria-label="Catalogou, página inicial" className="inline-flex min-h-11 items-center">
              <MarcaPalavra altura={24} />
            </Link>
            <span className="hidden border-l border-linha pl-4 text-[15px] text-tinta-2 md:inline">Administração</span>
          </div>
          <div className="-mr-2 flex items-center lg:gap-3">
            <Link href="/painel" className="inline-flex min-h-11 items-center px-2 text-sm font-medium underline underline-offset-[3px] lg:text-[15px]">Voltar ao painel</Link>
            <form action="/sair" method="post">
              <Botao type="submit" variante="texto" tamanho="compacto" className="underline-offset-[3px] lg:text-[15px]">Sair</Botao>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-[1280px] flex-col gap-4 px-5 pb-10 pt-6 lg:px-8 lg:pt-7">
        <h1 className="t-titulo">Lojas</h1>
        <Suspense fallback={<p className="text-base text-tinta-2">Carregando...</p>}>
          <Conteudo searchParams={searchParams as Promise<{ aba?: string }>} />
        </Suspense>
      </main>
    </div>
  );
}
