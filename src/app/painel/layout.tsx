import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { CabecalhoPainel } from "@/components/painel/CabecalhoPainel";
import { NavegacaoPainel } from "@/components/painel/NavegacaoPainel";
import { CORES_DESTAQUE, CORES_MENU, type NomeCor } from "@/lib/cores";
import { criarClienteServidor } from "@/lib/supabase/servidor";

// A navegação só aparece quando a loja já existe; sem loja, vale só o fluxo de criação.
async function Navegacao() {
  await connection();
  const supabase = await criarClienteServidor();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: loja } = await supabase.from("lojas").select("id, nome, slug, status, cor_destaque").eq("dono_id", user.id).maybeSingle();
  if (!loja) return null;
  // A RLS de pedidos_painel (security_invoker) já restringe à loja; o filtro deixa a consulta usar o índice por loja.
  const { count } = await supabase.from("pedidos_painel").select("id", { count: "exact", head: true }).eq("loja_id", loja.id).eq("situacao", "pendente");
  // A moldura do painel é estática; a cor da loja chega por aqui. Presa à moldura: não vaza para a home, a conta ou a administração.
  const nomeCor = loja.cor_destaque in CORES_DESTAQUE ? (loja.cor_destaque as NomeCor) : "caramelo";
  const cor = CORES_DESTAQUE[nomeCor];
  return (
    <>
      <style>{`[data-moldura-painel]{--destaque:${cor.destaque};--sobre-destaque:${cor.sobreDestaque};--menu:${CORES_MENU[nomeCor]}}`}</style>
      <CabecalhoPainel nomeLoja={loja.nome} />
      <NavegacaoPainel pendentes={count ?? 0} nomeLoja={loja.nome} linkRevista={loja.status === "aprovada" ? `/${loja.slug}` : null} />
    </>
  );
}

// Com a navegação presente (data-painel), o conteúdo ganha folga: embaixo no celular, à esquerda no computador.
export default function PainelLayout({ children }: { children: ReactNode }) {
  return (
    <div data-moldura-painel className="group/painel min-h-screen bg-papel has-[nav[data-painel]]:pb-20 has-[nav[data-painel]]:lg:pb-0 has-[nav[data-painel]]:lg:pl-60">
      <Suspense fallback={null}>
        <Navegacao />
      </Suspense>
      {children}
    </div>
  );
}
