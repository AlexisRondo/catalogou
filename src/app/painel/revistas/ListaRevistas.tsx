"use client";

import Link from "next/link";
import { useId, useRef, useState, useTransition } from "react";
import { Mensagem } from "@/components/painel/Mensagem";
import { Botao } from "@/components/ui/Botao";
import { Campo } from "@/components/ui/Campo";
import { caminhoVersao, urlPublica } from "@/lib/fotos-url";
import type { RevistaLoja } from "@/lib/revista";
import type { Estado } from "../../(conta)/acoes";
import { salvarCapa, salvarTituloColecao } from "./acoes";

const GENERICO = "Não foi possível concluir. Tente novamente.";

type Foto = { id: string; caminho: string };
type Propriedades = { revistas: RevistaLoja[]; fotos: Record<string, Foto[]>; site: string; slugLoja: string; aprovada: boolean };

function TituloColecao({ atual }: { atual: string }) {
  const [titulo, setTitulo] = useState(atual === "Destaques" ? "" : atual);
  const [msg, setMsg] = useState<Estado>();
  const [ocupado, iniciar] = useTransition();

  function enviar(e: React.FormEvent) {
    e.preventDefault();
    setMsg(undefined);
    iniciar(async () => {
      try {
        setMsg(await salvarTituloColecao(titulo));
      } catch {
        setMsg({ erro: GENERICO });
      }
    });
  }

  return (
    <form onSubmit={enviar} className="col-span-2 flex max-w-[480px] flex-col gap-3 border-t border-linha pt-3">
      <Campo rotulo="Título da coleção" name="colecao_titulo" autoComplete="off" ajuda="Se ficar vazio, a revista se chama Destaques." value={titulo} onChange={(e) => setTitulo(e.target.value)} />
      <Botao type="submit" variante="secundario" tamanho="compacto" disabled={ocupado} className="self-start">{ocupado ? "Aguarde..." : "Salvar título"}</Botao>
      <Mensagem msg={msg} />
    </form>
  );
}

function TrocarCapa({ revista, fotos }: { revista: RevistaLoja; fotos: Foto[] }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const atual = fotos.find((f) => f.caminho === revista.capa)?.id ?? null;
  const [escolhida, setEscolhida] = useState<string | null>(atual);
  const [msg, setMsg] = useState<Estado>();
  const [ocupado, iniciar] = useTransition();

  function abrir() {
    setEscolhida(atual);
    setMsg(undefined);
    ref.current?.showModal();
  }

  function salvar() {
    setMsg(undefined);
    iniciar(async () => {
      try {
        const alvo = revista.tipo === "categoria" ? { tipo: "categoria" as const, categoriaId: revista.categoriaId! } : { tipo: revista.tipo };
        const r = await salvarCapa(alvo, escolhida);
        if (r?.erro) setMsg(r);
        else ref.current?.close();
      } catch {
        setMsg({ erro: GENERICO });
      }
    });
  }

  return (
    <>
      <Botao variante="secundario" tamanho="compacto" onClick={abrir} aria-label={`Trocar capa de ${revista.titulo}`}>Trocar capa</Botao>
      <dialog
        ref={ref} aria-labelledby={`${id}-titulo`}
        className="m-auto max-h-[calc(100%-2rem)] w-[calc(100%-2rem)] max-w-[560px] overflow-y-auto rounded-campo border border-linha bg-branco p-6 text-tinta backdrop:bg-tinta/40"
      >
        <div className="flex flex-col gap-4">
          <h2 id={`${id}-titulo`} className="t-subtitulo">Capa de {revista.titulo}</h2>
          <fieldset className="flex flex-col gap-2">
            <legend className="text-sm font-medium">Escolha a foto da capa</legend>
            <div className="flex flex-wrap gap-2">
              {fotos.map((f, i) => (
                <label key={f.id} className="relative block h-[90px] w-[72px] shrink-0 cursor-pointer">
                  <input
                    type="radio" name={`${id}-capa`} value={f.id} checked={escolhida === f.id} onChange={() => setEscolhida(f.id)}
                    aria-label={`Foto ${i + 1}`} className="peer sr-only"
                  />
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={urlPublica(caminhoVersao(f.caminho, 160))} alt="" width={72} height={90} loading="lazy"
                    className="h-full w-full rounded-campo border border-linha object-cover peer-checked:outline peer-checked:outline-2 peer-checked:outline-offset-2 peer-checked:outline-tinta peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-tinta"
                  />
                </label>
              ))}
            </div>
          </fieldset>
          <Mensagem msg={msg} />
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Botao variante="secundario" onClick={() => ref.current?.close()}>Cancelar</Botao>
            <Botao onClick={salvar} disabled={ocupado || escolhida === null}>{ocupado ? "Aguarde..." : "Salvar capa"}</Botao>
          </div>
        </div>
      </dialog>
    </>
  );
}

function CopiarLink({ link }: { link: string }) {
  const [aviso, setAviso] = useState<{ texto: string; erro: boolean }>();

  async function copiar() {
    setAviso(undefined);
    try {
      await navigator.clipboard.writeText(link);
      setAviso({ texto: "Link copiado", erro: false });
    } catch {
      setAviso({ texto: "Não foi possível copiar.", erro: true });
    }
  }

  return (
    <>
      <Botao variante="texto" tamanho="compacto" onClick={copiar}>Copiar link</Botao>
      <p role="status" aria-live="polite" className={`text-sm ${aviso?.erro ? "text-erro" : "text-ok"}`}>{aviso?.texto}</p>
    </>
  );
}

export function ListaRevistas({ revistas, fotos, site, slugLoja, aprovada }: Propriedades) {
  return (
    <div className="flex flex-col gap-4">
      {aprovada ? null : <p className="text-sm text-tinta-2">Os links funcionam depois que a loja for aprovada.</p>}
      {revistas.length === 0 ? <p className="text-base text-tinta-2">Publique produtos para criar suas revistas.</p> : null}
      <ul className="border-t border-linha">
        {revistas.map((r) => (
          <li key={r.slug} className="grid grid-cols-[64px_minmax(0,1fr)] gap-x-3.5 gap-y-3 border-b border-linha py-4">
            {r.capa ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={urlPublica(caminhoVersao(r.capa, 160))} alt="" width={64} height={80} className="h-20 w-16 shrink-0 bg-mesa object-cover object-top" />
            ) : (
              <span aria-hidden className="h-20 w-16 shrink-0 border border-dashed border-borda-campo" />
            )}
            <div className="flex min-w-0 flex-col items-start gap-1">
              <h2 className="text-[17px]/[1.3] font-semibold">{r.titulo}</h2>
              <p className="text-sm text-tinta-2">{r.produtoIds.length} {r.produtoIds.length === 1 ? "modelo" : "modelos"}</p>
              <div className="flex flex-wrap items-center gap-x-3">
                {fotos[r.slug]?.length ? <TrocarCapa revista={r} fotos={fotos[r.slug]} /> : null}
                <CopiarLink link={`${site}/${slugLoja}/${r.slug}`} />
              </div>
            </div>
            {r.tipo === "destaques" ? <TituloColecao atual={r.titulo} /> : null}
          </li>
        ))}
      </ul>
      <Link href="/painel/categorias" className="inline-flex min-h-11 items-center self-start text-base underline">Mudar a ordem das categorias</Link>
    </div>
  );
}
