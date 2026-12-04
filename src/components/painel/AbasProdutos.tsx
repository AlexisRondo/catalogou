import Link from "next/link";

const ABAS = [
  { id: "produtos", href: "/painel/produtos", texto: "Produtos" },
  { id: "categorias", href: "/painel/categorias", texto: "Categorias" },
] as const;

// Abstração justificada por repetição real: as mesmas 2 abas aparecem nas 2 páginas de produtos.
export function AbasProdutos({ ativa }: { ativa: (typeof ABAS)[number]["id"] }) {
  return (
    <nav aria-label="Produtos" className="flex gap-1 border-b border-linha">
      {ABAS.map((a) => (
        <Link
          key={a.id}
          href={a.href}
          aria-current={a.id === ativa ? "page" : undefined}
          className={`-mb-px flex min-h-12 items-center border-b-2 px-3 text-[15px] font-medium ${a.id === ativa ? "border-menu text-tinta" : "border-transparent text-tinta-2"}`}
        >
          {a.texto}
        </Link>
      ))}
    </nav>
  );
}
