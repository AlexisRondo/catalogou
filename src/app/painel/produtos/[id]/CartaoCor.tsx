"use client";

import { ChevronDown } from "lucide-react";
import { useState, useTransition } from "react";
import { Mensagem } from "@/components/painel/Mensagem";
import { PassoEstoque } from "@/components/painel/PassoEstoque";
import { Botao } from "@/components/ui/Botao";
import { Campo } from "@/components/ui/Campo";
import { useConfirmar } from "@/components/ui/DialogoConfirmar";
import { EtiquetaStatus } from "@/components/ui/EtiquetaStatus";
import { resumirCor, selosDaCor, type VarianteResumo } from "@/lib/estoque-resumo";
import { caminhoVersao, urlPublica } from "@/lib/fotos-url";
import { statusPorEstoque } from "@/lib/status";
import { apagarCor, salvarCor, type EstadoCor } from "./acoes";
import { AMOSTRA } from "./BlocoCores";
import { FotosDaCor } from "./FotosDaCor";
import { Recolhivel } from "./Recolhivel";

export type CorDoProduto = {
  id: string; nome: string; hex: string;
  fotos: { id: string; caminho: string; ordem: number }[];
  variantes: VarianteResumo[];
};
/** O que está nos campos de um tamanho: o número como texto, do jeito que foi digitado. */
export type Celula = { estoque: string; volta: boolean };
export type NomeDaCor = { nome: string; hex: string };

const pecas = (n: number) => `${n} ${n === 1 ? "peça" : "peças"}`;

/** Número digitado, ou null se não for um inteiro de 0 a 99999. */
export function lerEstoque(texto: string): number | null {
  return /^\d{1,5}$/.test(texto.trim()) ? Number(texto) : null;
}

