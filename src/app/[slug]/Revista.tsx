"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { ProdutoRevista } from "@/lib/vitrine";
import { montarPaginas, paginaDoProduto, proximaRevista, revistaDaCategoria, type Pagina, type RevistaLoja } from "@/lib/revista";
import { cartaoDentroDaFinal, indicePorParam, montarSpreads, paramPorIndice } from "@/lib/navegacao";
import { alturaFoto } from "@/lib/pagina-produto";
import { abrirEndereco } from "./historico";
import { Cabecalho } from "./Cabecalho";
import { Rodape } from "./Rodape";
import { Transicao } from "./Transicao";
import { DicaPC } from "./DicaPC";
import { Capa } from "./paginas/Capa";
import { CapaProxima, PaginaFinal } from "./paginas/PaginaFinal";
import { PaginaProduto } from "./paginas/PaginaProduto";
import { AvisoCarrinho, BarraCarrinho } from "./carrinho/BarraCarrinho";
import { useCarrinho } from "./carrinho/ProvedorCarrinho";
import { BotaoAssistente } from "./assistente/BotaoAssistente";

// Gaveta do sumário carregada só quando aberta (orçamento de JS da primeira carga).
const Sumario = dynamic(() => import("./Sumario").then((m) => m.Sumario), { ssr: false });

// Folha/gaveta do carrinho carregada só quando aberta.
const FolhaCarrinho = dynamic(() => import("./carrinho/FolhaCarrinho").then((m) => m.FolhaCarrinho), { ssr: false });

// Chat da assistente carregado só na primeira abertura; no pacote inicial fica só o botão.
const ChatAssistente = dynamic(() => import("./assistente/ChatAssistente").then((m) => m.ChatAssistente), { ssr: false });

export type LojaRevista = {
  id: string; slug: string; nome: string; whatsapp: string; informacoes: string; logo_caminho: string | null; cor_destaque: string;
  pedido_minimo_tipo: string | null; pedido_minimo_valor: number | null; assistente_ligada: boolean;
};

// Cor à vista e peças montadas num produto (quantidade por variante, de todas as cores), antes de ir para o carrinho; ficam no Vitrine (não na página) para o chat poder escolhê-los (irParaProduto), mesmo em outra revista.
export type SelecaoProduto = { corIdx: number; quantidades: Record<string, number> };
const SELECAO_PADRAO: SelecaoProduto = { corIdx: 0, quantidades: {} };

// ?p= acompanha a página sem empilhar histórico (virar página nunca cria entrada: revista.md 2).
const gravarParam = (indice: number) => {
  const url = new URL(window.location.href);
  if (indice === 0) url.searchParams.delete("p");
  else url.searchParams.set("p", paramPorIndice(indice));
  abrirEndereco(url.pathname + url.search, "substituir");
};

// --- Dica de folhear do PC (DicaPC): só na primeira visita (localStorage). A do celular aparece em toda visita (Capa). ---
const CHAVE_DICA = "revista-dica-vista";
const EVENTO_DICA = "revista:dica";
const assinarDica = (cb: () => void) => {
  window.addEventListener(EVENTO_DICA, cb);
  return () => window.removeEventListener(EVENTO_DICA, cb);
};
const dicaPendente = () => {
  try {
    return window.localStorage.getItem(CHAVE_DICA) === null;
  } catch {
    return false;
  }
};
const marcarDicaVista = () => {
  try {
    window.localStorage.setItem(CHAVE_DICA, "1");
  } catch {}
  window.dispatchEvent(new Event(EVENTO_DICA));
};

const CHAVE_CONVITE = "assistente-convite-visto";
// Canto da capa (globals.css, .dica-canto): 0,6s de espera + 2 ciclos de 2,8s.
const DURACAO_CANTO = 6200;
const ESPERA_REPETIR_CANTO = 5000;

