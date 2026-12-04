import { redirect } from "next/navigation";
import { Suspense } from "react";
import { exigirUsuarioAdmin } from "@/lib/admin";
import { voltaSegura } from "@/lib/admin-verificacao";
import { Moldura } from "../../(conta)/moldura";
import { FormularioMfa } from "./FormularioMfa";

async function Conteudo({ searchParams }: { searchParams: Promise<{ volta?: string | string[] }> }) {
  const { volta } = await searchParams;
  const destino = voltaSegura(typeof volta === "string" ? volta : null);
  const { supabase, aal, recente } = await exigirUsuarioAdmin();
  if (aal === "aal2" && recente) redirect(destino);
  const { data } = await supabase.auth.mfa.listFactors();
  return <FormularioMfa temFator={(data?.totp.length ?? 0) > 0} reverificacao={aal === "aal2"} volta={destino} />;
}

export default function Page({ searchParams }: PageProps<"/admin/mfa">) {
  return (
    <Moldura titulo="Verificação em duas etapas">
      <Suspense fallback={<p className="text-base text-tinta-2">Carregando...</p>}>
        <Conteudo searchParams={searchParams as Promise<{ volta?: string | string[] }>} />
      </Suspense>
    </Moldura>
  );
}
