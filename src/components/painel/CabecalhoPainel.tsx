import { Store } from "lucide-react";
import Link from "next/link";
import { MarcaPalavra } from "@/components/marca/Marca";

// Só no celular (< 1024px): no computador o logo e o nome da loja ficam na barra lateral.
// A onda desce sobre o respiro do alto da tela: não empurra o conteúdo.
export function CabecalhoPainel({ nomeLoja }: { nomeLoja: string }) {
  return (
    <header className="relative flex h-14 items-center justify-between gap-4 bg-menu px-5 text-branco lg:hidden">
      <Link href="/painel/pedidos" className="inline-flex min-h-11 items-center focus-visible:outline-branco!">
        <MarcaPalavra altura={24} tema="negativo" />
      </Link>
      <span className="flex min-w-0 items-center gap-2 text-[15px] font-medium">
        <Store size={20} strokeWidth={1.5} aria-hidden className="shrink-0" />
        <span className="truncate">{nomeLoja}</span>
      </span>
      <svg aria-hidden viewBox="0 0 390 18" preserveAspectRatio="none" className="pointer-events-none absolute inset-x-0 top-full -mt-px h-[18px] w-full fill-menu">
        <path d="M0 0H390V3C330 -2 290 4 225 10C150 17 70 20 0 11Z" />
      </svg>
    </header>
  );
}