export function CartaoCor({ produtoId, lojaId, cor, tamanhos, aberto, salvando, nomeDaCor, editandoNome, celula, onAbrir, onMudarNome, onEditarNome, onMudar, aoResultado }: {
  produtoId: string; lojaId: string; cor: CorDoProduto; tamanhos: string[]; aberto: boolean; salvando: boolean;
  nomeDaCor: NomeDaCor; editandoNome: boolean; onMudarNome: (n: NomeDaCor) => void; onEditarNome: () => void;
  celula: (v: VarianteResumo) => Celula; onAbrir: () => void;
  onMudar: (v: VarianteResumo, parte: Partial<Celula>) => void; aoResultado: (r: EstadoCor) => void;
}) {
  const { nome, hex } = nomeDaCor;
  const [msg, setMsg] = useState<EstadoCor>();
  const [confirmar, dialogo] = useConfirmar();
  const [ocupado, iniciar] = useTransition();

  function executar(fn: () => Promise<EstadoCor>, repassar: boolean) {
    setMsg(undefined);
    iniciar(async () => {
      let r: EstadoCor;
      try {
        r = await fn();
      } catch {
        r = { erro: "Não foi possível concluir. Tente novamente." };
      }
      setMsg(r);
      if (repassar) aoResultado(r);
    });
  }

  async function apagar() {
    const ok = await confirmar({
      titulo: `Apagar a cor ${cor.nome}?`,
      texto: "A cor será apagada com suas fotos e estoque. Isso não pode ser desfeito. Se estiver em um pedido pendente, será preciso tirar do pedido antes de confirmar.",
      rotuloConfirmar: "Sim, apagar cor",
      perigo: true,
    });
    if (ok) executar(() => apagarCor(cor.id), true);
  }

  const linhas = tamanhos.flatMap((t) => {
    const v = cor.variantes.find((x) => x.tamanho === t);
    if (!v) return [];
    const c = celula(v);
    return [{ v, c, n: lerEstoque(c.estoque) }];
  });
  // O resumo acompanha o que está digitado, como a prévia de cada tamanho.
  const resumo = resumirCor(linhas.map(({ v, c, n }) => ({ ...v, estoque: n ?? 0, voltaEmBreve: c.volta })));
  const capa = [...cor.fotos].sort((a, b) => a.ordem - b.ordem || a.id.localeCompare(b.id))[0];

  return (
    <li className="rounded-cartao border border-linha bg-branco tabular-nums">
      <h3>
        <button
          type="button" aria-expanded={aberto} aria-controls={`cor-${cor.id}`} onClick={onAbrir}
          className="flex min-h-14 w-full items-center gap-3 rounded-cartao px-3 py-2.5 text-left lg:px-4"
        >
          {aberto ? null : capa ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={urlPublica(caminhoVersao(capa.caminho, 160))} alt="" width={48} height={60} loading="lazy" className="h-[60px] w-12 shrink-0 rounded-[4px] bg-mesa object-cover object-top" />
          ) : (
            <span className="grid h-[60px] w-12 shrink-0 place-items-center rounded-[4px] bg-mesa p-1 text-center text-xs/[1.2] text-tinta-2">Sem foto</span>
          )}
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-2 font-semibold">
              <span aria-hidden className="h-4 w-4 shrink-0 rounded-pilula shadow-[inset_0_0_0_1px_rgb(28_26_23/.2)]" style={{ backgroundColor: cor.hex }} />
              <span className="min-w-0 break-words">{cor.nome}</span>
            </span>{" "}
            {aberto ? null : (
              <span className="block text-sm text-tinta-2">
                {[...(resumo.esgotada ? [] : [pecas(resumo.pecas)]), ...selosDaCor(resumo)].join(", ")}
              </span>
            )}
          </span>
          <ChevronDown size={20} strokeWidth={1.5} aria-hidden className={`shrink-0 ${aberto ? "rotate-180" : ""}`} />
        </button>
      </h3>

      <Recolhivel id={`cor-${cor.id}`} aberto={aberto}>
        <div className="flex flex-col gap-2 px-3 pb-2 lg:grid lg:px-4 lg:grid-cols-2 lg:items-start lg:gap-x-8">
          <div className="flex flex-col">
            <FotosDaCor produtoId={produtoId} lojaId={lojaId} corId={cor.id} fotos={cor.fotos} aoResultado={aoResultado} />
            <button
              type="button" aria-expanded={editandoNome} aria-controls={`nome-${cor.id}`} onClick={onEditarNome}
              className="inline-flex min-h-11 items-center self-start font-medium underline underline-offset-[3px]"
            >
              Mudar nome ou amostra
            </button>
            <Recolhivel id={`nome-${cor.id}`} aberto={editandoNome}>
              <div className="flex flex-wrap items-end gap-2 pb-2">
                <div className="min-w-40 flex-1">
                  <Campo rotulo="Nome da cor" value={nome} maxLength={30} onChange={(e) => onMudarNome({ nome: e.target.value, hex })} />
                </div>
                <div className="flex flex-col gap-1">
                  <label htmlFor={`hex-${cor.id}`} className="text-sm/[1.4] font-medium text-tinta">Amostra</label>
                  <input id={`hex-${cor.id}`} type="color" value={hex} onChange={(e) => onMudarNome({ nome, hex: e.target.value })} className={AMOSTRA} />
                </div>
                <Botao variante="secundario" disabled={ocupado} onClick={() => executar(() => salvarCor(cor.id, nome, hex), false)}>Salvar cor</Botao>
              </div>
            </Recolhivel>
            <Mensagem msg={msg} />
          </div>

          <div>
            <h4 className="border-b border-linha pb-1 text-[15px]/[1.3] font-semibold">Estoque</h4>
            {linhas.length === 0 ? (
              <p className="py-3 text-sm text-tinta-2">Cadastre os tamanhos e ao menos uma cor para controlar o estoque.</p>
            ) : (
              // Travado só enquanto salva: o número enviado é o número na tela.
              <fieldset disabled={salvando} className="min-w-0">
                <ul>
                  {linhas.map(({ v, c, n }) => (
                    <li key={v.id} className="grid min-h-[60px] grid-cols-[minmax(28px,auto)_minmax(0,1fr)] gap-x-2 border-b border-linha py-2">
                      <span className="flex min-h-[46px] max-w-20 items-center self-start break-words font-semibold">{v.tamanho}</span>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
                        <PassoEstoque
                          valor={c.estoque} onMudar={(estoque) => onMudar(v, { estoque })}
                          rotulo={`Estoque ${cor.nome} ${v.tamanho}`} nomeCurto={`${cor.nome} ${v.tamanho}`}
                        />
                        {n === null ? null : <EtiquetaStatus {...statusPorEstoque(n, c.volta)} />}
                        {n === 0 ? (
                          <div className="basis-full">
                            <label className="inline-flex min-h-11 cursor-pointer items-center gap-2.5 text-[15px]">
                              <span className="relative h-[26px] w-11 shrink-0">
                                <input
                                  type="checkbox" role="switch" aria-label={`Volta em breve ${cor.nome} ${v.tamanho}`} checked={c.volta}
                                  onChange={(e) => onMudar(v, { volta: e.target.checked })}
                                  className="peer absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"
                                />
                                <span aria-hidden className="absolute inset-0 rounded-pilula border border-borda-campo bg-mesa peer-checked:border-menu peer-checked:bg-menu peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-foco" />
                                <span aria-hidden className="absolute left-[3px] top-[3px] h-5 w-5 rounded-pilula border border-borda-campo bg-branco transition-transform duration-150 peer-checked:translate-x-[18px] motion-reduce:transition-none" />
                              </span>
                              Volta em breve
                            </label>
                          </div>
                        ) : null}
                      </div>
                    </li>
                  ))}
                </ul>
              </fieldset>
            )}
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm text-tinta-2">{pecas(resumo.pecas)} nesta cor</span>
              <button type="button" disabled={ocupado} onClick={apagar} className="inline-flex min-h-11 items-center font-medium text-erro underline underline-offset-[3px] disabled:opacity-45">
                {ocupado ? "Aguarde..." : "Apagar cor"}
              </button>
            </div>
          </div>
        </div>
      </Recolhivel>
      {dialogo}
    </li>
  );
}