// ≥ 1024px: spread de 2 páginas (revista.md 2).
const assinarLargura = (cb: () => void) => {
  const m = window.matchMedia("(min-width: 1024px)");
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
};
// Só distingue o render do servidor (false) do do cliente (true).
const assinarMontagem = () => () => {};
const ehDesktop = () => window.matchMedia("(min-width: 1024px)").matches;
// Tela larga ou mouse (mesmo em janela estreita): rodapé e assistente no rodapé, sem setas sobre a foto, sem indicador no cabeçalho e sem barra (variante pc: do CSS).
const CONSULTA_PC = "(min-width: 1024px), (hover: hover) and (pointer: fine)";
const assinarPC = (cb: () => void) => {
  const m = window.matchMedia(CONSULTA_PC);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
};
const ehPC = () => window.matchMedia(CONSULTA_PC).matches;

function rotuloDaPagina(p: Pagina, nomeLoja: string, porId: Map<string, ProdutoRevista>): string {
  switch (p.tipo) {
    case "capa": return "Capa";
    case "produto": return porId.get(p.produtoId)?.nome ?? "";
    case "final": return `Contato e informações de ${nomeLoja}`;
  }
}

export type PropsRevista = {
  loja: LojaRevista;
  revista: RevistaLoja;
  revistas: RevistaLoja[];
  produtos: ProdutoRevista[];
  /** ?p= do endereço, lido junto com o caminho (useEndereco), ou null. */
  param: string | null;
  selecoes: Record<string, SelecaoProduto>;
  onSelecao: (produtoId: string, selecao: SelecaoProduto) => void;
  /** Abre outra revista sem empilhar histórico (abas, cartão "Próxima revista", assistente), na capa ou num índice de página. */
  onAbrirRevista: (slug: string, pagina?: number) => void;
  /** "‹ Revistas"; null na loja com uma revista só. */
  onVoltar: (() => void) | null;
};

