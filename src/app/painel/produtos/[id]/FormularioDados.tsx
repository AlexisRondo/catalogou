"use client";

import { Trash2 } from "lucide-react";
import { unstable_rethrow } from "next/navigation";
import { useState, useTransition, type Ref } from "react";
import { Botao } from "@/components/ui/Botao";
import { Campo } from "@/components/ui/Campo";
import { CampoPreco } from "@/components/ui/CampoPreco";
import { useConfirmar } from "@/components/ui/DialogoConfirmar";
import type { Estado } from "../../../(conta)/acoes";
import { apagarProduto } from "./acoes";
import { SeletorGrade } from "./SeletorGrade";

const SELECT = "min-h-12 w-full rounded-campo border border-borda-campo bg-branco px-3 text-base text-tinta focus:border-tinta";

export type DadosDaPeca = {
  id: string;
  nome: string;
  codigo: string;
  categoriaId: string;
  categorias: { id: string; nome: string }[];
  preco: string;
  descricao: string;
  tamanhos: string[];
  destaque: boolean;
};

// Só os campos: quem salva e mostra o resultado é o EditorProduto ("Salvar produto" é o botão de envio deste formulário).
// Sem `action={}`: o React 19 o reiniciaria após a ação e o switch voltaria ao valor antigo.
// `noValidate`: o formulário pode estar recolhido, onde o aviso do navegador não aparece; quem recusa é o servidor.
export function FormularioDados({ ref, ...p }: DadosDaPeca & { ref: Ref<HTMLFormElement>; formId: string; onEnviar: () => void; aoMudar: () => void; aoMudarGrade: () => void }) {
  const [nome, setNome] = useState(p.nome);
  const [codigo, setCodigo] = useState(p.codigo);
  const [categoria, setCategoria] = useState(p.categoriaId);
  const [preco, setPreco] = useState(p.preco);
  const [descricao, setDescricao] = useState(p.descricao);
  const [destaque, setDestaque] = useState(p.destaque);

  return (
    <form ref={ref} id={p.formId} noValidate onSubmit={(e) => { e.preventDefault(); p.onEnviar(); }} onChange={p.aoMudar} className="flex max-w-[480px] flex-col gap-4 pb-4 pt-2">
      <input type="hidden" name="id" value={p.id} />
      <Campo rotulo="Nome" name="nome" required minLength={2} maxLength={80} value={nome} onChange={(e) => setNome(e.target.value)}
        placeholder="Ex.: Conjunto alfaiataria short com regata"
        ajuda="A assistente usa o nome e a descrição para achar a peça. Diga o que ela é por inteiro."
      />
      <Campo
        rotulo="Código do modelo" opcional name="codigo" maxLength={20} autoCapitalize="characters" autoComplete="off"
        value={codigo} onChange={(e) => setCodigo(e.target.value)}
        ajuda="Ex.: CONJ163. Aparece no pedido do WhatsApp para organizar o romaneio. As clientes não veem na revista."
      />
      <div className="flex flex-col gap-1">
        <label htmlFor="categoria_id" className="text-sm/[1.4] font-medium text-tinta">Categoria</label>
        <select id="categoria_id" name="categoria_id" value={categoria} onChange={(e) => setCategoria(e.target.value)} className={SELECT}>
          {p.categorias.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
        </select>
      </div>
      <CampoPreco rotulo="Preço" name="preco" required placeholder="129,90" value={preco} onChange={(e) => setPreco(e.target.value)} />
      <Campo
        como="textarea" rotulo="Descrição" name="descricao" rows={4} maxLength={1000} value={descricao}
        onChange={(e) => setDescricao(e.target.value)}
        placeholder="Ex.: Conjunto de short e regata em alfaiataria, com bolsos e cós alto. Tecido leve, ideal para o calor."
        ajuda={<>Conte o tecido, o caimento e as peças que vêm junto. É daqui que a assistente tira as respostas sobre a peça. {descricao.length}/1000</>}
      />

      <SeletorGrade inicial={p.tamanhos} aoMudar={p.aoMudarGrade} />

      <label className="flex min-h-11 items-center gap-3 text-base">
        <input
          type="checkbox" name="destaque" role="switch" checked={destaque} onChange={(e) => setDestaque(e.target.checked)}
          className="h-6 w-6"
        />
        Destaque
      </label>
    </form>
  );
}

export function BotaoApagar({ id }: { id: string }) {
  const [confirmar, dialogo] = useConfirmar();
  const [msg, setMsg] = useState<Estado>();
  const [ocupado, iniciar] = useTransition();

  async function apagar() {
    setMsg(undefined);
    const ok = await confirmar({
      titulo: "Apagar este produto?",
      texto: "O produto será apagado com suas cores, fotos e estoque. Isso não pode ser desfeito. Se estiver em um pedido pendente, será preciso tirar do pedido antes de confirmar.",
      rotuloConfirmar: "Sim, apagar",
      perigo: true,
    });
    if (!ok) return;
    iniciar(async () => {
      try {
        setMsg(await apagarProduto(id));
      } catch (e) {
        unstable_rethrow(e); // apagou: a ida para a lista chega como exceção, e não é erro
        setMsg({ erro: "Não foi possível concluir. Tente novamente." });
      }
    });
  }

  return (
    <div className="flex flex-col gap-3">
      <Botao variante="perigo" onClick={apagar} disabled={ocupado} className="w-full">
        <Trash2 size={20} strokeWidth={1.5} aria-hidden />
        {ocupado ? "Apagando..." : "Apagar produto"}
      </Botao>
      {msg?.erro ? <p role="alert" className="text-sm text-erro">{msg.erro}</p> : null}
      {dialogo}
    </div>
  );
}
