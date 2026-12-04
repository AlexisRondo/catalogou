"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { Maximize2 } from "lucide-react";
import { EtiquetaStatus } from "@/components/ui/EtiquetaStatus";
import { Botao } from "@/components/ui/Botao";
import { formatarPreco } from "@/lib/preco";
import { maxNoCarrinho, semEstoque, statusDoProdutoSemEstoque } from "@/lib/status";
import type { CorRevista, ProdutoRevista, VarianteRevista } from "@/lib/vitrine";
import { Foto, fontesDaPagina } from "../Foto";
import { SeletorCor } from "../SeletorCor";
import { SeletorTamanho } from "../SeletorTamanho";
import type { SelecaoProduto } from "../Revista";
import type { ResultadoAdicionar } from "../carrinho/ProvedorCarrinho";

// Carrega só quando a cliente abre a foto (orçamento de JS da primeira carga).
const TelaCheiaFotos = dynamic(() => import("../TelaCheiaFotos").then((m) => m.TelaCheiaFotos), { ssr: false });

export type ItemParaAdicionar = { produto: ProdutoRevista; cor: CorRevista; variante: VarianteRevista };

const grupoTamanhos = (c: HTMLElement) => c.querySelector<HTMLElement>('[role="group"][aria-label="Tamanho"]');
// Distância do último tamanho até a linha do Adicionar; negativa = há tamanho escondido sob o pé.
function folgaDosTamanhos(c: HTMLElement): number {
  const grupo = grupoTamanhos(c);
  const pe = c.querySelector("[data-pe]");
  return grupo && pe ? pe.getBoundingClientRect().top - grupo.getBoundingClientRect().bottom : 0;
}

// Botão do pé com dois modos (ajuste de 2026-12-02). No celular, com a página no topo (foto inteira) e os tamanhos escondidos
// sob o pé, o botão é "Ver opções" e só desce as informações; com elas à vista, é o Adicionar. No PC (a página não
// rola) e em telas altas (os tamanhos já aparecem sob a foto), é sempre o Adicionar.
function fotoInteira(c: HTMLElement): boolean {
  return c.scrollTop <= 8 && getComputedStyle(c).overflowY === "auto" && folgaDosTamanhos(c) < 0;
}
// Rolagem animada própria das informações (ajuste de 2026-12-02), usada ao tocar numa cor, em "Ver opções" e no Adicionar
// apagado: 600ms, mais lenta que a rolagem suave do navegador (que no iPhone saía brusca), com saída e chegada suaves. Um
// toque ou a roda do mouse interrompe; com movimento reduzido, pula direto.
const DURACAO_ROLAGEM = 600;
function rolarAte(c: HTMLElement, alvo: number) {
  const destino = Math.max(0, Math.min(alvo, c.scrollHeight - c.clientHeight));
  const inicio = c.scrollTop;
  if (inicio === destino) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    c.scrollTop = destino;
    return;
  }
  const t0 = performance.now();
  let quadro = 0;
  const parar = () => {
    cancelAnimationFrame(quadro);
    c.removeEventListener("touchstart", parar);
    c.removeEventListener("wheel", parar);
  };
  c.addEventListener("touchstart", parar, { passive: true });
  c.addEventListener("wheel", parar, { passive: true });
  const passo = (agora: number) => {
    const t = Math.min(1, (agora - t0) / DURACAO_ROLAGEM);
    const suave = t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
    c.scrollTop = inicio + (destino - inicio) * suave;
    if (t < 1) quadro = requestAnimationFrame(passo);
    else parar();
  };
  quadro = requestAnimationFrame(passo);
}
// Depois do toque em "Ver opções", o Adicionar ignora toques por este tempo (a descida inteira e um pouco mais): um toque
// duplo nunca põe na sacola; o segundo toque só faz a descida continuar.
const PROTECAO_ADICIONAR = 700;