export function Revista({ loja, revista, revistas, produtos, param, selecoes, onSelecao, onAbrirRevista, onVoltar }: PropsRevista) {
  const { linhas, pecas, pulso, recente, aberto, abrir, adicionar } = useCarrinho();
  const noCarrinho = (varianteId: string) => linhas.find((l) => l.item.varianteId === varianteId)?.item.quantidade ?? 0;
  const paginas = useMemo(() => montarPaginas(revista), [revista]);
  const porId = useMemo(() => new Map(produtos.map((p) => [p.id, p])), [produtos]);
  const proxima = proximaRevista(revistas, revista.slug);
  const total = paginas.length;
  const desktop = useSyncExternalStore(assinarLargura, ehDesktop, () => false);
  const pc = useSyncExternalStore(assinarPC, ehPC, () => false);
  const montado = useSyncExternalStore(assinarMontagem, () => true, () => false);
  const dicaAtiva = useSyncExternalStore(assinarDica, dicaPendente, () => false);
  const [canto, setCanto] = useState(false);
  const temProxima = proxima !== null;
  const spreads = useMemo(() => montarSpreads(total, temProxima), [total, temProxima]);
  const unidadeDaPagina = useCallback((i: number) => (desktop ? spreads.findIndex((s) => s.esq === i || s.dir === i) : i), [desktop, spreads]);

  const paginaAtual = indicePorParam(param, total);
  const unidadeAtual = Math.max(0, unidadeDaPagina(paginaAtual));
  const totalUnidades = desktop ? spreads.length : total;

  // Dica do celular (revista.md 4, ajuste de 2026-12-02): toda vez que a capa está à vista, o canto dobra 2 vezes e para. Se a
  // cliente continua na capa 5s depois sem virar, dobra mais 2 vezes. Enquanto o canto dobra, o botão da assistente (no mesmo
  // canto) espera.
  const naCapaCelular = montado && !desktop && paginaAtual === 0;
  useEffect(() => {
    if (!naCapaCelular) return;
    const tempos = [
      setTimeout(() => setCanto(true), 0),
      setTimeout(() => setCanto(false), DURACAO_CANTO),
      setTimeout(() => setCanto(true), DURACAO_CANTO + ESPERA_REPETIR_CANTO),
      setTimeout(() => setCanto(false), 2 * DURACAO_CANTO + ESPERA_REPETIR_CANTO),
    ];
    return () => tempos.forEach(clearTimeout);
  }, [naCapaCelular]);
  const cantoVisivel = canto && naCapaCelular;

  const [direcao, setDirecao] = useState<-1 | 0 | 1>(0);
  const [sumarioAberto, setSumarioAberto] = useState(false);
  const [anunciada, setAnunciada] = useState<number | null>(null);
  const [chatAberto, setChatAberto] = useState(false);
  const [chatUsado, setChatUsado] = useState(false); // o chat fica montado depois da primeira abertura
  const [rolou, setRolou] = useState(false); // informações subiram sobre a foto: as setas saem (revista.md 6)
  const botaoAssistente = useRef<HTMLButtonElement | null>(null);

  // Frase que apresenta a assistente (MASTER 5.9): uma vez por visita, na primeira peça aberta, por 6s; virar a página também a tira.
  const [convite, setConvite] = useState(false);
  const podeConvidar = montado && loja.assistente_ligada && !chatUsado && !(desktop && dicaAtiva) && paginas[paginaAtual]?.tipo === "produto";
  useEffect(() => {
    if (!podeConvidar) return;
    try {
      if (window.sessionStorage.getItem(CHAVE_CONVITE)) return;
    } catch {
      return; // sem onde lembrar, melhor não repetir a frase a cada página
    }
    const mostrar = setTimeout(() => {
      window.sessionStorage.setItem(CHAVE_CONVITE, "1");
      setConvite(true);
    }, 1000);
    const tirar = setTimeout(() => setConvite(false), 7000);
    return () => {
      clearTimeout(mostrar);
      clearTimeout(tirar);
      setConvite(false);
    };
  }, [podeConvidar, paginaAtual]);
  const principal = useRef<HTMLElement | null>(null);

  // Celular e tablet (revista.md 6, modo B): --foto-cheia no <main> é a altura da foto da página de produto, medida na área
  // da página ([data-area]; todas as páginas montadas têm o mesmo tamanho). O <main> é observado porque as páginas montadas
  // mudam a cada virada.
  useEffect(() => {
    const main = principal.current;
    if (!main || desktop) return;
    const medir = () => {
      const area = main.querySelector<HTMLElement>("[data-area]");
      if (area) main.style.setProperty("--foto-cheia", `${alturaFoto(area.clientWidth, area.clientHeight)}px`);
    };
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(main);
    return () => {
      ro.disconnect();
      main.style.removeProperty("--foto-cheia");
    };
  }, [desktop, montado]);

  const irParaUnidade = useCallback((u: number, salto = false) => {
    const alvo = Math.min(Math.max(u, 0), totalUnidades - 1);
    if (alvo === unidadeAtual) return;
    setDirecao(salto ? 0 : alvo > unidadeAtual ? 1 : -1);
    const s = spreads[alvo];
    gravarParam(desktop ? (s.esq ?? s.dir)! : alvo);
    if (dicaAtiva) marcarDicaVista();
  }, [totalUnidades, unidadeAtual, spreads, desktop, dicaAtiva]);

  // Ponto de entrada para o chat: grava a cor/tamanho do produto e salta (sem virar de página) para a página dele. Fora desta
  // revista, abre a revista da categoria do produto já nessa página (revista.md 1.3); a Revista continua montada, e o chat junto.
  // Produto desconhecido: não faz nada. corId desconhecido: primeira cor. O tamanho pedido
  // já chega com 1 peça, pronto para o Adicionar; o que a cliente montou antes continua.
  const irParaProduto = useCallback((produtoId: string, corId: string | null, tamanho: string | null) => {
    const produto = porId.get(produtoId);
    if (!produto) return;
    const corIdx = Math.max(0, produto.cores.findIndex((c) => c.id === corId));
    const variante = produto.cores[corIdx]?.variantes.find((v) => v.tamanho === tamanho);
    const montadas = selecoes[produtoId]?.quantidades ?? {};
    const selecao = { corIdx, quantidades: variante ? { ...montadas, [variante.id]: montadas[variante.id] || 1 } : montadas };
    const i = paginaDoProduto(paginas, produtoId);
    if (i >= 0) {
      onSelecao(produtoId, selecao);
      irParaUnidade(unidadeDaPagina(i), true);
      return;
    }
    const destino = revistaDaCategoria(revistas, produto);
    if (!destino) return;
    onSelecao(produtoId, selecao);
    onAbrirRevista(destino.slug, paginaDoProduto(montarPaginas(destino), produtoId));
  }, [porId, paginas, revistas, selecoes, onSelecao, onAbrirRevista, irParaUnidade, unidadeDaPagina]);
  const virar = (delta: 1 | -1) => irParaUnidade(unidadeAtual + delta);

  // As setas da foto ficam dentro da página, que vira inert ao sair: se a virada partiu de uma seta com foco (teclado, leitor
  // de tela), o foco passa para a seta igual da página que chegou, em vez de cair no body. Deslizar não mexe no foco.
  const setaComFoco = useRef<string | null>(null);
  const virarPelaSeta = (botao: HTMLButtonElement, delta: 1 | -1) => {
    if (document.activeElement === botao) setaComFoco.current = botao.getAttribute("aria-label");
    virar(delta);
  };
  useLayoutEffect(() => {
    const rotulo = setaComFoco.current;
    setaComFoco.current = null;
    const ativo = document.activeElement;
    if (!rotulo || !(ativo === document.body || ativo?.closest("[inert]"))) return;
    principal.current?.querySelector<HTMLButtonElement>(`[data-virada="atual"] button[aria-label="${rotulo}"]`)?.focus();
  }, [paginaAtual]);

  // Rolar as informações da página ([data-corpo], que não borbulha o scroll) esconde as setas (escuta em captura).
  useEffect(() => {
    const main = principal.current;
    if (!main) return;
    const aoRolar = (e: Event) => {
      const alvo = e.target;
      // Só a página atual: a que saiu ainda pode soltar eventos da rolagem por inércia depois da virada.
      if (alvo instanceof HTMLElement && alvo.matches("[data-corpo]") && alvo.closest('[data-virada="atual"]')) setRolou(alvo.scrollTop > 8);
    };
    main.addEventListener("scroll", aoRolar, { capture: true, passive: true });
    return () => main.removeEventListener("scroll", aoRolar, { capture: true });
  }, []);

  // Fim da virada: a página que chegou abre de novo com a foto inteira e as setas à vista (revista.md 6), e é anunciada.
  const aoConcluirVirada = () => {
    setAnunciada(paginaAtual);
    const corpo = principal.current?.querySelector<HTMLElement>('[data-virada="atual"] [data-corpo]');
    if (corpo) {
      corpo.scrollTop = 0;
      // O modo do botão do pé foi medido com a página ainda virada, fora da vista: remede agora (já no topo, não sai evento).
      corpo.dispatchEvent(new Event("scroll"));
    }
    setRolou(false);
  };

  // Teclado: ← → viram a página, exceto com folha aberta.
  useEffect(() => {
    const aoTeclar = (e: globalThis.KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (document.querySelector("dialog[open]")) return;
      if (e.key === "ArrowRight") virar(1);
      else if (e.key === "ArrowLeft") virar(-1);
    };
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  });

  const cartao = proxima ? { titulo: proxima.titulo, capa: proxima.capa, slug: proxima.slug, total: proxima.produtoIds.length } : null;

  // `i` null só com `cartaoProxima`: a página do cartão "Próxima revista" à direita da final, no PC (revista.md 1.2), com a
  // capa da próxima revista em tamanho grande.
  const renderPagina = (i: number | null, lado: "unica" | "esq" | "dir", cartaoProxima?: boolean): ReactNode => {
    if (i === null) {
      if (!cartaoProxima || !cartao) return null;
      return (
        <Folha rotulo="Próxima revista" lado={lado}>
          <CapaProxima cartao={cartao} onAbrir={onAbrirRevista} />
        </Folha>
      );
    }
    const p = paginas[i];
    const rotulo = `Página ${i + 1} de ${total}: ${rotuloDaPagina(p, loja.nome, porId)}`;
    let conteudo: ReactNode;
    switch (p.tipo) {
      case "capa": conteudo = <Capa pagina={p} nomeLoja={loja.nome} mostrarDica={montado && !desktop} canto={cantoVisivel} />; break;
      case "produto": {
        const produto = porId.get(p.produtoId);
        // Saiu do catálogo com a revista aberta (os produtos foram recarregados).
        if (!produto) conteudo = <p className="grid h-full place-items-center p-6 text-center text-tinta-2">Esta peça saiu do catálogo.</p>;
        else conteudo = <PaginaProduto produto={produto} selecao={selecoes[produto.id] ?? SELECAO_PADRAO} onSelecao={(sel) => onSelecao(produto.id, sel)} noCarrinho={noCarrinho} onAdicionar={adicionar} cantoAssistente={loja.assistente_ligada && !pc} lado={lado} />;
        break;
      }
      case "final": conteudo = <PaginaFinal nome={loja.nome} whatsapp={loja.whatsapp} informacoes={loja.informacoes} cartao={cartaoDentroDaFinal(total, desktop, cartao !== null) ? cartao : null} onAbrir={onAbrirRevista} />; break;
    }
    return <Folha rotulo={rotulo} lado={lado}>{conteudo}</Folha>;
  };

  // Celular e tablet (revista.md 2 e 6, Fase 13): setas sobre o meio da foto (no meio da página na capa e na final), que saem
  // quando as informações sobem. Ficam dentro da área da página, que está dentro do motor: um deslizar que começa numa seta
  // também vira, e o clique que fecha o deslizar é engolido. A página atual aparece como "N de T" no cabeçalho.
  const renderMobile = (i: number): ReactNode => {
    const tipo = paginas[i]?.tipo;
    return (
      <div data-area className="[container-type:size] relative mx-3 mt-1 mb-3 h-[calc(100%-1rem)] w-full max-w-[560px] pc:my-6 pc:h-[calc(100%-3rem)]">
        {renderPagina(i, "unica")}
        {montado && !pc ? (
          <>
            <SetaFoto lado="esq" sobreFoto={tipo === "produto"} rolou={rolou} desabilitada={i === 0} onClick={(b) => virarPelaSeta(b, -1)} />
            <SetaFoto lado="dir" sobreFoto={tipo === "produto"} rolou={rolou} desabilitada={i === total - 1} onClick={(b) => virarPelaSeta(b, 1)} />
          </>
        ) : null}
      </div>
    );
  };

  // PC (protótipo da Fase 13): cada página tem até 640px de largura, deixando 92px de cada lado para as setas laterais, e
  // pelo menos 1,2 × a largura (ou 640px) de altura, para quase todas terem a mesma e a de baixo não sobrar na virada; cresce
  // com o conteúdo até a área entre o cabeçalho e o rodapé (só passando disso as informações rolam por dentro). As duas páginas ficam com a altura da maior. A sombra da revista pousada na mesa acompanha
  // o contorno das páginas (drop-shadow), e a capa sozinha à direita faz sombra só dela.
  const renderSpread = (u: number): ReactNode => {
    const s = spreads[u];
    return (
      <div className="mt-2 flex max-h-[calc(100%-16px)] min-h-[min(max(calc(var(--pag-w)*1.2),640px),calc(100%-16px))] w-[calc(var(--pag-w)*2)] self-start drop-shadow-[0_18px_24px_rgb(28_26_23/.16)] [--pag-w:min(calc((100vw-184px)/2),640px)]">
        <div className="min-w-0 flex-1">{s.esq !== null ? renderPagina(s.esq, "esq") : null}</div>
        <div className="min-w-0 flex-1">
          {s.dir !== null ? renderPagina(s.dir, "dir") : s.cartaoProxima ? renderPagina(null, "dir", true) : null}
        </div>
      </div>
    );
  };

  const atualSpread = spreads[unidadeAtual];
  const indicador =
    desktop && atualSpread.esq !== null && atualSpread.dir !== null
      ? `${atualSpread.esq + 1}–${atualSpread.dir + 1} de ${total}`
      : `${(desktop ? (atualSpread.esq ?? atualSpread.dir ?? 0) : paginaAtual) + 1} de ${total}`;
  // Um botão só (o ref devolve o foco ao fechar o chat): no rodapé no PC (mesmo em janela estreita), flutuando na página no celular.
  const botaoChat = (
    <BotaoAssistente
      ref={botaoAssistente}
      oculto={chatAberto}
      convite={convite}
      onAbrir={() => {
        setChatUsado(true);
        setChatAberto(true);
      }}
    />
  );
  const textoAnunciado = anunciada === null ? "" : `Página ${paginaAtual + 1} de ${total}: ${rotuloDaPagina(paginas[paginaAtual], loja.nome, porId)}`;

  return (
    <div data-destaque={loja.cor_destaque} className="flex h-dvh flex-col bg-mesa font-texto text-tinta">
      <Cabecalho
        nome={loja.nome}
        logo={loja.logo_caminho}
        voltar={onVoltar}
        quantidadeSacola={pecas}
        pulso={pulso}
        recente={recente}
        sumarioAberto={sumarioAberto}
        indicador={`${paginaAtual + 1} de ${total}`}
        onSumario={() => setSumarioAberto(true)}
        onSacola={abrir}
      />
      <main ref={principal} className="relative min-h-0 flex-1">
        {montado ? (
          <Transicao
            key={revista.slug} // outra revista: o motor recomeça já na página pedida, sem virar
            indice={unidadeAtual}
            direcao={direcao}
            total={totalUnidades}
            renderUnidade={desktop ? renderSpread : renderMobile}
            desktop={desktop}
            onVirar={virar}
            onConcluir={aoConcluirVirada}
          />
        ) : (
          // Antes de hidratar não se sabe a largura: entrega os dois layouts e o CSS escolhe (sem salto no desktop, nem no JS desligado).
          <>
            <div className="pre-montagem absolute inset-0 flex justify-center lg:hidden">{renderMobile(paginaAtual)}</div>
            <div className="pre-montagem absolute inset-0 hidden justify-center lg:flex">{renderSpread(Math.max(0, spreads.findIndex((s) => s.esq === paginaAtual || s.dir === paginaAtual)))}</div>
          </>
        )}
        {montado && desktop && dicaAtiva ? <DicaPC onFechar={marcarDicaVista} /> : null}
        {/* Celular e tablet (revista.md 2): sem rodapé; as setas ficam na página (renderMobile). A assistente flutua no
            canto: no produto, na linha do Adicionar (alinhada com ele quando há o aviso "Escolha a quantidade" embaixo, o estado
            inicial); na capa, espera enquanto o canto da dica dobra, para não disputar com ele. */}
        {loja.assistente_ligada && !pc ? (
          <div className={`absolute right-7 z-20 transition-[bottom,opacity] duration-300 pc:hidden ${paginas[paginaAtual]?.tipo === "produto" ? "bottom-10" : "bottom-[30px]"} ${cantoVisivel ? "invisible opacity-0" : ""}`}>
            {botaoChat}
          </div>
        ) : null}
        <SetaLateral lado="esq" desabilitada={unidadeAtual === 0} onClick={() => virar(-1)} />
        <SetaLateral lado="dir" desabilitada={unidadeAtual === totalUnidades - 1} destaque={montado && desktop && dicaAtiva} onClick={() => virar(1)} />
      </main>
      <BarraCarrinho />
      <Rodape
        indicador={indicador}
        podeVoltar={unidadeAtual > 0}
        podeAvancar={unidadeAtual < totalUnidades - 1}
        onAnterior={() => virar(-1)}
        onProxima={() => virar(1)}
        abas={revistas.length > 1 ? revistas.map((r) => ({ slug: r.slug, titulo: r.titulo })) : []}
        atual={revista.slug}
        onAba={onAbrirRevista}
        acao={loja.assistente_ligada && pc ? botaoChat : null}
      />
      <div aria-live="polite" className="sr-only">{textoAnunciado}</div>
      <AvisoCarrinho />
      {aberto ? <FolhaCarrinho /> : null}
      {loja.assistente_ligada && chatUsado ? (
        <ChatAssistente
          loja={loja}
          produtos={produtos}
          aberto={chatAberto}
          irParaProduto={irParaProduto}
          onFechar={() => {
            setChatAberto(false);
            requestAnimationFrame(() => botaoAssistente.current?.focus()); // o botão volta a aparecer e recebe o foco
          }}
        />
      ) : null}
      {sumarioAberto ? (
        <Sumario
          paginas={paginas}
          produtos={porId}
          paginaAtual={paginaAtual}
          onEscolher={(p) => irParaUnidade(unidadeDaPagina(p), true)}
          onVerRevistas={onVoltar}
          onFechar={() => setSumarioAberto(false)}
        />
      ) : null}
    </div>
  );
}

