"use client";

import { useId } from "react";
import { Botao } from "@/components/ui/Botao";
import { Campo } from "@/components/ui/Campo";
import { CampoWhatsapp } from "@/components/ui/CampoWhatsapp";
import { UFS, type ClientePedido } from "@/lib/pedido";

export type DadosCliente = { nome: string; whatsapp: string; cidade: string; uf: string; observacao: string };
export type ErrosCliente = Partial<Record<keyof ClientePedido, string>>;

// MASTER 5.7: formulário na mesma folha. Nome e WhatsApp obrigatórios; cidade, UF e observação opcionais.
export function FormularioPedido({ valores, erros, erroGeral, enviando, onMudar, onEnviar, onVoltar }: {
  valores: DadosCliente; erros: ErrosCliente; erroGeral: string | null; enviando: boolean;
  onMudar: (campo: keyof DadosCliente, valor: string) => void; onEnviar: () => void; onVoltar: () => void;
}) {
  const idUf = useId();
  const idErroUf = `${idUf}-erro`;
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!enviando) onEnviar();
      }}
      className="flex min-h-0 flex-1 flex-col"
    >
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5 py-3">
        <Campo rotulo="Nome" name="nome" autoComplete="name" required maxLength={80} value={valores.nome} erro={erros.nome} onChange={(e) => onMudar("nome", e.target.value)} />
        <CampoWhatsapp rotulo="WhatsApp" name="whatsapp" required ajuda="Com DDD, ex.: (11) 98888-7777" value={valores.whatsapp} erro={erros.whatsapp} onChange={(v) => onMudar("whatsapp", v)} />
        <div className="grid grid-cols-[1fr_6rem] gap-3">
          <Campo rotulo="Cidade" opcional name="cidade" autoComplete="address-level2" maxLength={60} value={valores.cidade} erro={erros.cidade} onChange={(e) => onMudar("cidade", e.target.value)} />
          <div className="flex flex-col gap-1">
            <label htmlFor={idUf} className="text-sm/[1.4] font-medium text-tinta">UF</label>
            <select
              id={idUf}
              name="uf"
              value={valores.uf}
              aria-describedby={erros.uf ? idErroUf : undefined}
              aria-invalid={erros.uf ? true : undefined}
              onChange={(e) => onMudar("uf", e.target.value)}
              className={`min-h-12 w-full rounded-campo border bg-branco px-3 text-base text-tinta focus:border-tinta ${erros.uf ? "border-erro" : "border-borda-campo"}`}
            >
              <option value="">—</option>
              {UFS.map((u) => <option key={u} value={u}>{u}</option>)}
            </select>
            {erros.uf ? <p id={idErroUf} role="alert" className="text-sm/[1.4] text-erro">{erros.uf}</p> : null}
          </div>
        </div>
        <Campo como="textarea" rotulo="Observação" opcional name="observacao" rows={3} maxLength={500} value={valores.observacao} erro={erros.observacao} onChange={(e) => onMudar("observacao", e.target.value)} />
        {erroGeral ? <p role="alert" className="text-sm/[1.4] text-erro">{erroGeral}</p> : null}
      </div>
      <div className="shrink-0 border-t border-linha px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <Botao type="submit" className="w-full" disabled={enviando}>{enviando ? "Enviando…" : "Enviar pelo WhatsApp"}</Botao>
        <Botao variante="texto" className="mt-1 w-full" onClick={onVoltar} disabled={enviando}>Voltar ao carrinho</Botao>
      </div>
    </form>
  );
}