// Celular e tablet (revista.md 6, Fase 13, modo B): [data-corpo] é a única área que rola. A foto ([data-moldura]) fica parada
// no alto, com a altura de --foto-cheia (gravada pela Revista; antes de hidratar, a mesma conta em CSS sobre o contêiner
// [data-area], com os 166px de ESPIAR_PX), e as informações ([data-info]) sobem por cima dela; a linha do
// Adicionar e a do motivo ficam presas ao pé. No PC (lg; revista.md 2, protótipo da Fase 13), foto e informações ficam lado a
// lado: a foto na coluna de fora (à esquerda na página esquerda, à direita na direita), com 44% da página até 1279px e 50% a
// partir de 1280px; nas informações, só a área de nome, descrição, cor e tamanho rola, e o Adicionar fica no pé.
export function PaginaProduto({ produto, selecao, onSelecao, noCarrinho, onAdicionar, cantoAssistente = false, lado }: {
  produto: ProdutoRevista; selecao: SelecaoProduto; onSelecao: (s: SelecaoProduto) => void; noCarrinho: (varianteId: string) => number;
  onAdicionar: (item: ItemParaAdicionar, quantidade: number, anuncio: string) => ResultadoAdicionar;
  cantoAssistente?: boolean; lado: "unica" | "esq" | "dir";
}) {
  const { corIdx, quantidades } = selecao;
  const [verMais, setVerMais] = useState(false);
  const [telaCheia, setTelaCheia] = useState(false);
  // Foto à vista, escolhida nas bolinhas ou no visor. Qualquer troca da cor mostrada (aqui ou pela assistente, que muda a cor de
  // fora) volta à foto 1: o estado é ajustado no próprio render, sem um quadro com a foto da cor anterior.
  const [fotoEscolhida, setFotoEscolhida] = useState({ corIdx, i: 0 });
  if (fotoEscolhida.corIdx !== corIdx) setFotoEscolhida({ corIdx, i: 0 });
  // Depois de adicionar: o botão diz "Adicionado ✓" por 1,5 s (revista.md 6). O aviso (tamanho no máximo) aparece
  // embaixo e vale só para a seleção em que surgiu.
  const [adicionado, setAdicionado] = useState(false);
  const [aviso, setAviso] = useState<{ selecao: SelecaoProduto; texto: string } | null>(null);
  // Toque no Adicionar apagado: os tamanhos piscam por 700ms (data-chamar no grupo).
  const [chamar, setChamar] = useState(false);
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);
  const temporizadorChamar = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (temporizador.current) clearTimeout(temporizador.current);
    if (temporizadorChamar.current) clearTimeout(temporizadorChamar.current);
  }, []);
  const corpo = useRef<HTMLDivElement | null>(null);
  const opcoes = useRef<HTMLDivElement | null>(null); // começo de cor e tamanhos
  const [naFoto, setNaFoto] = useState(false);
  const desceuPeloBotao = useRef(0); // quando "Ver opções" foi tocado
  const botaoAmpliar = useRef<HTMLButtonElement | null>(null);
  // "Ver mais" só quando o texto realmente passa de 2 linhas (mede o parágrafo e remede ao redimensionar).
  const descricao = useRef<HTMLParagraphElement | null>(null);
  const [cortado, setCortado] = useState(false);
  useLayoutEffect(() => {
    const el = descricao.current;
    if (!el) return;
    const medir = () => {
      if (!el.classList.contains("line-clamp-2")) return; // expandido: mantém o último resultado
      setCortado(el.scrollHeight > el.clientHeight + 1);
    };
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    // A troca da fonte web pode mudar o texto sem mudar a caixa: remede quando as fontes terminarem de carregar.
    let ativo = true;
    document.fonts?.ready.then(() => ativo && medir());
    return () => {
      ativo = false;
      ro.disconnect();
    };
  }, [produto.descricao, verMais]);

  const cor = produto.cores[corIdx];
  const fotos = cor?.fotos ?? [];

  // Modo do botão do pé: remede ao rolar, ao mudar de tamanho a tela e ao trocar de cor (a lista de tamanhos muda).
  useLayoutEffect(() => {
    const c = corpo.current;
    if (!c) return;
    const medir = () => setNaFoto(fotoInteira(c));
    medir();
    c.addEventListener("scroll", medir, { passive: true });
    // Observa também o conteúdo (foto e informações): a fonte e as fotos chegam depois e mudam onde os tamanhos ficam.
    const ro = new ResizeObserver(medir);
    ro.observe(c);
    for (const filho of Array.from(c.children)) ro.observe(filho);
    return () => {
      c.removeEventListener("scroll", medir);
      ro.disconnect();
    };
  }, [corIdx, verMais]);
  const fotoIdx = fotoEscolhida.corIdx === corIdx ? Math.min(fotoEscolhida.i, Math.max(0, fotos.length - 1)) : 0;

  // Pré-carrega as outras fotos da cor, no tamanho que a página usa (mesmo srcset), para a troca pelas bolinhas não esmaecer
  // sobre o quadro vazio no 4G. Só na página à vista (as outras ficam inertes na Transicao), depois do `load` e com o navegador
  // ocioso: fica fora do caminho do LCP. Roda a cada render, porque a página deixa de ser inerte quando a revista vira.
  const preCarregadas = useRef(new Set<string>());
  useEffect(() => {
    if (!corpo.current || corpo.current.closest("[inert]")) return;
    const faltam = fotos.filter((f, i) => i !== fotoIdx && !preCarregadas.current.has(f.id));
    if (faltam.length === 0) return;
    let cancelado = false;
    const baixar = () => {
      if (cancelado) return;
      for (const f of faltam) {
        preCarregadas.current.add(f.id);
        const { src, srcSet, sizes } = fontesDaPagina(f.caminho);
        const img = new Image();
        img.sizes = sizes;
        img.srcset = srcSet;
        img.src = src;
      }
    };
    const quandoOcioso = () => (window.requestIdleCallback ? window.requestIdleCallback(baixar, { timeout: 2000 }) : setTimeout(baixar, 200));
    if (document.readyState === "complete") quandoOcioso();
    else window.addEventListener("load", quandoOcioso, { once: true });
    return () => {
      cancelado = true;
      window.removeEventListener("load", quandoOcioso);
    };
  });
  const foto = fotos[fotoIdx];
  // Peças montadas em todas as cores, nunca acima do que ainda cabe (o carrinho pode ter mudado por fora da página).
  const escolhas = produto.cores.flatMap((c) => c.variantes.map((v) => {
    const limite = Math.max(0, maxNoCarrinho(v.status, v.quantidade) - noCarrinho(v.id));
    return { cor: c, variante: v, limite, quantidade: Math.min(quantidades[v.id] ?? 0, limite) };
  }));
  const somar = (lista: typeof escolhas) => lista.reduce((t, e) => t + e.quantidade, 0);
  const total = somar(escolhas);
  const pecasTexto = `${total} ${total === 1 ? "peça" : "peças"}`;
  const jaNoCarrinho = escolhas.reduce((t, e) => t + (semEstoque(e.variante.status) ? 0 : noCarrinho(e.variante.id)), 0);
  const todasVariantes = produto.cores.flatMap((c) => c.variantes);
  const statusSemEstoque = statusDoProdutoSemEstoque(todasVariantes);
  const tudoEsgotado = statusSemEstoque !== null;
  const textoEsgotado = statusSemEstoque === "volta_em_breve" ? "Volta em breve" : "Esgotado";
  const nomeDaFoto = (i: number) => `${produto.nome}, cor ${cor.nome}, foto ${i + 1} de ${fotos.length}`;

  const escolherCor = (i: number) => {
    // O que já foi montado nas outras cores continua (a bolinha mostra quantas) e vai junto no Adicionar.
    onSelecao({ corIdx: i, quantidades });
    // Celular (ajuste de 2026-12-02): com as informações roladas por cima da foto, elas descem sozinhas e a foto da cor nova
    // aparece inteira. No PC a página não rola (overflow visível) e nada muda.
    const c = corpo.current;
    if (c && c.scrollTop > 0 && getComputedStyle(c).overflowY === "auto") rolarAte(c, 0);
  };

  // Linha embaixo do Adicionar (MASTER 5.4 e 8): o aviso, o que falta para o botão acender ou a conta das peças montadas.
  const preco = formatarPreco(produto.preco_centavos);
  let linhaPe: string | null = null;
  if (!tudoEsgotado) {
    if (aviso?.selecao === selecao) linhaPe = aviso.texto;
    else if (total > 1) linhaPe = `${total} × ${preco} = ${formatarPreco(total * produto.preco_centavos)}`;
    else if (total === 1) linhaPe = preco;
    else if (!adicionado) linhaPe = cor?.variantes.every((v) => semEstoque(v.status)) ? "Escolha outra cor" : "Escolha a quantidade";
  }

  const alterar = (varianteId: string, quantidade: number) => {
    setAdicionado(false);
    onSelecao({ corIdx, quantidades: { ...quantidades, [varianteId]: quantidade } });
  };

  const adicionar = () => {
    const c = corpo.current;
    const folga = c ? Math.min(folgaDosTamanhos(c), 24) : 0;
    // O que não entrar (carrinho cheio) continua montado, com o motivo embaixo.
    const sobra: Record<string, number> = {};
    let motivo: string | null = null;
    for (const e of escolhas) {
      if (e.quantidade === 0) continue;
      const r = onAdicionar({ produto, cor: e.cor, variante: e.variante }, e.quantidade, `Adicionado: ${produto.nome}, ${pecasTexto}`);
      if (r.ok) continue;
      sobra[e.variante.id] = e.quantidade;
      motivo = r.motivo;
    }
    const nova = { corIdx, quantidades: sobra };
    onSelecao(nova);
    if (motivo) {
      setAviso({ selecao: nova, texto: motivo });
      return;
    }
    setAdicionado(true);
    if (temporizador.current) clearTimeout(temporizador.current);
    temporizador.current = setTimeout(() => setAdicionado(false), 1500);
    // A barra do carrinho sobe e a página encolhe: depois das medidas novas (2 quadros), as informações sobem o mesmo tanto,
    // e os tamanhos que estavam à vista continuam à vista.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (c) c.scrollTop += Math.max(0, folga - folgaDosTamanhos(c));
    }));
  };

  // Sobe as informações até a cor e os tamanhos: até o fim, se couberem; numa grade comprida, a cor fica no alto.
  const rolarAteOpcoes = (c: HTMLElement) => {
    const topo = opcoes.current?.getBoundingClientRect().top ?? 0;
    rolarAte(c, c.scrollTop + topo - c.getBoundingClientRect().top - 16);
  };

  // "Ver opções": só sobe as informações, sem piscar os tamanhos nem mudar o foco.
  const mostrarCoresETamanhos = () => {
    const c = corpo.current;
    if (!c) return;
    desceuPeloBotao.current = Date.now();
    rolarAteOpcoes(c);
  };
  const modoVer = naFoto && !tudoEsgotado;

  // Adicionar apagado (revista.md 6): rola até os tamanhos, que piscam, e foca o + do primeiro com estoque.
  const levarAosTamanhos = () => {
    const c = corpo.current;
    if (!c) return;
    const grupo = grupoTamanhos(c);
    const comportamento = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
    if (getComputedStyle(c).overflowY === "auto") rolarAteOpcoes(c);
    else grupo?.scrollIntoView({ block: "nearest", behavior: comportamento }); // PC: rola a área de informações
    setChamar(true);
    if (temporizadorChamar.current) clearTimeout(temporizadorChamar.current);
    temporizadorChamar.current = setTimeout(() => setChamar(false), 700);
    grupo?.querySelector<HTMLElement>('[aria-label^="Aumentar"]')?.focus({ preventScroll: true });
  };

  return (
    <div
      ref={corpo}
      data-corpo
      className={`h-full touch-pan-y touch-pinch-zoom overflow-y-auto overscroll-none [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:grid lg:grid-rows-[minmax(0,1fr)] lg:overflow-visible ${lado === "dir" ? "lg:grid-cols-[minmax(0,1fr)_44%] xl:grid-cols-[minmax(0,1fr)_50%] baixa:grid-cols-[minmax(0,1fr)_42%]!" : "lg:grid-cols-[44%_minmax(0,1fr)] xl:grid-cols-[50%_minmax(0,1fr)] baixa:grid-cols-[42%_minmax(0,1fr)]!"}`}
    >
      <div
        data-moldura
        className={`sticky top-0 h-[var(--foto-cheia,max(0px,min(125cqw,calc(100cqh_-_166px))))] overflow-hidden bg-mesa lg:relative lg:h-auto ${lado === "dir" ? "lg:order-2" : ""}`}
      >
        {foto ? (
          <>
            {/* A foto só abre em tela cheia pelo botão do canto; tocar nela não faz nada, e deslizar vira a página. */}
            <div key={foto.id} className="troca-foto absolute inset-0 h-full w-full">
              <Foto caminho={foto.caminho} alt={nomeDaFoto(fotoIdx)} className="h-full w-full max-lg:object-top lg:object-[50%_30%]" />
            </div>
            <button
              ref={botaoAmpliar}
              type="button"
              aria-label="Ver a foto inteira"
              onClick={() => setTelaCheia(true)}
              className="absolute top-1.5 right-1.5 flex h-11 w-11 items-center justify-center lg:top-2.5 lg:right-2.5"
            >
              {/* Desfoque só na página à vista: no Chrome, o backdrop-filter atravessa a página virada de costas e o botão aparece
                  espelhado no canto esquerdo. As páginas viradas ou fora da vista ficam inertes. */}
              <span className="flex h-9 w-9 items-center justify-center rounded-pilula border border-white/50 bg-papel/60 text-tinta shadow-sm backdrop-blur-md inert:backdrop-blur-none">
                <Maximize2 size={18} strokeWidth={1.75} aria-hidden />
              </span>
            </button>
            {/* Bolinhas de foto (ajustes de 2026-12-02): só com 2 fotos ou mais na cor, na base da foto. Cada uma é um botão de 48×48px, com ponto de 10px;
                a pílula escura fica só em volta dos pontos, e o anel de foco fica por dentro (a moldura corta o que passa da borda). A atual fica mais larga, na cor de destaque. A troca esmaece em 150ms (troca-foto). */}
            {fotos.length > 1 ? (
              <div role="group" aria-label="Fotos da cor" className="absolute bottom-0 left-1/2 flex -translate-x-1/2 before:absolute before:inset-x-1.5 before:top-1/2 before:h-6 before:-translate-y-1/2 before:rounded-pilula before:bg-[rgb(28_26_23/.45)]">
                {fotos.map((f, i) => (
                  <button
                    key={f.id}
                    type="button"
                    aria-label={`Foto ${i + 1} de ${fotos.length}`}
                    aria-pressed={i === fotoIdx}
                    onClick={() => setFotoEscolhida({ corIdx, i })}
                    className="relative grid h-12 w-12 place-items-center rounded-pilula focus-visible:outline-offset-[-4px]!"
                  >
                    <span className={`block rounded-pilula transition-[width,background-color] duration-150 motion-reduce:transition-none ${i === fotoIdx ? "h-2.5 w-6 bg-destaque" : "h-2.5 w-2.5 bg-papel/70"}`} />
                  </button>
                ))}
              </div>
            ) : null}
          </>
        ) : (
          <p className="flex h-full items-center justify-center text-sm/[1.4] text-tinta-3">Sem foto</p>
        )}
        {produto.destaque || produto.novidade ? (
          <div className="pointer-events-none absolute top-3 left-3 flex gap-1.5 lg:top-4 lg:left-4">
            {produto.destaque ? <span className="rounded-etiqueta border border-linha bg-papel px-2 py-0.5 text-xs/[1.2] font-medium text-tinta">Destaque</span> : null}
            {produto.novidade ? <span className="rounded-etiqueta border border-linha bg-papel px-2 py-0.5 text-xs/[1.2] font-medium text-tinta">Novidade</span> : null}
          </div>
        ) : null}
      </div>

      <div data-info className="relative z-[1] bg-papel shadow-[0_-6px_14px_rgb(28_26_23/.14)] lg:flex lg:min-h-0 lg:flex-col lg:px-[22px] lg:pt-7 lg:pb-[22px] lg:shadow-none xl:px-8 xl:pt-9 xl:pb-7 baixa:px-[22px]! baixa:pt-5! baixa:pb-4!">
        <span aria-hidden="true" className="relative top-2 mx-auto block h-1 w-9 rounded-pilula bg-linha lg:hidden" />
        {/* PC: a foto ocupa a coluna inteira; se nome, descrição, cor e tamanho não couberem, esta área rola por dentro. */}
        {/* No PC, os 8px de cada lado cabem a área de toque das bolinhas de cor, sem barra de rolagem para o lado. */}
        <div className="flex flex-col gap-2 px-5 pt-3.5 pb-6 lg:min-h-0 lg:flex-auto lg:overflow-y-auto lg:-mx-2 lg:px-2 lg:py-0 lg:[scrollbar-width:thin] baixa:gap-1!">
          <h2 className="t-produto">{produto.nome}</h2>
          {produto.descricao ? (
            <div>
              <p ref={descricao} className={`max-w-[65ch] text-base text-tinta-2 ${verMais ? "" : "line-clamp-2 lg:line-clamp-3 baixa:line-clamp-2!"}`}>{produto.descricao}</p>
              {cortado ? (
                <Botao variante="texto" className="-ml-2 min-h-8" aria-expanded={verMais} onClick={() => setVerMais((v) => !v)}>
                  {verMais ? "Ver menos" : "Ver mais"}
                </Botao>
              ) : null}
            </div>
          ) : null}

          {cor ? (
            <>
              {/* Nome da cor em cima das bolinhas: na mesma linha, elas andavam com o tamanho do nome e o toque caía na vizinha. */}
              <div ref={opcoes}>
                <p className="text-base/[1.5] font-medium">Cor: <span className="font-normal text-tinta-2">{cor.nome}</span></p>
                <SeletorCor cores={produto.cores} pecas={produto.cores.map((c) => somar(escolhas.filter((e) => e.cor === c)))} selecionada={corIdx} onEscolher={escolherCor} />
              </div>
              <div>
                <div className="mb-1 flex min-h-6 items-center gap-3">
                  <p className="text-base/[1.5] font-medium">Tamanho</p>
                  {jaNoCarrinho ? <p className="text-sm/[1.4] text-tinta-2">{jaNoCarrinho} no carrinho</p> : null}
                </div>
                <SeletorTamanho
                  linhas={escolhas.filter((e) => e.cor === cor)}
                  chamar={chamar}
                  onAlterar={alterar}
                  onLimite={(v) => setAviso({ selecao, texto: `${v.tamanho}: máximo disponível${noCarrinho(v.id) ? ", contando o carrinho" : ""}` })}
                />
              </div>
            </>
          ) : null}
        </div>

        {/* Linha do Adicionar, presa ao pé (sticky) com um esmaecido de 20px acima para o texto não aparecer cortado e 2px de papel embaixo (sem isso, sobra uma fresta). No celular,
            com a assistente ligada, o Adicionar encurta para o botão dela caber ao lado (revista.md 2). */}
        <div data-pe className={`sticky bottom-[26px] z-[2] flex flex-col gap-1.5 border-t border-linha bg-papel px-4 pt-2 shadow-[0_2px_0_var(--color-papel)] lg:shadow-none before:pointer-events-none before:absolute before:inset-x-0 before:bottom-[calc(100%+1px)] before:h-5 before:bg-linear-to-b before:from-papel/0 before:to-papel lg:static lg:z-auto lg:mt-auto lg:shrink-0 lg:border-t-0 lg:bg-transparent lg:px-0 lg:pt-[18px] lg:before:hidden ${cantoAssistente ? "max-lg:pr-[76px]" : ""}`}>
          {tudoEsgotado ? (
            <div>
              <EtiquetaStatus status={statusSemEstoque} />
            </div>
          ) : null}
          <Botao
            className="w-full justify-between! aria-disabled:opacity-45 aria-disabled:active:scale-100 lg:max-xl:px-4 lg:max-xl:text-[15px]"
            aria-disabled={!modoVer && !adicionado && total === 0}
            aria-describedby={linhaPe && !modoVer ? `motivo-${produto.id}` : undefined}
            onClick={() => {
              // A ação segue a posição da página no momento do toque, não o texto da última medição.
              const c = corpo.current;
              if (!tudoEsgotado && c && fotoInteira(c)) return mostrarCoresETamanhos();
              // Segundo toque logo depois de "Ver opções": o toque parou a descida no meio; ela continua até o fim, sem adicionar.
              if (Date.now() - desceuPeloBotao.current < PROTECAO_ADICIONAR) {
                if (c) rolarAteOpcoes(c);
                return;
              }
              if (total > 0) adicionar();
              else if (!tudoEsgotado && !adicionado) levarAosTamanhos();
            }}
          >
            {tudoEsgotado ? (
              <span className="mx-auto">{textoEsgotado}</span>
            ) : adicionado ? (
              <span className="mx-auto">Adicionado ✓</span>
            ) : total > 0 && !modoVer ? (
              <span className="mx-auto whitespace-nowrap">Adicionar {pecasTexto}</span>
            ) : (
              <>
                <span className="whitespace-nowrap">{modoVer ? "Ver opções" : "Adicionar"}</span>
                <span className="border-l border-current/40 pl-4 text-xl/[1.2] tabular-nums lg:text-base/[1.2] lg:max-xl:pl-2.5 lg:max-xl:text-[15px]">
                  <span className="sr-only"> · </span>
                  {preco}
                </span>
              </>
            )}
          </Botao>
        </div>
        {/* Esta linha existe sempre, para o pé não mudar de altura e o botão da assistente ficar na linha do Adicionar. */}
        <p
          id={linhaPe && !modoVer ? `motivo-${produto.id}` : undefined}
          aria-hidden={linhaPe && !modoVer ? undefined : true}
          className="sticky bottom-0 z-[2] min-h-[26px] bg-papel px-4 pt-0.5 pb-1.5 text-[13px]/[18px] text-tinta-2 lg:static lg:z-auto lg:mt-1.5 lg:bg-transparent lg:min-h-5 lg:shrink-0 lg:p-0 lg:text-sm/[1.4]"
        >
          {modoVer ? null : linhaPe}
        </p>
      </div>

      {telaCheia && cor ? (
        <TelaCheiaFotos
          fotos={fotos}
          inicial={fotoIdx}
          nomeDaFoto={nomeDaFoto}
          legenda={`${cor.nome} · ${formatarPreco(produto.preco_centavos)}`}
          onFechar={(i) => {
            setTelaCheia(false);
            setFotoEscolhida({ corIdx, i });
            // No Safari, tocar num botão não lhe dá o foco (estava no <body>): vai para o botão de ampliar da página.
            if (document.activeElement === document.body) botaoAmpliar.current?.focus();
          }}
        />
      ) : null}
    </div>
  );
}