// Papel da página: sem canto arredondado e com a sombra da lombada por cima (à esquerda; espelhada na página esquerda do spread).
// Celular e tablet: 3 folhas empilhadas de cada lado (folhas-cel); PC: folhas empilhadas só do lado de fora da página.
function Folha({ children, rotulo, lado }: { children: ReactNode; rotulo: string; lado: "unica" | "esq" | "dir" }) {
  return (
    <section aria-roledescription="página" aria-label={rotulo} data-lado={lado} className={`relative h-full overflow-hidden bg-papel max-lg:folhas-cel ${lado === "esq" ? "lg:folhas-esq" : "lg:folhas-dir"}`}>
      {children}
      <div aria-hidden="true" className={`lombada pointer-events-none absolute inset-0 z-10 ${lado === "esq" ? "-scale-x-100" : ""}`} />
    </section>
  );
}

// Celular e tablet: as setas ficam na área da página ([data-area], contêiner de tamanho). A altura da foto é a mesma do
// [data-moldura]: --foto-cheia, com a mesma conta em CSS de reserva. Ao rolar as informações, saem em 150ms (sem transição com
// movimento reduzido); com foco de teclado, a seta volta a aparecer.
const SAI_AO_ROLAR = "transition-opacity duration-150 motion-reduce:transition-none";
const ESCONDIDO = "opacity-0 pointer-events-none";

