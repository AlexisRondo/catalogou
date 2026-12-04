"use client";

// Estado do carrinho da cliente. Fronteira de entrada: o localStorage (carrinho:<lojaId>) é lido só no cliente, por
// useSyncExternalStore (servidor e hidratação veem "vazio", sem diferença de HTML), passa por lerCarrinho e é
// reconciliado com os dados atuais da revista. Outras abas avisam pelo evento `storage`.
import {
  createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore,
  type ReactNode,
} from "react";
import {
  carrinho, chaveCarrinho, chaveDoEnvio, faltaParaMinimo, indexarVariantes, lerCarrinho, lerPedidoCriado, motivoNaoAdicionou, reconciliar, totais,
  type AcaoCarrinho, type DadosCarrinho, type ItemCarrinho, type PedidoCriado, type VarianteIndexada,
} from "@/lib/carrinho";
import { novoUuid } from "@/lib/ia/transcricao";
import type { Mudanca } from "@/lib/pedido";
import type { ItemParaAdicionar } from "../paginas/PaginaProduto";
import type { DadosCliente } from "./FormularioPedido";

export type LinhaCarrinho = VarianteIndexada & { item: ItemCarrinho; esgotado: boolean };
export type ResultadoAdicionar = { ok: true; antes: number } | { ok: false; motivo: string };

const AVISO_GRAVACAO = "Não conseguimos salvar seu carrinho neste aparelho. Verifique se o navegador permite salvar dados (o modo anônimo pode bloquear).";

type Valor = {
  lojaId: string;
  linhas: LinhaCarrinho[];
  pecas: number;
  centavos: number;
  falta: string | null;
  avisos: string[];
  dispensarAvisos: () => void;
  adicionar: (item: ItemParaAdicionar, quantidade?: number, anuncio?: string) => ResultadoAdicionar;
  alterar: (varianteId: string, quantidade: number) => void;
  remover: (varianteId: string) => void;
  aplicarMudancas: (mudancas: Mudanca[]) => void; // indisponível remove, quantidade ajusta; preço não muda o carrinho (vem de recarregar)
  recarregar: () => Promise<void>; // traz os produtos atuais da loja (preço e status) para a vitrine, sem trocar de página
  esvaziar: () => void; // depois do pedido criado: zera também o formulário e a chave do envio
  criado: PedidoCriado | null; // falta enviar no WhatsApp: a folha reabre nele se a página recarregar, até a cliente fechar
  guardarCriado: (p: PedidoCriado) => void;
  aberto: boolean;
  abrir: () => void;
  fechar: () => void;
  pulso: number; // sobe a cada peça adicionada: o contador da sacola pulsa
  recente: string | null; // "Adicionado" por 3 s junto da sacola (desktop)
  anuncio: string; // região aria-live
  // A folha desmonta ao fechar: o formulário fica aqui enquanto a página estiver aberta.
  // Ref (não estado) para que digitar no formulário não renderize a revista inteira.
  clienteSalvo: () => DadosCliente;
  guardarCliente: (c: DadosCliente) => void;
  chaveParaEnviar: (assinatura: string) => string; // idempotência: a mesma até o carrinho mudar, o pedido ser criado ou passar uma hora
};

const CLIENTE_VAZIO: DadosCliente = { nome: "", whatsapp: "", cidade: "", uf: "", observacao: "" };

const Contexto = createContext<Valor | null>(null);
export function useCarrinho(): Valor {
  const v = useContext(Contexto);
  if (!v) throw new Error("useCarrinho fora do ProvedorCarrinho");
  return v;
}

const EVENTO = "carrinho:mudou";
const assinar = (cb: () => void) => {
  window.addEventListener("storage", cb);
  window.addEventListener(EVENTO, cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener(EVENTO, cb);
  };
};

// Os avisos de reconciliação ficam no sessionStorage (como o carrinho, em useSyncExternalStore): valem até a cliente dispensar,
// mesmo que a árvore seja hidratada de novo. Entrada de usuária: só textos curtos, no máximo 5.
const lerTextos = (texto: string | null): string[] => {
  try {
    const x: unknown = texto ? JSON.parse(texto) : [];
    return Array.isArray(x) ? x.filter((t): t is string => typeof t === "string" && t.length <= 200).slice(0, 5) : [];
  } catch {
    return [];
  }
};

