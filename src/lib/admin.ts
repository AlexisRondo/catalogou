// Fronteira de segurança: toda página e Server Action de /admin passa por aqui.
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { verificacaoRecente } from "@/lib/admin-verificacao";
import { criarClienteServidor } from "@/lib/supabase/servidor";

export async function exigirUsuarioAdmin() {
  await connection();
  const supabase = await criarClienteServidor();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/entrar?volta=/admin");

  const { data: ehAdmin, error } = await supabase.rpc("minha_conta_e_admin");
  if (error) throw new Error(`Falha ao conferir a conta de admin: ${error.message}`); // falha do banco não é "não encontrada"
  if (!ehAdmin) notFound();

  // O nível e a hora do último TOTP vêm do JWT validado no servidor, nunca de dado do cliente.
  const { data: claims } = await supabase.auth.getClaims();
  const amr = (claims?.claims.amr ?? []).filter((a) => typeof a !== "string");
  const recente = verificacaoRecente(amr, Math.floor(Date.now() / 1000));
  return { supabase, usuario: user, aal: claims?.claims.aal ?? "aal1", recente };
}

/** `volta` é o caminho para onde voltar depois do código; o destino final passa por voltaSegura em /admin/mfa. */
export async function exigirAdmin(volta?: string) {
  const { supabase, usuario, aal, recente } = await exigirUsuarioAdmin();
  if (aal !== "aal2" || !recente) redirect(volta ? `/admin/mfa?volta=${encodeURIComponent(volta)}` : "/admin/mfa");
  return { supabase, usuario };
}
