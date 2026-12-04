import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { classificarCaminho, rotaExigeLogin } from "@/lib/rotas";
import { criarClienteAnonimo } from "@/lib/supabase/anonimo";
import type { Database } from "@/lib/supabase/tipos";

// Com Cache Components a página só envia 404 de verdade se a decisão vier antes do shell; por isso a checagem é aqui.
// Consulta mínima (só o id) pela view pública, sem cache: aprovar/suspender vale na hora.
async function lojaExiste(slug: string): Promise<boolean> {
  const { data, error } = await criarClienteAnonimo().from("vitrine_lojas").select("id").eq("slug", slug).abortSignal(AbortSignal.timeout(1500)).maybeSingle();
  return error !== null || data !== null; // erro ou tempo esgotado: segue para a página (falha aberta), que também responde 404 se faltar
}

export async function proxy(request: NextRequest) {
  const caminho = classificarCaminho(request.nextUrl.pathname);
  if (caminho.tipo === "invalido" || (caminho.tipo === "slug" && !(await lojaExiste(caminho.slug)))) {
    const url = request.nextUrl.clone();
    url.pathname = "/vitrine/inexistente";
    return NextResponse.rewrite(url);
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
          Object.entries(headers ?? {}).forEach(([k, v]) => response.headers.set(k, v));
        },
      },
    },
  );

  // Valida o JWT e renova a sessão quando preciso.
  const { data } = await supabase.auth.getClaims();
  const { pathname } = request.nextUrl;

  if (!data?.claims && rotaExigeLogin(pathname)) {
    const url = request.nextUrl.clone();
    url.pathname = "/entrar";
    url.search = "";
    url.searchParams.set("volta", pathname);
    const redirect = NextResponse.redirect(url);
    response.cookies.getAll().forEach((c) => redirect.cookies.set(c));
    return redirect;
  }

  return response;
}

// Imagens na raiz (ex.: /apple-touch-icon.png) passam pelo proxy: se não são arquivos reais (ARQUIVOS_RAIZ), viram 404.
export const config = {
  matcher: ["/((?!_next/static|_next/image).*)"],
};
