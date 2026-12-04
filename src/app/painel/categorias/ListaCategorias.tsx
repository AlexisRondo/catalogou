"use client";

import { ArrowDown, ArrowUp } from "lucide-react";
import { useState, useTransition } from "react";
import { Mensagem } from "@/components/painel/Mensagem";
import { Botao } from "@/components/ui/Botao";
import { Campo } from "@/components/ui/Campo";
import type { Estado } from "../../(conta)/acoes";
import { apagarCategoria, criarCategoria, moverCategoria, renomearCategoria } from "./acoes";

const SETA = "inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-campo border border-borda-campo text-tinta disabled:opacity-40";
const GENERICO = "Não foi possível concluir. Tente novamente.";

type Categoria = { id: string; nome: string };

function NovaCategoria() {
  const [nome, setNome] = useState("");
  const [msg, setMsg] = useState<Estado>();
  const [ocupado, iniciar] = useTransition();

  function enviar(e: React.FormEvent) {
    e.preventDefault();
    setMsg(undefined);
    iniciar(async () => {
      try {
        const r = await criarCategoria(nome);
        setMsg(r);
        if (r?.ok) setNome("");
      } catch {
        setMsg({ erro: GENERICO });
      }
    });
  }

  return (
    <form onSubmit={enviar} className="flex max-w-[480px] flex-col gap-3">
      <Campo rotulo="Nova categoria" value={nome} onChange={(e) => setNome(e.target.value)} maxLength={40} placeholder="Vestidos" />
      <Botao type="submit" disabled={ocupado}>{ocupado ? "Aguarde..." : "Criar categoria"}</Botao>
      <Mensagem msg={msg} />
    </form>
  );
}

function Item({ categoria, primeira, ultima }: { categoria: Categoria; primeira: boolean; ultima: boolean }) {
  const [nome, setNome] = useState(categoria.nome);
  const [msg, setMsg] = useState<Estado>();
  const [ocupado, iniciar] = useTransition();

  function executar(acao: () => Promise<Estado>) {
    setMsg(undefined);
    iniciar(async () => {
      try {
        setMsg(await acao());
      } catch {
        setMsg({ erro: GENERICO });
      }
    });
  }

  return (
    <li className="flex flex-col gap-2 border-b border-linha py-3.5">
      <form
        onSubmit={(e) => { e.preventDefault(); executar(() => renomearCategoria(categoria.id, nome)); }}
        className="flex gap-2"
      >
        <input
          aria-label={`Nome da categoria ${categoria.nome}`} value={nome} onChange={(e) => setNome(e.target.value)}
          maxLength={40} className="min-h-12 min-w-0 flex-1 rounded-campo border border-borda-campo bg-branco px-3 text-base text-tinta focus:border-tinta"
        />
        <Botao type="submit" variante="secundario" disabled={ocupado}>Salvar</Botao>
      </form>
      <div className="flex gap-2">
        <button
          type="button" aria-label={`Subir ${categoria.nome}`} disabled={ocupado || primeira}
          onClick={() => executar(() => moverCategoria(categoria.id, "cima"))} className={SETA}
        ><ArrowUp size={20} strokeWidth={1.5} aria-hidden /></button>
        <button
          type="button" aria-label={`Descer ${categoria.nome}`} disabled={ocupado || ultima}
          onClick={() => executar(() => moverCategoria(categoria.id, "baixo"))} className={SETA}
        ><ArrowDown size={20} strokeWidth={1.5} aria-hidden /></button>
        <Botao
          variante="perigo" aria-label={`Apagar ${categoria.nome}`} disabled={ocupado}
          onClick={() => executar(() => apagarCategoria(categoria.id))} tamanho="compacto" className="ml-auto"
        >Apagar</Botao>
      </div>
      <Mensagem msg={msg} />
    </li>
  );
}

export function ListaCategorias({ categorias }: { categorias: Categoria[] }) {
  return (
    <div className="flex flex-col gap-4">
      {categorias.length === 0 ? <p className="text-base text-tinta-2">Nenhuma categoria ainda</p> : null}
      <NovaCategoria />
      {categorias.length > 0 ? (
        <section className="flex flex-col gap-1">
          <h2 className="text-base/[1.3] font-semibold">Suas categorias</h2>
          <p className="mb-2 text-sm text-tinta-2">Cada categoria com peças vira uma revista, nesta ordem.</p>
          <ul className="border-t border-linha">
            {categorias.map((c, i) => (
              <Item key={c.id} categoria={c} primeira={i === 0} ultima={i === categorias.length - 1} />
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
