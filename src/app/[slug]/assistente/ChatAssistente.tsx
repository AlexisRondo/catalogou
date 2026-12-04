"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useParams } from "next/navigation";
import { Send, X } from "lucide-react";
import { Botao, classeBotao } from "@/components/ui/Botao";
import { useConfirmar } from "@/components/ui/DialogoConfirmar";
import { indexarVariantes } from "@/lib/carrinho";
import { montarCartao } from "@/lib/ia/cartoes";
import { TEXTOS_AVISO, criarLeitorEventos, type MotivoAviso } from "@/lib/ia/eventos";
import { MAX_FALAS, MAX_TEXTO, chaveTranscricao, ehItemCartao, lerTranscricao, novoUuid, type FalaChat } from "@/lib/ia/transcricao";
import { linkWhatsapp } from "@/lib/pedido";
import type { ProdutoRevista } from "@/lib/vitrine";
import { useCarrinho } from "../carrinho/ProvedorCarrinho";
import type { LojaRevista } from "../Revista";
import { CartaoProdutoChat } from "./CartaoProdutoChat";

const MAX_MENSAGEM = 500;
const CONTADOR_A_PARTIR = 400;
const AVISO_MS = 6000;
const ESPERA_MS = 70_000; // pouco acima do maxDuration da rota: depois disso a conexão travou
const PECA_DESCONHECIDA = "Não consegui adicionar essa peça. Confira na revista.";

type AvisoAcao = { texto: string; desfazer?: () => void };

const ehMotivo = (x: unknown): x is MotivoAviso => typeof x === "string" && Object.hasOwn(TEXTOS_AVISO, x);
const bloqueia = (f: FalaChat) => f.aviso === "limite" || f.aviso === "indisponivel";

// recusa substitui o texto do balão; os outros avisos se somam ao que já chegou.
function comAviso(f: FalaChat, motivo: MotivoAviso): FalaChat {
  const texto = TEXTOS_AVISO[motivo];
  if (motivo === "recusa") return { ...f, texto, aviso: motivo };
  return { ...f, texto: f.texto ? `${f.texto}\n\n${texto}` : texto, aviso: motivo };
}

function lerGuardada(chave: string): string | null {
  try {
    return window.sessionStorage.getItem(chave);
  } catch {
    return null;
  }
}

