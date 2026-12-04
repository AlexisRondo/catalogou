"use client";

import { useActionState, useRef, useState, type FormEvent } from "react";
import { Botao, type VarianteBotao } from "@/components/ui/Botao";
import { Campo } from "@/components/ui/Campo";
import { useConfirmar, type OpcoesConfirmar } from "@/components/ui/DialogoConfirmar";
import { definirStatus, renomear } from "./acoes";

function BotaoStatus({ id, nome, slug, status, rotulo, variante, confirmacao }: { id: string; nome: string; slug: string; status: string; rotulo: string; variante?: VarianteBotao; confirmacao?: OpcoesConfirmar }) {
  const [estado, enviar, pendente] = useActionState(definirStatus, undefined);
  const form = useRef<HTMLFormElement>(null);
  const [confirmar, dialogo] = useConfirmar();
  // Com confirmação, o botão não envia sozinho: pergunta e só então envia o formulário.
  async function aoClicar() {
    if (confirmacao && (await confirmar(confirmacao))) form.current?.requestSubmit();
  }
  return (
    <form ref={form} action={enviar} className="flex flex-col gap-1">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="nome_esperado" value={nome} />
      <input type="hidden" name="slug_esperado" value={slug} />
      <input type="hidden" name="status" value={status} />
      <Botao tamanho="compacto" type={confirmacao ? "button" : "submit"} onClick={confirmacao ? aoClicar : undefined} variante={variante} disabled={pendente}>{pendente ? "Aguarde..." : rotulo}</Botao>
      {estado?.erro ? <p role="alert" className="text-sm text-erro">{estado.erro}</p> : null}
      {dialogo}
    </form>
  );
}

function Recusar({ id, nome, slug }: { id: string; nome: string; slug: string }) {
  const [aberto, setAberto] = useState(false);
  const [estado, enviar, pendente] = useActionState(definirStatus, undefined);
  const form = useRef<HTMLFormElement>(null);
  const confirmado = useRef(false);
  const [confirmar, dialogo] = useConfirmar();
  if (!aberto) return <Botao tamanho="compacto" variante="secundario" onClick={() => setAberto(true)}>Recusar</Botao>;
  // Enter no motivo também cai aqui: todo envio passa pela confirmação; `confirmado` evita o laço ao reenviar.
  async function aoEnviar(e: FormEvent<HTMLFormElement>) {
    if (confirmado.current) { confirmado.current = false; return; }
    e.preventDefault();
    const ok = await confirmar({ titulo: `Recusar ${nome}?`, texto: "A lojista verá o motivo da recusa.", rotuloConfirmar: "Recusar loja", perigo: true });
    if (ok) { confirmado.current = true; form.current?.requestSubmit(); }
  }
  return (
    <form ref={form} action={enviar} onSubmit={aoEnviar} className="flex w-full max-w-[480px] flex-col gap-3">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="nome_esperado" value={nome} />
      <input type="hidden" name="slug_esperado" value={slug} />
      <input type="hidden" name="status" value="recusada" />
      <Campo rotulo="Motivo da recusa" name="motivo" required maxLength={500} />
      {estado?.erro ? <p role="alert" className="text-sm text-erro">{estado.erro}</p> : null}
      <div className="flex flex-wrap gap-2">
        <Botao tamanho="compacto" type="submit" variante="perigo" disabled={pendente}>{pendente ? "Aguarde..." : "Confirmar recusa"}</Botao>
        <Botao tamanho="compacto" variante="texto" onClick={() => setAberto(false)}>Cancelar</Botao>
      </div>
      {dialogo}
    </form>
  );
}

function Renomear({ id, nome }: { id: string; nome: string }) {
  const [aberto, setAberto] = useState(false);
  const [estado, enviar, pendente] = useActionState(renomear, undefined);
  if (!aberto) return <Botao tamanho="compacto" variante="secundario" onClick={() => setAberto(true)}>Renomear</Botao>;
  return (
    <form action={enviar} className="flex w-full max-w-[480px] flex-col gap-3">
      <input type="hidden" name="id" value={id} />
      <Campo rotulo="Novo nome" name="nome" required maxLength={60} defaultValue={nome} />
      {estado?.erro ? <p role="alert" className="text-sm text-erro">{estado.erro}</p> : null}
      {estado?.ok ? <p role="status" className="text-sm text-ok">{estado.ok}</p> : null}
      <div className="flex flex-wrap gap-2">
        <Botao tamanho="compacto" type="submit" variante="secundario" disabled={pendente}>{pendente ? "Aguarde..." : "Salvar nome"}</Botao>
        <Botao tamanho="compacto" variante="texto" onClick={() => setAberto(false)}>Fechar</Botao>
      </div>
    </form>
  );
}

export function AcoesLoja({ id, nome, slug, status }: { id: string; nome: string; slug: string; status: string }) {
  return (
    <div className="flex flex-wrap items-start gap-2">
      {status === "pendente" || status === "recusada" ? <BotaoStatus id={id} nome={nome} slug={slug} status="aprovada" rotulo="Aprovar" /> : null}
      {status === "pendente" ? <Recusar id={id} nome={nome} slug={slug} /> : null}
      {status === "aprovada" ? (
        <BotaoStatus
          id={id} nome={nome} slug={slug} status="suspensa" rotulo="Suspender" variante="perigo"
          confirmacao={{ titulo: `Suspender ${nome}?`, texto: "A loja deixa de aparecer para as clientes até ser reativada.", rotuloConfirmar: "Suspender loja", perigo: true }}
        />
      ) : null}
      {status === "suspensa" ? <BotaoStatus id={id} nome={nome} slug={slug} status="aprovada" rotulo="Reativar" variante="secundario" /> : null}
      <Renomear id={id} nome={nome} />
    </div>
  );
}