// Círculo de papel de 34px numa área de 44px, a 10px da borda da página.
// No produto, no meio da foto (--foto-cheia); na capa e na final, no meio da página. Some na primeira e na última página.
// aria-disabled (e não disabled) nas pontas: a seta continua focável e o foco que chega nela pela virada não cai no body. Some
// da vista e deixa o toque passar, como antes; com foco do teclado aparece esmaecida, para o foco não ficar invisível.
function SetaFoto({ lado, sobreFoto, rolou, desabilitada, onClick }: { lado: "esq" | "dir"; sobreFoto: boolean; rolou: boolean; desabilitada: boolean; onClick: (botao: HTMLButtonElement) => void }) {
  return (
    <button
      type="button"
      aria-label={lado === "esq" ? "Página anterior" : "Próxima página"}
      aria-disabled={desabilitada}
      onClick={(e) => {
        if (!desabilitada) onClick(e.currentTarget);
      }}
      className={`absolute z-20 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-pilula text-tinta aria-disabled:pointer-events-none aria-disabled:opacity-0 aria-disabled:focus-visible:opacity-35 pc:hidden ${SAI_AO_ROLAR} ${rolou ? `${ESCONDIDO} focus-visible:pointer-events-auto focus-visible:opacity-100` : ""} ${sobreFoto ? "top-[calc(var(--foto-cheia,max(0px,min(125cqw,calc(100cqh_-_166px))))_/_2)]" : "top-1/2"} ${lado === "esq" ? "left-2.5" : "right-2.5"}`}
    >
      <span className="flex h-[34px] w-[34px] items-center justify-center rounded-pilula bg-papel/90 shadow-[0_1px_4px_rgb(28_26_23/.25)]">
        {lado === "esq" ? <ChevronLeft size={20} strokeWidth={1.5} aria-hidden="true" /> : <ChevronRight size={20} strokeWidth={1.5} aria-hidden="true" />}
      </span>
    </button>
  );
}

// Só no desktop (hidden lg:flex): setas grandes nas laterais do spread.
// `destaque`: durante a DicaPC, a seta fica acima do fundo escurecido, num círculo claro.
function SetaLateral({ lado, desabilitada, destaque = false, onClick }: { lado: "esq" | "dir"; desabilitada: boolean; destaque?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-hidden="true"
      tabIndex={-1}
      disabled={desabilitada}
      onClick={onClick}
      className={`absolute top-1/2 hidden h-14 w-14 -translate-y-1/2 items-center justify-center rounded-pilula text-tinta disabled:opacity-0 lg:flex ${lado === "esq" ? "left-3" : "right-3"} ${destaque ? "z-40 bg-mesa" : "z-20"}`}
    >
      {lado === "esq" ? <ChevronLeft size={40} strokeWidth={1.5} aria-hidden="true" /> : <ChevronRight size={40} strokeWidth={1.5} aria-hidden="true" />}
    </button>
  );
}
