"use client";

import { ArrowDown, ArrowUp, ChevronRight, Search } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { Cartao } from "@/components/painel/Cartao";
import { PilulaPublicacao } from "@/components/painel/PilulaPublicacao";
import type { Estado } from "../../(conta)/acoes";
import { selosDaCor, type ResumoCor } from "@/lib/estoque-resumo";
import { caminhoVersao, urlPublica } from "@/lib/fotos-url";
import { formatarPreco } from "@/lib/preco";
import { moverProduto } from "./acoes";

const SETA = "inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-campo border border-borda-campo text-tinta disabled:opacity-40";
const PILULA = "inline-flex items-center rounded-pilula px-[9px] py-1 text-xs/[1.2] font-medium whitespace-nowrap";
const GENERICO = "Não foi possível concluir. Tente novamente.";
// Mesma grade no cabeçalho e nas linhas do computador: as colunas ficam alinhadas entre as categorias.
const COLUNAS = "lg:grid lg:grid-cols-[340px_minmax(0,1fr)_72px] lg:items-center lg:gap-x-6";

type CorResumo = { id: string; nome: string; hex: string; resumo: ResumoCor };
type Produto = {
  id: string; nome: string; precoCentavos: number; publicado: boolean; destaque: boolean; capa: string | null;
  cores: CorResumo[]; falta: string | null;
};
export type Grupo = { categoria: { id: string; nome: string }; produtos: Produto[] };

// Abstração justificada por repetição real: a ação de mover é a mesma em cada linha de produto.
function useMover(id: string) {
  const [msg, setMsg] = useState<Estado>();
  const [ocupado, iniciar] = useTransition();
  function mover(direcao: "cima" | "baixo") {
    setMsg(undefined);
    iniciar(async () => {
      try {
        setMsg(await moverProduto(id, direcao));
      } catch {
        setMsg({ erro: GENERICO });
      }
    });
  }
  return { msg, ocupado, mover };
}

function classeSelo(texto: string) {
  if (texto.includes("acabando")) return "bg-ultimas-fundo text-ultimas";
  if (texto.includes("volta")) return "bg-breve-fundo text-breve";
  return "bg-esgotado-fundo text-esgotado";
}

function Capa({ capa }: { capa: string | null }) {
  const caixa = "h-[90px] w-[72px] shrink-0 rounded-campo bg-mesa lg:h-20 lg:w-16";
  return capa ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={urlPublica(caminhoVersao(capa, 160))} alt="" width={72} height={90} loading="lazy" className={`${caixa} object-cover object-top`} />
  ) : (
    <span className={`${caixa} grid place-items-center p-1 text-center text-xs/[1.2] text-tinta-2`}>Sem foto</span>
  );
}

function LinhaProduto({ produto, primeiro, ultimo, reordenando }: { produto: Produto; primeiro: boolean; ultimo: boolean; reordenando: boolean }) {
  const { msg, ocupado, mover } = useMover(produto.id);
  return (
    <li className="rounded-cartao border border-linha bg-branco p-3 lg:p-4">
      <div className={`flex flex-col ${COLUNAS}`}>
        <Link href={`/painel/produtos/${produto.id}`} className="grid min-h-14 grid-cols-[72px_minmax(0,1fr)_20px] items-center gap-3 lg:grid-cols-[64px_minmax(0,1fr)]">
          <Capa capa={produto.capa} />
          <span className="flex min-w-0 flex-col gap-1">
            <span className="font-medium leading-[1.35]">{produto.nome}</span>
            <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-[15px] tabular-nums">
              {formatarPreco(produto.precoCentavos)}
              <PilulaPublicacao publicado={produto.publicado} />
              {produto.destaque ? <span className={`${PILULA} text-tinta shadow-[inset_0_0_0_1px_var(--color-borda-campo)]`}>Destaque</span> : null}
            </span>
          </span>
          <ChevronRight size={20} strokeWidth={1.5} aria-hidden className="self-center text-tinta-2 lg:hidden" />
        </Link>

        {produto.falta ? (
          <p className="mt-2.5 text-sm text-tinta-2 lg:m-0">{produto.falta}</p>
        ) : produto.cores.length ? (
          <ul className="mt-3 border-t border-linha tabular-nums lg:m-0 lg:border-t-0">
            {produto.cores.map((c) => (
              <li key={c.id} className="grid grid-cols-[16px_minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1 border-b border-linha py-[7px] text-sm last:border-b-0 lg:min-h-7 lg:grid-cols-[16px_110px_64px_minmax(0,1fr)] lg:items-start lg:border-b-0 lg:py-0.5">
                <span aria-hidden className="h-4 w-4 rounded-pilula shadow-[inset_0_0_0_1px_rgb(28_26_23/.2)]" style={{ backgroundColor: c.hex }} />
                <span className="min-w-0 break-words">{c.nome}</span>
                <span className="text-right text-tinta-2">{c.resumo.pecas} {c.resumo.pecas === 1 ? "peça" : "peças"}</span>
                <span className="col-span-2 col-start-2 flex flex-wrap gap-1 lg:col-span-1 lg:col-start-4">
                  {selosDaCor(c.resumo).map((s) => <span key={s} className={`${PILULA} ${classeSelo(s)}`}>{s}</span>)}
                </span>
              </li>
            ))}
          </ul>
        ) : <span />}

        <div className="mt-1 flex justify-end lg:mt-0">
          {reordenando ? (
            <div className="flex gap-1">
              <button type="button" aria-label={`Subir ${produto.nome}`} disabled={ocupado || primeiro} onClick={() => mover("cima")} className={SETA}>
                <ArrowUp size={20} strokeWidth={1.5} aria-hidden />
              </button>
              <button type="button" aria-label={`Descer ${produto.nome}`} disabled={ocupado || ultimo} onClick={() => mover("baixo")} className={SETA}>
                <ArrowDown size={20} strokeWidth={1.5} aria-hidden />
              </button>
            </div>
          ) : (
            // Repete o link do nome, só para o computador: fica fora da leitura de tela e do foco.
            <Link href={`/painel/produtos/${produto.id}`} aria-hidden tabIndex={-1} className="hidden min-h-11 items-center font-medium underline underline-offset-[3px] lg:inline-flex">Abrir</Link>
          )}
        </div>
      </div>
      {msg?.erro ? <p role="alert" className="pt-2 text-sm text-erro">{msg.erro}</p> : null}
    </li>
  );
}

