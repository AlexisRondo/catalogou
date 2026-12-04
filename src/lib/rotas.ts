// Rotas que só abrem com login (usadas pelo proxy).
export function rotaExigeLogin(pathname: string): boolean {
  return /^\/(painel|admin)(\/|$)/.test(pathname);
}

// Pastas de primeiro nível de src/app que têm página própria: nunca são endereço de loja (o teste confere com o disco).
export const ROTAS_FIXAS = ["admin", "api", "auth", "cadastro", "entrar", "painel", "sair", "senha"];

// Arquivos reais na raiz (src/app e public) que podem ser pedidos como /arquivo.ext. O teste confere com o disco: arquivo novo exige entrar aqui.
export const ARQUIVOS_RAIZ = ["robots.txt", "icon.svg", "apple-icon"];

export function slugValido(slug: string): boolean {
  return /^[a-z0-9-]{3,}$/.test(slug);
}

function revistaValida(revista: string): boolean {
  return /^[a-z0-9]+(-[a-z0-9]+)*$/.test(revista);
}

// Classifica um caminho de um ou dois segmentos: fora da revista (rota fixa, arquivo real, três ou mais segmentos),
// endereço fora do formato (404 direto, sem banco; inclui "arquivos" com ponto que não existem) ou /<slug> e /<slug>/<revista> candidatos a loja.
export type CaminhoRevista = { tipo: "outro" } | { tipo: "invalido" } | { tipo: "slug"; slug: string; revista: string | null };

export function classificarCaminho(pathname: string): CaminhoRevista {
  const m = /^\/([^/]+)(?:\/([^/]+))?\/?$/.exec(pathname);
  if (!m || ROTAS_FIXAS.includes(m[1]) || ARQUIVOS_RAIZ.includes(m[1]) || m[1] === "vitrine") return { tipo: "outro" };
  const revista = m[2] ?? null;
  if (!slugValido(m[1]) || (revista !== null && !revistaValida(revista))) return { tipo: "invalido" };
  return { tipo: "slug", slug: m[1], revista };
}
