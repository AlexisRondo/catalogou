"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { X } from "lucide-react";
import { Botao } from "@/components/ui/Botao";
import { formatarPreco } from "@/lib/preco";
import { textoMudanca } from "@/lib/pedido";
import { completaAoSoltar } from "@/lib/movimento";
import { enviarPedido } from "../acoes";
import { FormularioPedido, type ErrosCliente } from "./FormularioPedido";
import { LinhaDoCarrinho } from "./ItemCarrinho";
import { PedidoCriado } from "./PedidoCriado";
import { useCarrinho } from "./ProvedorCarrinho";
import { TelaMudancas, type ItemMudanca } from "./TelaMudancas";

type Etapa = "carrinho" | "dados" | "mudancas" | "criado";
const TITULOS: Record<Etapa, string> = { carrinho: "Seu carrinho", dados: "Finalizar pedido", mudancas: "Seu carrinho", criado: "Falta enviar no WhatsApp" };

// MASTER 5.7: folha de 92% (celular) ou gaveta de 420px (desktop). <dialog> modal nativo: foco preso, Esc fecha, foco volta ao botão.
export function FolhaCarrinho() {
  const { lojaId, linhas, pecas, centavos, falta, alterar, remover, aplicarMudancas, recarregar, esvaziar, fechar, clienteSalvo, guardarCliente, chaveParaEnviar, criado: criadoSalvo, guardarCriado } = useCarrinho();
  const dialogo = useRef<HTMLDialogElement | null>(null);
  const titulo = useRef<HTMLHeadingElement | null>(null);
  useEffect(() => {
    if (dialogo.current && !dialogo.current.open) dialogo.current.showModal();
  }, []);

  // Arrastar a alça para baixo fecha a folha (celular). Limiar de distância/velocidade: completaAoSoltar.
  const arraste = useRef<{ y0: number; ultimoY: number; ultimoT: number; vel: number } | null>(null);
  const animacao = useRef<AbortController | null>(null); // ouvinte do transitionend em andamento
  const aoArrastar = (e: React.PointerEvent<HTMLDivElement>) => {
    const a = arraste.current;
    if (!a || !dialogo.current) return;
    const agora = e.timeStamp;
    if (agora > a.ultimoT) a.vel = (e.clientY - a.ultimoY) / (agora - a.ultimoT);
    a.ultimoY = e.clientY;
    a.ultimoT = agora;
    dialogo.current.style.transform = `translateY(${Math.max(0, e.clientY - a.y0)}px)`;
  };
  const aoSoltar = (e: React.PointerEvent<HTMLDivElement>) => {
    const a = arraste.current;
    const d = dialogo.current;
    arraste.current = null;
    if (!a || !d) return;
    const dy = Math.max(0, e.clientY - a.y0);
    const fecha = !enviando && dy >= 10 && completaAoSoltar(dy, d.offsetHeight, a.vel); // toque com tremor (< 10px) nunca fecha
    const reduzir = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduzir || (!fecha && dy === 0)) {
      d.style.transform = "";
      if (fecha) d.close();
      return;
    }
    d.style.transition = "transform var(--m-medio) var(--ease-padrao)";
    d.style.transform = fecha ? "translateY(100%)" : "";
    const ctl = new AbortController();
    animacao.current = ctl;
    d.addEventListener("transitionend", (ev) => {
      if (ev.target !== d || ev.propertyName !== "transform") return; // transições dos filhos (hover, foco) borbulham até aqui
      ctl.abort();
      d.style.transition = "";
      if (fecha) {
        d.close();
        d.style.transform = "";
      }
    }, { signal: ctl.signal });
  };

  const [etapa, setEtapa] = useState<Etapa>(criadoSalvo ? "criado" : "carrinho");
  const [cliente, setCliente] = useState(clienteSalvo);
  useEffect(() => guardarCliente(cliente), [cliente, guardarCliente]);
  const [erros, setErros] = useState<ErrosCliente>({});
  const [erroGeral, setErroGeral] = useState<string | null>(null);
  const [itensMudanca, setItensMudanca] = useState<ItemMudanca[]>([]);
  const [criado, setCriado] = useState(criadoSalvo);
  const [enviando, iniciar] = useTransition();

  const irPara = (e: Etapa) => {
    setEtapa(e);
    requestAnimationFrame(() => titulo.current?.focus());
  };
  const entrarNosDados = () => {
    setErros({});
    setErroGeral(null);
    irPara("dados");
  };

  function enviar() {
    iniciar(async () => {
      setErroGeral(null);
      const disponiveis = linhas.filter((l) => l.max > 0);
      const assinatura = disponiveis.map((l) => `${l.item.varianteId}:${l.item.quantidade}`).join(",");
      const antes = new Map(disponiveis.map((l) => [l.item.varianteId, l]));
      let r;
      try {
        r = await enviarPedido({
          lojaId,
          chave: chaveParaEnviar(assinatura),
          cliente,
          itens: disponiveis.map((l) => ({ varianteId: l.item.varianteId, quantidade: l.item.quantidade, precoCentavos: l.produto.preco_centavos })),
        });
      } catch {
        setErroGeral("Não conseguimos enviar. Confira sua conexão e tente de novo."); // a chave fica: o novo envio é idempotente
        return;
      }
      if (r.ok) {
        esvaziar();
        setCriado({ numero: r.numero, link: r.link });
        guardarCriado({ numero: r.numero, link: r.link });
        irPara("criado");
        window.location.assign(r.link);
      } else if (r.motivo === "mudancas") {
        setItensMudanca(r.mudancas.map((m) => {
          const l = antes.get(m.variante_id);
          const nome = l ? `${l.produto.nome} · ${l.cor.nome} · ${l.variante.tamanho}` : "Uma peça";
          const status = m.tipo === "indisponivel" ? "esgotado" : m.tipo === "quantidade" ? "ultimas" : (l?.variante.status ?? "disponivel");
          return {
            texto: textoMudanca(m, nome, l?.produto.preco_centavos ?? 0),
            foto: l?.cor.fotos[0]?.caminho ?? null,
            status,
            quantidade: m.tipo === "quantidade" ? (m.quantidade ?? null) : (l?.variante.quantidade ?? null),
          } satisfies ItemMudanca;
        }));
        aplicarMudancas(r.mudancas);
        try {
          await recarregar(); // os preços novos entram no carrinho antes de a cliente reenviar
        } catch {} // sem rede: o reenvio volta a esta tela e tenta de novo
        irPara("mudancas");
      } else if (r.motivo === "campos") {
        setErros(r.erros);
        irPara("dados"); // a tela de mudanças não mostra erros de campo
      } else {
        setErroGeral(r.mensagem);
      }
    });
  }

  // Foco ao remover uma linha: vai para a seguinte, a anterior ou o título se o carrinho esvaziar.
  const focoApos = useRef<string | null>(null);
  const removerLinha = (id: string) => {
    const i = linhas.findIndex((l) => l.item.varianteId === id);
    focoApos.current = (linhas[i + 1] ?? linhas[i - 1])?.item.varianteId ?? "";
    remover(id);
  };
  useEffect(() => {
    const alvo = focoApos.current;
    if (alvo === null) return;
    focoApos.current = null;
    const botao = alvo ? dialogo.current?.querySelector<HTMLElement>(`[data-linha="${CSS.escape(alvo)}"] button[aria-label^="Remover"]`) : null;
    (botao ?? titulo.current)?.focus();
  }, [linhas]);

  const vazio = linhas.length === 0;
  const podeEnviar = pecas > 0 && !falta;
  const motivoBloqueio = pecas < 1 ? "Nenhuma peça disponível no carrinho." : falta;
  return (
    <dialog
      ref={dialogo}
      aria-labelledby="titulo-carrinho"
      onClose={(e) => {
        // Enquanto envia, a folha não fecha (o resultado se perderia): Esc e o botão voltar do Android ainda chegam aqui.
        if (enviando) e.currentTarget.showModal();
        else fechar();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && !enviando) e.currentTarget.close();
      }}
      className="folha folha-gaveta m-0 max-h-none w-full max-w-none overflow-hidden rounded-t-folha bg-papel p-0 text-tinta shadow-folha backdrop:bg-[rgb(28_26_23/.4)] inset-x-0 top-auto bottom-0 lg:inset-x-auto lg:top-0 lg:right-0 lg:bottom-0 lg:w-[420px] lg:rounded-none"
    >
      <div className="flex h-[92dvh] flex-col lg:h-dvh">
        <div
          aria-hidden="true"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            arraste.current = { y0: e.clientY, ultimoY: e.clientY, ultimoT: e.timeStamp, vel: 0 };
            animacao.current?.abort(); // pegou a alça durante a animação: cancela o fechamento pendente
            if (dialogo.current) dialogo.current.style.transition = "";
          }}
          onPointerMove={aoArrastar}
          onPointerUp={aoSoltar}
          onPointerCancel={aoSoltar}
          className="flex h-6 shrink-0 touch-none items-end justify-center lg:hidden"
        >
          <div className="h-1 w-10 rounded-pilula bg-linha" />
        </div>
        <div className="flex shrink-0 items-center justify-between px-5 pt-2 pb-1">
          <h2 id="titulo-carrinho" ref={titulo} tabIndex={-1} className="font-titulo text-2xl/[1.2] font-semibold outline-none!">{TITULOS[etapa]}</h2>
          <button type="button" aria-label="Fechar carrinho" disabled={enviando} onClick={() => dialogo.current?.close()} className="-mr-3 flex h-11 w-11 items-center justify-center disabled:opacity-45">
            <X size={24} strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>

        {etapa === "criado" && criado ? (
          <PedidoCriado numero={criado.numero} link={criado.link} onFechar={() => dialogo.current?.close()} />
        ) : etapa === "dados" ? (
          <FormularioPedido
            valores={cliente}
            erros={erros}
            erroGeral={erroGeral}
            enviando={enviando}
            onMudar={(campo, valor) => setCliente((c) => ({ ...c, [campo]: valor }))}
            onEnviar={enviar}
            onVoltar={() => irPara("carrinho")}
          />
        ) : etapa === "mudancas" ? (
          <TelaMudancas
            itens={itensMudanca}
            enviando={enviando}
            erroGeral={erroGeral}
            onRevisar={() => irPara("carrinho")}
            onEnviar={enviar}
          />
        ) : vazio ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 px-5 pb-[max(1rem,env(safe-area-inset-bottom))] text-center">
            <p className="text-base/[1.5] text-tinta-2">Seu carrinho está vazio</p>
            <Botao variante="secundario" onClick={() => dialogo.current?.close()}>Voltar para a revista</Botao>
          </div>
        ) : (
          <>
            <ul className="min-h-0 flex-1 overflow-y-auto px-5">
              {linhas.map((l) => (
                <LinhaDoCarrinho key={l.item.varianteId} linha={l} onAlterar={(q) => alterar(l.item.varianteId, q)} onRemover={() => removerLinha(l.item.varianteId)} />
              ))}
            </ul>
            <div className="shrink-0 border-t border-linha px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
              <div className="flex items-baseline justify-between text-base/[1.5]">
                <p className="text-tinta-2">{pecas} {pecas === 1 ? "peça" : "peças"}</p>
                <p className="text-xl/[1.3] font-semibold tabular-nums">{formatarPreco(centavos)}</p>
              </div>
              {motivoBloqueio ? <p id="envio-motivo" className="mt-1 text-sm/[1.4] text-tinta-2">{motivoBloqueio}</p> : null}
              <Botao className="mt-3 w-full" disabled={!podeEnviar} aria-describedby={motivoBloqueio ? "envio-motivo" : undefined} onClick={entrarNosDados}>Enviar pedido</Botao>
            </div>
          </>
        )}
      </div>
    </dialog>
  );
}