export function ProvedorCarrinho({ lojaId, dados, recarregar, children }: { lojaId: string; dados: DadosCarrinho; recarregar: () => Promise<void>; children: ReactNode }) {
  const chave = chaveCarrinho(lojaId);
  const ler = useCallback(() => {
    try {
      return window.localStorage.getItem(chave);
    } catch {
      return null;
    }
  }, [chave]);
  const bruto = useSyncExternalStore(assinar, ler, () => null);

  const indice = useMemo(() => indexarVariantes(dados), [dados]);
  const limites = useCallback((id: string) => indice.get(id)?.max ?? 0, [indice]);
  const [falhaGravar, setFalhaGravar] = useState(false);
  const jaAvisouGravar = useRef(false); // o aviso aparece uma vez por sessão, mesmo depois de dispensado
  const gravar = useCallback((itens: ItemCarrinho[]) => {
    try {
      if (itens.length) window.localStorage.setItem(chave, JSON.stringify(itens));
      else window.localStorage.removeItem(chave);
    } catch {
      if (!jaAvisouGravar.current) {
        jaAvisouGravar.current = true;
        setFalhaGravar(true);
      }
    }
    window.dispatchEvent(new Event(EVENTO));
  }, [chave]);

  const reconciliado = useMemo(() => reconciliar(lerCarrinho(bruto), dados), [bruto, dados]);
  const { itens } = reconciliado;

  // Variante removida ou quantidade acima do máximo: guarda o aviso, grava o carrinho já corrigido.
  // Antes de remover, confere uma vez os produtos atuais: numa aba antiga, a peça pode ter sido publicada depois.
  const conferido = useRef<string | null>(null);
  const chaveAviso = `carrinho-aviso:${lojaId}`;
  const lerAviso = useCallback(() => {
    try {
      return window.sessionStorage.getItem(chaveAviso);
    } catch {
      return null;
    }
  }, [chaveAviso]);
  const avisoBruto = useSyncExternalStore(assinar, lerAviso, () => null);
  const avisos = useMemo(() => lerTextos(avisoBruto), [avisoBruto]);
  useEffect(() => {
    if (!reconciliado.avisos.length) return;
    if (reconciliado.avisos.some((a) => a.tipo === "removido") && conferido.current !== bruto) {
      conferido.current = bruto;
      recarregar().catch(() => {}); // sem rede, nada é removido; os produtos novos rodam este efeito de novo
      return;
    }
    try {
      window.sessionStorage.setItem(chaveAviso, JSON.stringify(reconciliado.avisos.map((a) => a.texto)));
    } catch {}
    gravar(reconciliado.itens);
  }, [reconciliado, gravar, chaveAviso, bruto, recarregar]);

  const linhas = useMemo<LinhaCarrinho[]>(
    () => itens.flatMap((item) => {
      const v = indice.get(item.varianteId);
      return v ? [{ ...v, item, esgotado: v.max < 1 }] : [];
    }),
    [itens, indice],
  );
  const { pecas, centavos } = useMemo(() => totais(itens, dados), [itens, dados]);
  const falta = faltaParaMinimo({ pecas, centavos }, dados.loja);

  const [aberto, setAberto] = useState(false);
  // No sessionStorage: o link leva os dados da cliente, então some junto com a aba.
  const chaveCriado = `pedido-criado:${lojaId}`;
  const lerCriado = useCallback(() => {
    try {
      const texto = window.sessionStorage.getItem(chaveCriado);
      return lerPedidoCriado(texto, Date.now()) ? texto : null;
    } catch {
      return null;
    }
  }, [chaveCriado]);
  const criadoBruto = useSyncExternalStore(assinar, lerCriado, () => null);
  const criado = useMemo(() => (criadoBruto ? (JSON.parse(criadoBruto) as PedidoCriado) : null), [criadoBruto]);
  const [pulso, setPulso] = useState(0);
  const [recente, setRecente] = useState<string | null>(null);
  const [anuncio, setAnuncio] = useState("");
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cliente = useRef<DadosCliente>(CLIENTE_VAZIO);
  // No localStorage, junto do carrinho: recarregar a página não pode duplicar o pedido. A ref cobre o navegador que não grava.
  const chaveEnvio = `carrinho-envio:${lojaId}`;
  const envio = useRef<string | null>(null);
  useEffect(() => () => {
    if (temporizador.current) clearTimeout(temporizador.current);
  }, []);

  // Sempre parte do que está gravado agora (outra aba pode ter mexido), já reconciliado.
  const atual = () => reconciliar(lerCarrinho(ler()), dados).itens;
  const aplicar = (acao: AcaoCarrinho) => gravar(carrinho(atual(), acao, limites));

  const adicionar = (novo: ItemParaAdicionar, quantidade?: number, anuncio?: string): ResultadoAdicionar => {
    const { produto, cor, variante } = novo;
    const base = atual();
    const depois = carrinho(base, { tipo: "adicionar", varianteId: variante.id, produtoId: produto.id, corId: cor.id, quantidade }, limites);
    const qtd = (l: ItemCarrinho[]) => l.find((i) => i.varianteId === variante.id)?.quantidade ?? 0;
    if (qtd(depois) <= qtd(base)) {
      return { ok: false, motivo: motivoNaoAdicionou(base, variante.id, limites(variante.id)) };
    }
    gravar(depois);
    const nome = `${produto.nome} · ${cor.nome} · ${variante.tamanho}`;
    setPulso((p) => p + 1);
    setAnuncio(anuncio ?? `Adicionado: ${nome}`);
    setRecente("Adicionado");
    if (temporizador.current) clearTimeout(temporizador.current);
    temporizador.current = setTimeout(() => setRecente(null), 3000);
    return { ok: true, antes: qtd(base) };
  };

  const valor: Valor = {
    lojaId, linhas, pecas, centavos, falta,
    avisos: falhaGravar ? [...avisos, AVISO_GRAVACAO] : avisos,
    dispensarAvisos: () => {
      setFalhaGravar(false);
      try {
        window.sessionStorage.removeItem(chaveAviso);
      } catch {}
      window.dispatchEvent(new Event(EVENTO));
    },
    adicionar,
    alterar: (varianteId, quantidade) => aplicar({ tipo: "alterar", varianteId, quantidade }),
    remover: (varianteId) => aplicar({ tipo: "remover", varianteId }),
    aplicarMudancas: (mudancas) => {
      let depois = atual();
      for (const m of mudancas) {
        if (m.tipo === "indisponivel") depois = carrinho(depois, { tipo: "remover", varianteId: m.variante_id }, limites);
        else if (m.tipo === "quantidade") depois = carrinho(depois, { tipo: "alterar", varianteId: m.variante_id, quantidade: m.quantidade ?? 0 }, limites);
      }
      gravar(depois);
    },
    recarregar,
    esvaziar: () => {
      aplicar({ tipo: "limpar" });
      cliente.current = CLIENTE_VAZIO;
      envio.current = null;
      try {
        window.localStorage.removeItem(chaveEnvio);
      } catch {}
    },
    criado,
    guardarCriado: (p) => {
      try {
        window.sessionStorage.setItem(chaveCriado, JSON.stringify({ ...p, em: Date.now() }));
      } catch {}
      window.dispatchEvent(new Event(EVENTO));
    },
    aberto: aberto || criado !== null,
    abrir: () => setAberto(true),
    fechar: () => {
      setAberto(false);
      try {
        window.sessionStorage.removeItem(chaveCriado);
      } catch {}
      window.dispatchEvent(new Event(EVENTO));
    },
    pulso, recente, anuncio,
    clienteSalvo: () => cliente.current,
    guardarCliente: (c) => {
      cliente.current = c;
    },
    chaveParaEnviar: (assinatura) => {
      try {
        envio.current = window.localStorage.getItem(chaveEnvio) ?? envio.current;
      } catch {}
      const guardada = chaveDoEnvio(envio.current, assinatura, Date.now());
      if (guardada) return guardada;
      const chave = novoUuid();
      envio.current = JSON.stringify({ chave, assinatura, em: Date.now() });
      try {
        window.localStorage.setItem(chaveEnvio, envio.current);
      } catch {}
      return chave;
    },
  };
  return (
    <Contexto value={valor}>
      {children}
      <div aria-live="polite" className="sr-only">{anuncio}</div>
    </Contexto>
  );
}
