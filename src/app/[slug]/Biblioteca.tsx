"use client";

import { useEffect, useRef, useSyncExternalStore, type MouseEvent } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { MessageCircle, ShoppingBag } from "lucide-react";
import { classeBotao } from "@/components/ui/Botao";
import { urlPublica } from "@/lib/fotos-url";
import type { RevistaLoja } from "@/lib/revista";
import type { LojaRevista } from "./Revista";
import { Foto } from "./Foto";
import { rotuloModelos } from "./paginas/Capa";
import { AvisoCarrinho } from "./carrinho/BarraCarrinho";
import { useCarrinho } from "./carrinho/ProvedorCarrinho";

// Folha/gaveta do carrinho carregada só quando aberta.
const FolhaCarrinho = dynamic(() => import("./carrinho/FolhaCarrinho").then((m) => m.FolhaCarrinho), { ssr: false });

// Só distingue o render do servidor (false) do do cliente (true).
const assinarMontagem = () => () => {};

// /<slug> com mais de uma revista: a Banca (revista.md 5); sem nenhuma revista, o aviso de loja vazia.
export function Biblioteca({ loja, revistas, revistaEmFoco, onAbrir }: {
  loja: LojaRevista; revistas: RevistaLoja[]; revistaEmFoco: string | null; onAbrir: (slug: string) => void;
}) {
  if (!revistas.length) return <BibliotecaVazia loja={loja} />;
  return <Banca loja={loja} revistas={revistas} revistaEmFoco={revistaEmFoco} onAbrir={onAbrir} />;
}

function BibliotecaVazia({ loja }: { loja: LojaRevista }) {
  return (
    <main data-destaque={loja.cor_destaque} className="flex min-h-dvh flex-col items-center justify-center gap-5 bg-papel px-6 text-center font-texto text-tinta">
      <h1 className="font-titulo text-[40px]/[1.05] font-medium break-words">{loja.nome}</h1>
      <p className="text-base text-tinta-2">Ainda não há peças publicadas.</p>
      <BotaoWhatsapp whatsapp={loja.whatsapp} className="w-full max-w-sm" />
    </main>
  );
}

// "Chamar no WhatsApp" (D7): botão secundário, como na página final. Aparece na Banca e na loja vazia.
function BotaoWhatsapp({ whatsapp, className }: { whatsapp: string; className: string }) {
  return (
    <a href={`https://wa.me/${whatsapp.replace(/\D/g, "")}`} target="_blank" rel="noopener noreferrer" className={`${classeBotao("secundario")} px-5! font-medium! whitespace-nowrap ${className}`}>
      <MessageCircle size={20} strokeWidth={1.5} aria-hidden="true" />
      Chamar no WhatsApp
    </a>
  );
}

