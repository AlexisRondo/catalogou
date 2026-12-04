"use client";

import { Copy, Link2, Share2 } from "lucide-react";
import { useState } from "react";
import { Botao, classeBotao } from "@/components/ui/Botao";

export function CartaoLink({ link, href }: { link: string; href: string }) {
  const [aviso, setAviso] = useState<{ texto: string; erro: boolean }>();

  async function copiar() {
    // Limpa antes de copiar: um segundo clique volta a ser anunciado pelo leitor de tela.
    setAviso(undefined);
    try {
      await navigator.clipboard.writeText(link);
      setAviso({ texto: "Link copiado", erro: false });
    } catch {
      setAviso({ texto: "Não foi possível copiar. Selecione o endereço acima e copie.", erro: true });
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <h2 className="flex items-center gap-2 text-base/[1.3] font-semibold"><Link2 size={22} strokeWidth={1.5} aria-hidden className="shrink-0 text-menu" />Link da sua revista</h2>
      <a href={href} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center break-all text-base underline">{link.replace(/^https?:\/\//, "")}</a>
      <div className="flex flex-wrap gap-2">
        <Botao variante="secundario" onClick={copiar}><Copy size={20} strokeWidth={1.5} aria-hidden />Copiar link</Botao>
        <a
          href={`https://wa.me/?text=${encodeURIComponent(`Veja meu catálogo: ${link}`)}`}
          target="_blank" rel="noopener noreferrer" className={classeBotao("secundario")}
        >
          <Share2 size={20} strokeWidth={1.5} aria-hidden />Compartilhar no WhatsApp
        </a>
      </div>
      {/* A região fica sempre no DOM (o leitor de tela anuncia o que entra nela); sem aviso, não ocupa espaço. */}
      <p role="status" aria-live="polite" className={`text-sm ${aviso ? (aviso.erro ? "text-erro" : "text-ok") : "-mt-3"}`}>{aviso?.texto}</p>
    </div>
  );
}
