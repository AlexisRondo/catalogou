"use client";

import { useActionState, useState } from "react";
import { Botao } from "@/components/ui/Botao";
import { Campo } from "@/components/ui/Campo";
import { CampoPreco } from "@/components/ui/CampoPreco";
import { criarProduto } from "../acoes";

const SELECT = "min-h-12 w-full rounded-campo border border-borda-campo bg-branco px-3 text-base text-tinta focus:border-tinta";

export function FormularioNovo({ categorias }: { categorias: { id: string; nome: string }[] }) {
  const [estado, enviar, pendente] = useActionState(criarProduto, undefined);
  const [nome, setNome] = useState("");
  const [categoria, setCategoria] = useState(categorias[0].id);
  const [preco, setPreco] = useState("");

  return (
    <form action={enviar} className="flex max-w-[480px] flex-col gap-4">
      <Campo rotulo="Nome" name="nome" required minLength={2} maxLength={80} value={nome} onChange={(e) => setNome(e.target.value)}
        placeholder="Ex.: Conjunto alfaiataria short com regata"
        ajuda="A assistente usa o nome e a descrição para achar a peça. Diga o que ela é por inteiro."
      />
      <div className="flex flex-col gap-1">
        <label htmlFor="categoria_id" className="text-sm/[1.4] font-medium text-tinta">Categoria</label>
        <select id="categoria_id" name="categoria_id" value={categoria} onChange={(e) => setCategoria(e.target.value)} className={SELECT}>
          {categorias.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
        </select>
      </div>
      <CampoPreco rotulo="Preço" name="preco" required placeholder="129,90" value={preco} onChange={(e) => setPreco(e.target.value)} />
      {estado?.erro ? <p role="alert" className="text-sm text-erro">{estado.erro}</p> : null}
      <Botao type="submit" disabled={pendente} className="w-full">{pendente ? "Aguarde..." : "Criar produto"}</Botao>
      <p className="text-sm text-tinta-2">O produto nasce como rascunho. Depois você adiciona tamanhos, cores e fotos.</p>
    </form>
  );
}