// revista.md 5 e loja-publica.html (opção B): nome da loja em letra grande, todas as capas em grade (2 colunas no celular,
// 4 no PC) e o contato da loja embaixo (no PC, na coluna da direita).
function Banca({ loja, revistas, revistaEmFoco, onAbrir }: {
  loja: LojaRevista; revistas: RevistaLoja[]; revistaEmFoco: string | null; onAbrir: (slug: string) => void;
}) {
  const { pecas, pulso, aberto, abrir } = useCarrinho();
  const montado = useSyncExternalStore(assinarMontagem, () => true, () => false);
  const emFoco = useRef<HTMLAnchorElement | null>(null);
  const total = revistas.length;

  // D3: ao voltar de uma revista, a capa dela fica à vista e com o foco.
  useEffect(() => {
    const capa = emFoco.current;
    if (!capa) return;
    capa.scrollIntoView({ block: "center" });
    capa.focus({ preventScroll: true });
  }, []);

  // Com JavaScript, abre sem buscar a página de novo (historico.ts); Ctrl/⌘/Shift/clique do meio seguem o link normal.
  const aoClicar = (e: MouseEvent<HTMLAnchorElement>, slug: string) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    onAbrir(slug);
  };

  return (
    <div data-destaque={loja.cor_destaque} className="relative flex min-h-dvh flex-col bg-papel font-texto text-tinta">
      <header className="flex items-start justify-between gap-2 pt-4 pr-2 pl-5 lg:pt-7 lg:pr-6 lg:pl-12">
        <div className="min-w-0 pt-1.5">
          {loja.logo_caminho ? (
            // eslint-disable-next-line @next/next/no-img-element -- logo único de 512px do Storage
            <img src={urlPublica(loja.logo_caminho)} alt="" height={32} className="mb-2 h-8 w-auto max-w-full object-contain" />
          ) : null}
          <h1 className="font-titulo text-[40px]/[1.05] font-medium tracking-[-.01em] break-words lg:text-[52px]">{loja.nome}</h1>
        </div>
        <button type="button" aria-haspopup="dialog" aria-label={pecas ? `Abrir sacola, ${pecas} ${pecas === 1 ? "peça" : "peças"}` : "Abrir sacola"} onClick={abrir} className="relative flex h-11 w-11 shrink-0 items-center justify-center">
          <ShoppingBag size={24} strokeWidth={1.5} aria-hidden="true" />
          {pecas > 0 ? (
            <span key={pulso} aria-hidden="true" className={`absolute top-1 right-0 flex h-5 min-w-5 items-center justify-center rounded-pilula bg-destaque px-1 text-xs/[1.2] font-semibold text-sobre-destaque ${pulso > 0 ? "pulsa" : ""}`}>
              {pecas}
            </span>
          ) : null}
        </button>
      </header>

      <main className="flex flex-1 flex-col">
        <p className="px-5 pt-2 text-[15px]/[1.5] text-tinta-2 pc:hidden lg:px-12 lg:text-base">{total} revistas. Toque numa capa para folhear.</p>
        <p className="hidden px-5 pt-2 text-[15px]/[1.5] text-tinta-2 pc:block lg:px-12 lg:text-base">{total} revistas. Clique numa capa para folhear.</p>

        <div className="lg:grid lg:grid-cols-[1fr_340px] lg:gap-12 lg:px-12 lg:pt-7">
          <ul aria-label="Revistas da loja" data-montada={montado ? "true" : undefined} className="grid grid-cols-2 gap-x-[22px] gap-y-7 px-6 pt-6 lg:grid-cols-4 lg:content-start lg:gap-x-7 lg:gap-y-8 lg:p-0">
            {revistas.map((r, i) => (
              <li key={r.slug}>
                <a
                  ref={r.slug === revistaEmFoco ? emFoco : undefined}
                  href={`/${loja.slug}/${r.slug}`}
                  aria-label={`Abrir revista ${r.titulo}, ${rotuloModelos(r.produtoIds.length)}`}
                  onClick={(e) => aoClicar(e, r.slug)}
                  className="relative block bg-papel folhas-cel"
                >
                  <span className="flex min-h-[calc(2.2em+16px)] items-center justify-center p-2 text-center font-titulo text-[19px]/[1.1] font-medium text-balance break-words lg:text-[22px]">
                    {r.titulo}
                  </span>
                  {r.capa ? (
                    // Prioridade das fotos: só a primeira capa com fetchpriority alto; as duas primeiras sem lazy; as outras com.
                    <Foto caminho={r.capa} alt="" modo="capa" prioridade={i === 0} adiada={i > 1} className="block h-auto w-full object-top" />
                  ) : (
                    <span className="flex aspect-[4/5] w-full items-end bg-destaque p-3 font-titulo text-xl/[1.1] font-medium break-words text-sobre-destaque">{r.titulo}</span>
                  )}
                  <span className="block px-2 pt-1.5 pb-2 text-center text-[13px]/[1.5] text-tinta-2">{rotuloModelos(r.produtoIds.length)}</span>
                  <span aria-hidden="true" className="lombada-folha pointer-events-none absolute inset-0" />
                </a>
              </li>
            ))}
          </ul>

          <div aria-hidden="true" className="mx-5 mt-[22px] h-px bg-linha lg:hidden" />
          <section aria-labelledby="contato-loja" className="px-5 pt-[18px] lg:self-start lg:border-l lg:border-linha lg:pt-5 lg:pr-0 lg:pl-8">
            <h2 id="contato-loja" className="text-base/[1.3] font-semibold">Fale com a loja</h2>
            <p className="mt-0.5 mb-3.5 text-[15px]/[1.5] text-tinta-2">Tire dúvidas sobre peças, tamanhos e envio direto com a {loja.nome}.</p>
            <BotaoWhatsapp whatsapp={loja.whatsapp} className="w-full" />
          </section>
        </div>

        <p className="mt-auto pt-2 pb-3 text-center text-[13px] text-tinta-3 lg:pt-6 lg:pb-3.5">
          <Link href="/" prefetch={false} className="inline-flex min-h-11 items-center underline underline-offset-[3px]">Feito com Catalogou</Link>
        </p>
      </main>
      <AvisoCarrinho />
      {aberto ? <FolhaCarrinho /> : null}
    </div>
  );
}
