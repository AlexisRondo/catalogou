"use client";

import { BookOpen, ClipboardList, Ellipsis, Shirt, Store } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { ICONE } from "@/components/marca/caminhos";
import { MarcaPalavra } from "@/components/marca/Marca";

// "cheio": partes do ícone pintadas na aba ativa do celular (o traço interno da prancheta fica claro).
const ITENS = [
  { href: "/painel/pedidos", texto: "Pedidos", Icone: ClipboardList, extras: [] as string[], cheio: "max-lg:[&>:nth-child(2)]:fill-menu max-lg:[&>:nth-child(n+3)]:stroke-papel" },
  { href: "/painel/produtos", texto: "Produtos", Icone: Shirt, extras: ["/painel/categorias"], cheio: "max-lg:fill-menu" },
  { href: "/painel/loja", texto: "Loja", Icone: Store, extras: ["/painel/revistas"], cheio: "max-lg:[&>:nth-child(2)]:fill-menu" },
  { href: "/painel/mais", texto: "Mais", Icone: Ellipsis, extras: [] as string[], cheio: "" },
];

// Só no computador: a areia sobe em curva no pé do menu, com o C da marca apagado por cima. Some em janela baixa, para não passar sob os itens.
function Curva() {
  return (
    <span aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 hidden h-60 overflow-hidden lg:block [@media(max-height:620px)]:hidden">
      <svg viewBox="0 0 240 240" preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
        <path d="M0 128C92 104 176 70 240 0V240H0Z" className="fill-areia" />
        <path d="M0 146C98 122 182 92 240 34V240H0Z" className="fill-papel opacity-45" />
      </svg>
      <svg viewBox={ICONE.viewBox} className="absolute left-5 top-12 h-28 w-28 fill-branco opacity-25"><path d={ICONE.c} /></svg>
    </span>
  );
}

// Celular: barra inferior fixa; ≥1024px: barra lateral de 240px (MASTER 5.12).
// linkRevista = "/<slug>" quando a loja está aprovada; senão null (sem "Ver minha revista").
export function NavegacaoPainel({ pendentes, nomeLoja, linkRevista }: { pendentes: number; nomeLoja: string; linkRevista: string | null }) {
  const caminho = usePathname();
  const router = useRouter();
  // Ao voltar ao painel (outra aba ou outro aplicativo), busca os pedidos que chegaram. O que está digitado nas telas não se perde.
  useEffect(() => {
    const aoVoltar = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    document.addEventListener("visibilitychange", aoVoltar);
    return () => document.removeEventListener("visibilitychange", aoVoltar);
  }, [router]);
  return (
    <nav
      aria-label="Painel"
      data-painel
      className="nav-painel fixed inset-x-0 bottom-0 z-20 border-t border-linha bg-papel pb-[env(safe-area-inset-bottom)] lg:inset-y-0 lg:right-auto lg:w-60 lg:flex lg:flex-col lg:border-t-0 lg:bg-menu lg:px-3 lg:pt-4 lg:pb-4 lg:text-branco"
    >
      <Curva />
      <Link href="/painel/pedidos" className="mb-1 hidden min-h-11 items-center px-3 focus-visible:outline-branco! lg:inline-flex">
        <MarcaPalavra altura={26} tema="negativo" />
      </Link>
      <p className="mb-3 hidden border-b border-branco/25 px-3 pb-4 text-sm text-branco/85 lg:block">
        Loja
        <b className="block text-[15px] font-medium text-branco">{nomeLoja}</b>
      </p>
      <ul className="grid grid-cols-4 lg:flex lg:flex-col lg:gap-1">
        {ITENS.map(({ href, texto, Icone, extras, cheio }) => {
          const ativo = [href, ...extras].some((h) => caminho === h || caminho.startsWith(`${h}/`));
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={ativo ? "page" : undefined}
                className={`relative flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs font-medium lg:min-h-11 lg:flex-row lg:justify-start lg:gap-3 lg:rounded-campo lg:px-3 lg:text-base lg:focus-visible:outline-branco! ${ativo ? "text-tinta lg:bg-areia" : "text-tinta-2 lg:text-branco lg:hover:bg-branco/10"}`}
              >
                {ativo ? <span aria-hidden className="absolute inset-x-6 top-0 h-0.5 bg-menu lg:hidden" /> : null}
                <Icone size={24} strokeWidth={1.5} aria-hidden className={ativo ? `text-menu ${cheio}` : undefined} />
                <span>{texto}</span>
                {href === "/painel/pedidos" && pendentes > 0 ? (
                  <>
                    <span
                      aria-hidden
                      className={`absolute left-1/2 top-1.5 ml-2 min-w-5 rounded-pilula bg-pendente px-1.5 text-center text-xs font-medium leading-5 text-branco lg:static lg:ml-auto ${ativo ? "" : "lg:bg-areia lg:text-tinta"}`}
                    >
                      {pendentes}
                    </span>
                    <span className="sr-only">, {pendentes} pendentes</span>
                  </>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
      {linkRevista ? (
        <a href={linkRevista} target="_blank" rel="noopener" className="mt-auto hidden min-h-11 items-center gap-2 rounded-campo bg-papel px-3 font-medium text-tinta lg:flex">
          <BookOpen size={20} strokeWidth={1.5} aria-hidden />
          Ver minha revista
        </a>
      ) : null}
    </nav>
  );
}
