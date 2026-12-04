import { redirect } from "next/navigation";
import { criarClienteServidor } from "@/lib/supabase/servidor";

// Fronteira de segurança (autorização): único ponto que resolve a loja da sessão no servidor; nunca de um valor enviado pelo navegador.
export async function usuarioELoja(volta: string) {
  const supabase = await criarClienteServidor();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect(`/entrar?volta=${volta}`);
  const { data: loja, error } = await supabase.from("lojas").select("id, nome, slug, logo_caminho, status").eq("dono_id", user.id).maybeSingle();
  // Falha de leitura não é "sem loja": lança (a tela mostra o aviso de erro; as ações respondem "Não foi possível concluir").
  if (error) throw new Error("Não foi possível carregar a loja.");
  if (!loja) redirect("/painel");
  return { supabase, loja };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function idValido(id: unknown): id is string {
  return typeof id === "string" && UUID.test(id);
}
