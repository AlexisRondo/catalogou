import { BookOpen, ChevronRight, CircleHelp, ExternalLink, LogOut, Settings } from "lucide-react";
import { connection } from "next/server";
import { Suspense } from "react";
import { TelaPainel } from "@/components/painel/TelaPainel";
import { usuarioELoja } from "../sessao";

const LINHA = "flex min-h-14 w-full items-center gap-3 text-left";
const SETA = "ml-auto shrink-0 text-tinta-2";
const ICONE = { size: 22, strokeWidth: 1.5, "aria-hidden": true, className: "shrink-0 text-menu" } as const;

async function Conteudo() {
  await connection();
  const { supabase, loja } = await usuarioELoja("/painel/mais");
  const { data: ehAdmin } = await supabase.rpc("minha_conta_e_admin");
  return (
    <ul className="rounded-cartao border border-linha bg-branco px-4 lg:max-w-xl [&>li+li]:border-t [&>li]:border-linha">
      <li>
        {loja.status === "aprovada" ? (
          <a href={`/${loja.slug}`} target="_blank" rel="noopener noreferrer" className={LINHA}>
            <BookOpen {...ICONE} />
            Ver minha revista
            <ExternalLink size={20} strokeWidth={1.5} role="img" aria-label="abre em outra aba" className={SETA} />
          </a>
        ) : (
          <p className={`${LINHA} text-tinta-2`}>Sua revista fica no ar depois da aprovação</p>
        )}
      </li>
      <li>
        <details className="group">
          <summary className={`${LINHA} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}>
            <CircleHelp {...ICONE} />
            Como funcionam os pedidos
            <ChevronRight size={20} strokeWidth={1.5} aria-hidden className={`${SETA} transition-transform duration-150 group-open:rotate-90 motion-reduce:transition-none`} />
          </summary>
          <ul className="list-disc space-y-2 pb-4 pl-5 text-tinta-2">
            <li>O pedido da cliente chega como pendente.</li>
            <li>Ele expira em 36 horas se você não confirmar no painel.</li>
            <li>Ao confirmar, o estoque é descontado.</li>
            <li>Você pode reativar um pedido expirado por mais 36 horas.</li>
          </ul>
        </details>
      </li>
      {/* Navegação completa: a porta da admin sempre roda no servidor. */}
      {ehAdmin === true ? (
        <li>
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a href="/admin" className={LINHA}>
            <Settings {...ICONE} />
            Administração
            <ChevronRight size={20} strokeWidth={1.5} aria-hidden className={SETA} />
          </a>
        </li>
      ) : null}
      <li>
        <form action="/sair" method="post">
          <button type="submit" className={LINHA}><LogOut {...ICONE} />Sair</button>
        </form>
      </li>
    </ul>
  );
}

export default function Page() {
  return (
    <TelaPainel titulo="Mais">
      <Suspense fallback={<p className="text-sm text-tinta-2">Carregando...</p>}>
        <Conteudo />
      </Suspense>
    </TelaPainel>
  );
}
