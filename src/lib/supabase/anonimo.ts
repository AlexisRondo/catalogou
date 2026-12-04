// Serviço externo + fronteira: leitura pública isolada da sessão. Sem cookies, para poder rodar dentro de "use cache".
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./tipos";

export function criarClienteAnonimo(): SupabaseClient<Database> {
  return createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
