import Link from "next/link";
import { FolhaAviso } from "@/components/FolhaAviso";

export default function NotFound() {
  return (
    <FolhaAviso titulo="Página não encontrada">
      <p>
        <Link href="/" className="inline-flex min-h-11 items-center font-medium text-tinta underline underline-offset-[3px]">Voltar ao início</Link>
      </p>
    </FolhaAviso>
  );
}