// MASTER 5.9: folha de 92% (celular, <dialog> modal) ou painel de 400px à direita (desktop, não modal, convive com a revista).
// Fica montado depois da primeira abertura: fechar só fecha o <dialog> (a resposta e o "Desfazer" continuam).
export function ChatAssistente({ loja, produtos, aberto, onFechar, irParaProduto }: {
  loja: LojaRevista;
  produtos: ProdutoRevista[];
  aberto: boolean;
  onFechar: () => void;
  irParaProduto: (produtoId: string, corId: string | null, tamanho: string | null) => void;
}) {
  const { slug } = useParams<{ slug: string }>();
  const { linhas, adicionar, alterar } = useCarrinho();
  const chave = chaveTranscricao(loja.id);
  const [inicial] = useState(() => lerTranscricao(lerGuardada(chave), novoUuid));
  const [conversaId, setConversaId] = useState(inicial.conversaId);
  const [falas, setFalas] = useState<FalaChat[]>(inicial.falas);
  const [campo, setCampo] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<AvisoAcao | null>(null);
  const bloqueado = falas.some(bloqueia); // limite ou indisponível: o campo fica fechado nesta conversa
  const podeNovaConversa = falas.length > 0 && !bloqueado && falas[falas.length - 1]?.aviso !== "rede";
  const [confirmar, dialogoConfirmar] = useConfirmar();
  const indice = useMemo(() => indexarVariantes({ produtos }), [produtos]);

  const dialogo = useRef<HTMLDialogElement | null>(null);
  const campoRef = useRef<HTMLInputElement | null>(null);
  const lista = useRef<HTMLDivElement | null>(null);
  const modal = useRef(false);
  const enviando = useRef(false); // trava síncrona: toque duplo ou Enter repetido antes de o React desabilitar o campo
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (temporizador.current) clearTimeout(temporizador.current);
  }, []);

  useEffect(() => {
    const d = dialogo.current;
    if (!aberto || !d || d.open) return;
    modal.current = !window.matchMedia("(min-width: 1024px)").matches;
    if (modal.current) d.showModal();
    else d.show();
    campoRef.current?.focus();
  }, [aberto]);

  // Transcrição gravada a cada fim de resposta (falha ao gravar: segue sem guardar).
  useEffect(() => {
    if (ocupado) return;
    try {
      const guardar = falas.slice(-MAX_FALAS).map((f) => ({ ...f, texto: f.texto.slice(0, MAX_TEXTO) }));
      window.sessionStorage.setItem(chave, JSON.stringify({ conversaId, falas: guardar }));
    } catch {}
  }, [falas, ocupado, chave, conversaId]);

  useEffect(() => {
    const l = lista.current;
    if (l) l.scrollTop = l.scrollHeight; // só a lista rola (scrollIntoView poderia mexer na página atrás)
  }, [falas, aviso]);

  const fechar = () => dialogo.current?.close();

  async function novaConversa() {
    const ok = await confirmar({
      titulo: "Começar outra conversa?",
      texto: "Esta conversa será apagada. Seu carrinho continua como está.",
      rotuloConfirmar: "Começar outra",
      rotuloCancelar: "Voltar",
    });
    if (!ok) return;
    setConversaId(novoUuid());
    setFalas([]);
    if (temporizador.current) clearTimeout(temporizador.current);
    setAviso(null);
  }

  const mostrarAviso = (a: AvisoAcao) => {
    if (temporizador.current) clearTimeout(temporizador.current);
    setAviso(a);
    temporizador.current = setTimeout(() => setAviso(null), AVISO_MS);
  };

  // Mesmo caminho para o evento `carrinho` e o botão "Adicionar" do cartão.
  const adicionarPeca = (varianteId: string, quantidade: number) => {
    const v = indice.get(varianteId);
    if (!v) return mostrarAviso({ texto: PECA_DESCONHECIDA });
    const r = adicionar({ produto: v.produto, cor: v.cor, variante: v.variante }, quantidade);
    if (!r.ok) return mostrarAviso({ texto: r.motivo });
    mostrarAviso({ texto: `Adicionado: ${v.produto.nome} · ${v.cor.nome} · ${v.variante.tamanho}`, desfazer: () => alterar(varianteId, r.antes) });
  };

  const atualizarUltima = (fn: (f: FalaChat) => FalaChat) =>
    setFalas((fs) => (fs.length ? [...fs.slice(0, -1), fn(fs[fs.length - 1])] : fs));

  // Os eventos só têm o `tipo` conferido pelo leitor: campo faltando ou do tipo errado faz o evento ser ignorado.
  const tratar = (e: Record<string, unknown>) => {
    switch (e.tipo) {
      case "texto":
        if (typeof e.texto === "string") {
          const t = e.texto;
          atualizarUltima((f) => ({ ...f, texto: f.texto + t }));
        }
        break;
      case "produtos":
        if (Array.isArray(e.itens)) {
          const itens = e.itens.filter(ehItemCartao);
          if (itens.length) atualizarUltima((f) => ({ ...f, cartoes: [...(f.cartoes ?? []), ...itens] }));
        }
        break;
      case "carrinho":
        if (typeof e.varianteId === "string") {
          const q = typeof e.quantidade === "number" && Number.isInteger(e.quantidade) && e.quantidade >= 1 ? e.quantidade : 1;
          adicionarPeca(e.varianteId, q);
        }
        break;
      case "aviso":
        if (ehMotivo(e.motivo)) {
          const motivo = e.motivo;
          atualizarUltima((f) => comAviso(f, motivo));
        }
        break;
    }
  };

  async function enviar(ev: FormEvent) {
    ev.preventDefault();
    const mensagem = campo.trim();
    if (!mensagem || enviando.current || bloqueado) return;
    enviando.current = true;
    setOcupado(true);
    setCampo("");
    setFalas((fs) => [...fs, { autor: "cliente", texto: mensagem }, { autor: "assistente", texto: "" }]);
    let terminou = false;
    const corte = new AbortController();
    const prazo = setTimeout(() => corte.abort(), ESPERA_MS);
    try {
      const r = await fetch("/api/assistente", {
        method: "POST",
        signal: corte.signal,
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ slug, conversaId, mensagem, carrinho: linhas.map((l) => ({ varianteId: l.item.varianteId, quantidade: l.item.quantidade })) }),
      });
      if (r.status === 404) {
        // loja desligada ou sem limite: mesmo caminho do evento `aviso indisponivel`, sem ler o corpo
        atualizarUltima((f) => comAviso(f, "indisponivel"));
        terminou = true;
      } else {
        if (r.status !== 200 || !r.body) throw new Error(`assistente: status ${r.status}`);
        const ler = criarLeitorEventos();
        const decodificador = new TextDecoder();
        const leitor = r.body.getReader();
        while (!terminou) {
          const { done, value } = await leitor.read();
          const eventos = ler(done ? `${decodificador.decode()}
` : decodificador.decode(value, { stream: true }));
          for (const e of eventos) {
            if (e.tipo === "fim") {
              terminou = true;
              break;
            }
            tratar(e as Record<string, unknown>);
          }
          if (done) break;
        }
        if (terminou) leitor.cancel().catch(() => {});
      }
    } catch {
      // rede, status ≠ 200 ou corpo ilegível: vira o aviso de erro abaixo
    }
    clearTimeout(prazo);
    if (!terminou) atualizarUltima((f) => comAviso(f, "erro"));
    enviando.current = false;
    setOcupado(false);
    requestAnimationFrame(() => {
      if (dialogo.current?.open) campoRef.current?.focus();
    });
  }

  const desabilitado = ocupado || bloqueado;
  return (
    <dialog
      ref={dialogo}
      aria-labelledby="titulo-assistente"
      onClose={(e) => {
        if (e.target === e.currentTarget) onFechar(); // o onClose do diálogo de confirmação aninhado também sobe até aqui
      }}
      onKeyDown={(e) => {
        if (e.key !== "Escape" || (e.target as HTMLElement).closest("dialog") !== e.currentTarget) return; // Esc dentro do diálogo de confirmação só fecha ele
        e.preventDefault(); // o painel não modal (desktop) não fecha sozinho com Esc
        fechar();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) fechar();
      }}
      className="folha folha-gaveta fixed z-50 m-0 max-h-none w-full max-w-none overflow-hidden rounded-t-folha bg-papel p-0 text-tinta shadow-folha backdrop:bg-[rgb(28_26_23/.4)] inset-x-0 top-auto bottom-0 lg:inset-x-auto lg:top-0 lg:right-0 lg:bottom-0 lg:w-[400px] lg:rounded-none"
    >
      <div className="flex h-[92dvh] flex-col lg:h-dvh">
        <div className="flex shrink-0 items-center justify-between px-5 pt-4 pb-2">
          <h2 id="titulo-assistente" className="font-titulo text-2xl/[1.2] font-semibold">Assistente da {loja.nome}</h2>
          <div className="-mr-3 flex shrink-0 items-center">
            {podeNovaConversa ? (
              <Botao variante="texto" tamanho="compacto" disabled={ocupado} onClick={novaConversa}>Nova conversa</Botao>
            ) : null}
            <button type="button" aria-label="Fechar" onClick={fechar} className="flex h-11 w-11 shrink-0 items-center justify-center">
              <X size={24} strokeWidth={1.5} aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Celular: conversa curta encostada no campo. No alto, ela ficava fora da tela com o teclado aberto. */}
        <div ref={lista} role="log" aria-label="Conversa" aria-busy={ocupado} className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-5 py-3 max-lg:[&>:first-child]:mt-auto">
          <Balao autor="assistente">Oi! Sou a assistente da {loja.nome}. Posso procurar peças, tirar dúvidas sobre a loja e colocar no seu carrinho.</Balao>
          {falas.map((f, i) => {
            const atual = ocupado && i === falas.length - 1;
            const cartoes = (f.cartoes ?? []).flatMap((item) => {
              const c = montarCartao(produtos, item);
              return c ? [{ item, c }] : [];
            });
            if (f.autor === "cliente") return <Balao key={i} autor="cliente">{f.texto}</Balao>;
            if (!f.texto && !cartoes.length && !atual) return null;
            return (
              <div key={i} className="flex flex-col gap-2">
                {f.texto || atual ? (
                  <Balao autor="assistente">
                    {f.texto || <Digitando />}
                    {bloqueia(f) ? (
                      <a href={linkWhatsapp(loja.whatsapp, "")} target="_blank" rel="noopener noreferrer" className={`${classeBotao("secundario", "compacto")} mt-3 flex w-fit`}>
                        Falar no WhatsApp
                      </a>
                    ) : null}
                  </Balao>
                ) : null}
                {cartoes.length ? (
                  <ul className="flex flex-col gap-2">
                    {cartoes.map(({ item, c }, j) => (
                      <CartaoProdutoChat
                        key={`${item.produtoId}-${j}`}
                        cartao={c}
                        onVer={() => {
                          if (modal.current) fechar();
                          irParaProduto(c.produto.id, c.cor.id, c.variante?.tamanho ?? null);
                        }}
                        onAdicionar={() => c.variante && adicionarPeca(c.variante.id, 1)}
                      />
                    ))}
                  </ul>
                ) : null}
              </div>
            );
          })}
        </div>

        <div role="status" className="shrink-0 px-5">
          {aviso ? (
            <div className="mb-2 flex items-center justify-between gap-2 rounded-campo bg-destaque/15 px-3 py-1 text-sm/[1.4] text-tinta">
              <p className="py-2">{aviso.texto}</p>
              {aviso.desfazer ? (
                <Botao
                  variante="texto"
                  tamanho="compacto"
                  className="-mr-2 shrink-0"
                  onClick={() => {
                    aviso.desfazer?.();
                    if (temporizador.current) clearTimeout(temporizador.current);
                    setAviso(null);
                  }}
                >
                  Desfazer
                </Botao>
              ) : null}
            </div>
          ) : null}
        </div>

        <form onSubmit={enviar} className="shrink-0 border-t border-linha px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <div className="flex items-center gap-2">
            <label htmlFor="mensagem-assistente" className="sr-only">Mensagem para a assistente</label>
            <input
              ref={campoRef}
              id="mensagem-assistente"
              type="text"
              autoComplete="off"
              maxLength={MAX_MENSAGEM}
              enterKeyHint="send"
              value={campo}
              disabled={desabilitado}
              onChange={(e) => setCampo(e.target.value)}
              className="h-12 min-w-0 flex-1 rounded-pilula border border-borda-campo bg-branco px-4 text-base text-tinta disabled:opacity-45"
            />
            <button
              type="submit"
              aria-label="Enviar"
              disabled={desabilitado}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-pilula bg-destaque text-sobre-destaque transition-transform duration-150 active:scale-[.98] disabled:opacity-45"
            >
              <Send size={20} strokeWidth={1.5} aria-hidden="true" />
            </button>
          </div>
          {campo.length >= CONTADOR_A_PARTIR ? (
            <p className="mt-1 text-right text-sm/[1.4] tabular-nums text-tinta-3">{campo.length}/{MAX_MENSAGEM}</p>
          ) : null}
        </form>
      </div>
      {dialogoConfirmar}
    </dialog>
  );
}

function Balao({ autor, children }: { autor: FalaChat["autor"]; children: ReactNode }) {
  const cor = autor === "cliente" ? "self-end bg-tinta text-papel" : "self-start border border-linha bg-branco text-tinta";
  return <div className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-[15px]/[1.45] whitespace-pre-line ${cor}`}>{children}</div>;
}

// Três pontos --tinta-3 pulsando enquanto espera o primeiro texto (parados com prefers-reduced-motion).
function Digitando() {
  return (
    <span className="flex h-[1.45em] items-center gap-1">
      <span className="sr-only">Digitando</span>
      {[0, 200, 400].map((atraso) => (
        <span key={atraso} aria-hidden="true" className="h-2 w-2 animate-pulse rounded-full bg-tinta-3 motion-reduce:animate-none" style={{ animationDelay: `${atraso}ms` }} />
      ))}
    </span>
  );
}
