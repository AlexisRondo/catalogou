"use client";

import { Store } from "lucide-react";
import { useActionState, useState } from "react";
import { Botao } from "@/components/ui/Botao";
import { Campo } from "@/components/ui/Campo";
import { CampoWhatsapp } from "@/components/ui/CampoWhatsapp";
import { sugerirSlug } from "@/lib/loja";
import { criarLoja, reenviarParaAnalise, salvarLoja } from "./acoes";

// Mesma frase na criação e na edição: o endereço muda até a aprovação.
const AJUDA_ENDERECO = "Use letras minúsculas, números e hífen. Dá para mudar até a loja ser aprovada; depois, não muda mais.";

export function FormularioCriarLoja({ dominio }: { dominio: string }) {
  const [estado, enviar, pendente] = useActionState(criarLoja, undefined);
  const [nome, setNome] = useState("");
  const [slug, setSlug] = useState("");
  const [slugEditado, setSlugEditado] = useState(false);
  const [whatsapp, setWhatsapp] = useState("");

  return (
    <form action={enviar} className="flex flex-col gap-4">
      <Campo
        rotulo="Nome da loja" name="nome" required maxLength={60} value={nome}
        onChange={(e) => {
          setNome(e.target.value);
          if (!slugEditado) setSlug(sugerirSlug(e.target.value));
        }}
      />
      <Campo
        rotulo="Endereço da loja" name="slug" required maxLength={40} value={slug}
        onChange={(e) => { setSlug(e.target.value); setSlugEditado(true); }}
        ajuda={`${dominio ? `${dominio}/${slug}. ` : ""}${AJUDA_ENDERECO}`}
      />
      <CampoWhatsapp rotulo="WhatsApp" name="whatsapp" required placeholder="(11) 98888-7777" value={whatsapp} onChange={setWhatsapp} />
      {estado?.erro ? <p role="alert" className="text-sm text-erro">{estado.erro}</p> : null}
      <Botao type="submit" disabled={pendente} className="w-full sm:w-auto sm:self-start">{pendente ? "Aguarde..." : "Criar loja"}</Botao>
    </form>
  );
}

export function FormularioEditarLoja(
  { nome: nomeInicial, slug: slugInicial, whatsapp: whatsappInicial, nomeEditavel, dominio }:
  { nome: string; slug: string; whatsapp: string; nomeEditavel: boolean; dominio: string },
) {
  const [estado, enviar, pendente] = useActionState(salvarLoja, undefined);
  // Campos controlados: um erro não apaga o que foi digitado.
  const [nome, setNome] = useState(nomeInicial);
  const [slug, setSlug] = useState(slugInicial);
  const [whatsapp, setWhatsapp] = useState(whatsappInicial);

  return (
    <form action={enviar} className="flex max-w-[560px] flex-col gap-4">
      <h2 className="flex items-center gap-2 text-base/[1.3] font-semibold"><Store size={22} strokeWidth={1.5} aria-hidden className="shrink-0 text-menu" />Dados da loja</h2>
      <Campo
        rotulo="Nome da loja" name="nome" required maxLength={60} value={nome} onChange={(e) => setNome(e.target.value)}
        disabled={!nomeEditavel} ajuda={nomeEditavel ? undefined : "Para mudar o nome, fale com o suporte."}
      />
      <Campo
        rotulo="Endereço da loja" name="slug" required maxLength={40} value={slug} onChange={(e) => setSlug(e.target.value)}
        disabled={!nomeEditavel}
        ajuda={`${dominio ? `${dominio}/${slug}. ` : ""}${nomeEditavel ? AJUDA_ENDERECO : "Depois da aprovação, o endereço não muda."}`}
      />
      <CampoWhatsapp rotulo="WhatsApp" name="whatsapp" required value={whatsapp} onChange={setWhatsapp} />
      {estado?.erro ? <p role="alert" className="text-sm text-erro">{estado.erro}</p> : null}
      {estado?.ok ? <p role="status" className="text-sm text-ok">{estado.ok}</p> : null}
      <Botao type="submit" variante="secundario" disabled={pendente} className="self-start">{pendente ? "Aguarde..." : "Salvar dados da loja"}</Botao>
    </form>
  );
}

export function BotaoReenviar() {
  const [estado, enviar, pendente] = useActionState(reenviarParaAnalise, undefined);
  return (
    <form action={enviar} className="flex flex-col gap-2">
      {estado?.erro ? <p role="alert" className="text-sm text-erro">{estado.erro}</p> : null}
      <Botao type="submit" variante="secundario" disabled={pendente} className="self-start">{pendente ? "Aguarde..." : "Reenviar para análise"}</Botao>
    </form>
  );
}
