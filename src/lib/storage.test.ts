import { afterEach, describe, expect, it, vi } from "vitest";
import { caminhosDaFoto, caminhoVersao, urlPublica } from "./storage";

describe("urlPublica", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("monta a URL pública do bucket fotos", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
    expect(urlPublica("a/b/c/d.webp")).toBe("http://127.0.0.1:54321/storage/v1/object/public/fotos/a/b/c/d.webp");
  });

  it("ignora a barra final da URL base e codifica cada segmento", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://x.supabase.co/");
    expect(urlPublica("a b/c?d/e#f.jpg")).toBe("https://x.supabase.co/storage/v1/object/public/fotos/a%20b/c%3Fd/e%23f.jpg");
  });

  it("dá o mesmo resultado que o cliente do Supabase para caminhos de foto", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
    const { createClient } = await import("@supabase/supabase-js");
    const caminho = "10000000-0000-0000-0000-0000000000a1/20000000-0000-0000-0000-0000000000a1/30000000-0000-0000-0000-0000000000a1/40000000-0000-0000-0000-0000000000a1.webp";
    const esperado = createClient("http://127.0.0.1:54321", "k").storage.from("fotos").getPublicUrl(caminho).data.publicUrl;
    expect(urlPublica(caminho)).toBe(esperado);
  });
});

describe("caminhoVersao / caminhosDaFoto", () => {
  it("insere o sufixo de largura antes da extensão (webp e jpg)", () => {
    expect(caminhoVersao("a/b/c/d.webp", 800)).toBe("a/b/c/d-800.webp");
    expect(caminhoVersao("a/b/c/d.jpg", 160)).toBe("a/b/c/d-160.jpg");
  });
  it("devolve os 3 caminhos da foto", () => {
    expect(caminhosDaFoto("a/b/c/d.webp")).toEqual(["a/b/c/d.webp", "a/b/c/d-800.webp", "a/b/c/d-160.webp"]);
    expect(caminhosDaFoto("a/b/c/d.jpg")).toEqual(["a/b/c/d.jpg", "a/b/c/d-800.jpg", "a/b/c/d-160.jpg"]);
  });
});
