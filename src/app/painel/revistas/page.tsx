import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { AvisoErro } from "@/components/painel/AvisoErro";
import { TelaPainel } from "@/components/painel/TelaPainel";
import { usuarioELoja } from "../sessao";
import { carregarRevistasPainel } from "./dados";
import { ListaRevistas } from "./ListaRevistas";

async function Conteudo() {
  await connection();
  const { supabase, loja } = await usuarioELoja("/painel/revistas");
  const dados = await carregarRevistasPainel(supabase, loja.id).catch(() => null);
  if (!dados) return <AvisoErro oque="as revistas" />;

  // NEXT_PUBLIC_SITE_URL malformada não derruba a página (cai no endereço relativo), como na tela da loja.
  let site = "";
  try { site = new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "").origin; } catch {}
  return (
    <ListaRevistas
      revistas={dados.revistas} fotos={Object.fromEntries(dados.fotos)}
      site={site} slugLoja={loja.slug} aprovada={loja.status === "aprovada"}
    />
  );
}

export default function Page() {
  return (
    <TelaPainel
      titulo="Revistas"
      acima={
        <Link href="/painel/loja" className="-mb-2 -ml-2 -mt-3 inline-flex min-h-11 items-center gap-1 self-start pr-2 font-medium">
          <ChevronLeft size={24} strokeWidth={1.5} aria-hidden />
          Loja
        </Link>
      }
    >
      <Suspense fallback={<p className="text-sm text-tinta-2">Carregando...</p>}>
        <Conteudo />
      </Suspense>
    </TelaPainel>
  );
}
