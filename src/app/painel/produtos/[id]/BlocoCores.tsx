"use client";

import { Plus } from "lucide-react";
import { useRef, useState, useTransition } from "react";
import { flushSync } from "react-dom";
import { Mensagem } from "@/components/painel/Mensagem";
import { Botao, classeBotao } from "@/components/ui/Botao";
import { Campo } from "@/components/ui/Campo";
import { adicionarCor, type EstadoCor } from "./acoes";

export const AMOSTRA = "h-12 w-14 rounded-campo border border-borda-campo bg-branco p-1";
const PRETO = "#000000";

// O nome fica no EditorProduto, que avisa quando ele foi digitado e não foi salvo.
export function FormNovaCor({ produtoId, primeira, nome, onMudarNome }: { produtoId: string; primeira: boolean; nome: string; onMudarNome: (nome: string) => void }) {
  const [aberto, setAberto] = useState(false);
  const [hex, setHex] = useState(PRETO);
  const [msg, setMsg] = useState<EstadoCor>();
  const [ocupado, iniciar] = useTransition();
  const abrir = useRef<HTMLButtonElement>(null);

  // O botão tocado sai da tela: o foco volta para o que abriu os campos.
  function fechar() {
    flushSync(() => {
      setAberto(false);
      setHex(PRETO);
      onMudarNome("");
    });
    abrir.current?.focus({ preventScroll: true });
  }

  function salvar(e: React.FormEvent) {
    e.preventDefault();
    setMsg(undefined);
    iniciar(async () => {
      let r: EstadoCor;
      try {
        r = await adicionarCor(produtoId, nome, hex);
      } catch {
        r = { erro: "Não foi possível concluir. Tente novamente." };
      }
      setMsg(r);
      if (r?.ok) fechar();
    });
  }

  return (
    <div className="flex flex-col gap-3">
      {aberto ? (
        <form onSubmit={salvar} aria-labelledby={`nova-cor-${produtoId}`} className="-mx-2 flex flex-col gap-3 rounded-campo border border-linha bg-branco p-3 lg:mx-0 lg:p-4">
          <h3 id={`nova-cor-${produtoId}`} className="font-semibold">Nova cor</h3>
          <div className="flex items-end gap-2">
            <div className="min-w-0 flex-1">
              <Campo rotulo="Nome da cor" value={nome} required autoFocus maxLength={30} placeholder="Ex.: Preto" onChange={(e) => onMudarNome(e.target.value)} />
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor={`nova-amostra-${produtoId}`} className="text-sm/[1.4] font-medium text-tinta">Amostra</label>
              <input id={`nova-amostra-${produtoId}`} type="color" value={hex} onChange={(e) => setHex(e.target.value)} className={AMOSTRA} />
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Botao variante="texto" disabled={ocupado} onClick={() => { setMsg(undefined); fechar(); }}>Cancelar</Botao>
            <Botao type="submit" variante="secundario" disabled={ocupado} className="flex-1">{ocupado ? "Aguarde..." : "Salvar cor"}</Botao>
          </div>
        </form>
      ) : (
        <button ref={abrir} type="button" onClick={() => { setMsg(undefined); setAberto(true); }} className={`${classeBotao("secundario")} w-full`}>
          <Plus size={20} strokeWidth={1.5} aria-hidden />
          {primeira ? "Adicionar cor" : "Adicionar outra cor"}
        </button>
      )}
      <Mensagem msg={msg} />
    </div>
  );
}
