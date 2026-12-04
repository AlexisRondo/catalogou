import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { ARQUIVOS_RAIZ, ROTAS_FIXAS, classificarCaminho, rotaExigeLogin } from "./rotas";

const ehGrupo = (nome: string) => /^\(.+\)$/.test(nome);

// Arquivos de rota de metadados do Next (robots, sitemap, manifest) viram /robots.txt, /sitemap.xml, /manifest.webmanifest.
const METADADOS = { "robots.ts": "robots.txt", "apple-icon.tsx": "apple-icon", "sitemap.ts": "sitemap.xml", "manifest.ts": "manifest.webmanifest" } as const;

// Primeiro nível de rotas de um diretório app: desce em grupos "(x)", ignora [dinâmicas], _privadas e a vitrine.
function pastasDeRota(base: string): string[] {
  return readdirSync(base, { withFileTypes: true }).filter((d) => d.isDirectory()).flatMap((d) => {
    if (ehGrupo(d.name)) return pastasDeRota(join(base, d.name));
    return /^[[_]/.test(d.name) || d.name === "vitrine" ? [] : [d.name];
  });
}

// Arquivos de metadados que existem no diretório app (inclusive dentro de grupos), como o endereço que servem.
function metadadosDe(base: string): string[] {
  return readdirSync(base, { withFileTypes: true }).flatMap((d) => {
    if (d.isDirectory()) return ehGrupo(d.name) ? metadadosDe(join(base, d.name)) : [];
    return d.name in METADADOS ? [METADADOS[d.name as keyof typeof METADADOS]] : [];
  });
}

describe("rotaExigeLogin", () => {
  it.each(["/painel", "/painel/loja", "/admin", "/admin/mfa"])("exige login em %s", (p) => {
    expect(rotaExigeLogin(p)).toBe(true);
  });
  it.each(["/", "/entrar", "/loja-da-maria", "/painelzinho", "/administradora"])("não exige login em %s", (p) => {
    expect(rotaExigeLogin(p)).toBe(false);
  });
});

describe("classificarCaminho", () => {
  it("devolve o slug de um caminho de um segmento", () => {
    expect(classificarCaminho("/loja-da-maria")).toEqual({ tipo: "slug", slug: "loja-da-maria", revista: null });
    expect(classificarCaminho("/loja-da-maria/")).toEqual({ tipo: "slug", slug: "loja-da-maria", revista: null });
  });
  it("devolve slug e revista de um caminho de dois segmentos", () => {
    expect(classificarCaminho("/loja-da-maria/novidades")).toEqual({ tipo: "slug", slug: "loja-da-maria", revista: "novidades" });
    expect(classificarCaminho("/loja-da-maria/novidades/")).toEqual({ tipo: "slug", slug: "loja-da-maria", revista: "novidades" });
  });
  it.each(["/loja-da-maria/Novidades", "/loja-da-maria/a_b", "/ab/novidades", "/a/b"])("%s não tem formato válido", (p) => {
    expect(classificarCaminho(p)).toEqual({ tipo: "invalido" });
  });
  it.each(["/Loja", "/ab", "/loja_x", "/caf%C3%A9", "/café"])("%s não tem formato de slug", (p) => {
    expect(classificarCaminho(p)).toEqual({ tipo: "invalido" });
  });
  it.each(["/", "/painel", "/admin", "/entrar", "/painel/produtos", "/admin/mfa", "/loja/x/y", "/vitrine/inexistente", "/robots.txt", "/icon.svg", "/apple-icon"])("ignora %s", (p) => {
    expect(classificarCaminho(p)).toEqual({ tipo: "outro" });
  });
  it.each(["/apple-touch-icon.png", "/sitemap.xml", "/foto.webp", "/favicon.ico"])("%s não é arquivo real: 404", (p) => {
    expect(classificarCaminho(p)).toEqual({ tipo: "invalido" });
  });
  it("ARQUIVOS_RAIZ confere com o disco (src/app e public, inclusive robots/sitemap/manifest do Next)", () => {
    const app = fileURLToPath(new URL("../app", import.meta.url));
    const publico = fileURLToPath(new URL("../../public", import.meta.url));
    const arquivos = [app, publico].filter((p) => existsSync(p)).flatMap((p) => readdirSync(p, { withFileTypes: true }))
      .filter((d) => d.isFile() && /^[^.][^/]*\.[a-z0-9]+$/i.test(d.name) && !/\.(tsx?|css)$/.test(d.name)).map((d) => d.name);
    expect([...new Set([...arquivos, ...metadadosDe(app)])].sort()).toEqual([...ARQUIVOS_RAIZ].sort());
  });
  it("a varredura reconhece robots.ts, sitemap.ts e manifest.ts (também em grupos)", () => {
    const tmp = mkdtempSync(join(tmpdir(), "rotas-"));
    try {
      mkdirSync(join(tmp, "(conta)", "perfil"), { recursive: true });
      mkdirSync(join(tmp, "(conta)", "(interno)", "ajuda"), { recursive: true });
      mkdirSync(join(tmp, "[slug]"));
      mkdirSync(join(tmp, "painel"));
      writeFileSync(join(tmp, "robots.ts"), "");
      writeFileSync(join(tmp, "(conta)", "sitemap.ts"), "");
      writeFileSync(join(tmp, "manifest.ts"), "");
      expect(metadadosDe(tmp).sort()).toEqual(["manifest.webmanifest", "robots.txt", "sitemap.xml"]);
      expect(pastasDeRota(tmp).sort()).toEqual(["ajuda", "painel", "perfil"]);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
  it("ROTAS_FIXAS cobre toda pasta de src/app com página, inclusive dentro de grupos (exceto [slug])", () => {
    const base = fileURLToPath(new URL("../app", import.meta.url));
    expect(pastasDeRota(base).filter((n) => !ROTAS_FIXAS.includes(n))).toEqual([]);
  });
});
