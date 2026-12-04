import { criarClienteServidor } from "@/lib/supabase/servidor";

export async function POST() {
  const supabase = await criarClienteServidor();
  await supabase.auth.signOut();
  // Relativo: mantém o host atual do navegador.
  return new Response(null, { status: 303, headers: { Location: "/entrar" } });
}