// Seção de uma categoria. "Mudar ordem" (E9) liga as setas só nesta categoria; some na busca, que esconde produtos e faria a troca com um fora da tela.
function Secao({ grupo, cabecalho, buscando }: { grupo: Grupo; cabecalho: boolean; buscando: boolean }) {
  const [reordenando, setReordenando] = useState(false);
  const { categoria, produtos } = grupo;
  return (
    <section aria-labelledby={`cat-${categoria.id}`}>
      <div className="flex min-h-11 items-center justify-between gap-3">
        <h2 id={`cat-${categoria.id}`} className="text-base font-semibold">{categoria.nome}</h2>
        {buscando ? null : (
          <button
            type="button" aria-pressed={reordenando} onClick={() => setReordenando((v) => !v)}
            className={`inline-flex min-h-11 items-center px-1 text-sm font-medium underline underline-offset-[3px] ${reordenando ? "text-tinta" : ""}`}
          >
            Mudar ordem
          </button>
        )}
      </div>
      {produtos.length === 0 ? (
        <Cartao><p className="text-sm text-tinta-2">Nenhum produto nesta categoria.</p></Cartao>
      ) : (
        <>
          {cabecalho ? (
            <div aria-hidden className={`hidden px-[17px] py-2 text-sm font-medium text-tinta-2 ${COLUNAS}`}>
              <span>Produto</span><span>Estoque por cor</span><span />
            </div>
          ) : null}
          <ul className="-mx-2 flex flex-col gap-2.5 lg:mx-0">
            {produtos.map((p, i) => <LinhaProduto key={p.id} produto={p} primeiro={i === 0} ultimo={i === produtos.length - 1} reordenando={reordenando && !buscando} />)}
          </ul>
        </>
      )}
    </section>
  );
}

// Busca no navegador (E8): ignora maiúsculas e acentos, como a antiga busca do estoque.
const normalizar = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export function ListaProdutos({ grupos }: { grupos: Grupo[] }) {
  const [busca, setBusca] = useState("");
  const termo = normalizar(busca.trim());
  const visiveis = termo
    ? grupos.map((g) => ({ ...g, produtos: g.produtos.filter((p) => normalizar(p.nome).includes(termo)) })).filter((g) => g.produtos.length > 0)
    : grupos;
  return (
    <div className="flex flex-col gap-4">
      <div className="relative lg:max-w-md">
        <Search size={20} strokeWidth={1.5} aria-hidden className="pointer-events-none absolute left-3.5 top-3.5 text-tinta-2" />
        <input
          type="search" aria-label="Buscar produto" placeholder="Buscar produto" value={busca} onChange={(e) => setBusca(e.target.value)}
          className="min-h-12 w-full rounded-campo border border-borda-campo bg-branco pl-11 pr-3.5 text-base text-tinta focus:border-tinta"
        />
      </div>
      {visiveis.length === 0 ? (
        <p className="text-base text-tinta-2">Nenhum produto encontrado para &quot;{busca.trim()}&quot;.</p>
      ) : (
        visiveis.map((g, i) => <Secao key={g.categoria.id} grupo={g} cabecalho={i === 0} buscando={termo !== ""} />)
      )}
    </div>
  );
}
