import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { ICONE, ICONE_PEQUENO, PALAVRA } from "./caminhos";

const raiz = (rel: string) => fileURLToPath(new URL(`../../../${rel}`, import.meta.url));
const marca = (nome: string) => readFileSync(raiz(`design-system/catalogo-loja/marca/${nome}`), "utf8");
// \s antes do d para não pegar o id="corte" do clipPath.
const traços = (svg: string) => [...svg.matchAll(/\sd="([^"]+)"/g)].map((m) => m[1]).sort();

const ARQUIVOS = [
  { nome: "catalogou.svg", traco: [PALAVRA.corte, PALAVRA.c, PALAVRA.sombra, PALAVRA.aba, PALAVRA.resto], viewBox: PALAVRA.viewBox },
  { nome: "catalogou-icone.svg", traco: [ICONE.corte, ICONE.c, ICONE.sombra, ICONE.aba], viewBox: ICONE.viewBox },
  { nome: "catalogou-icone-pequeno.svg", traco: [ICONE_PEQUENO.corte, ICONE_PEQUENO.c, ICONE_PEQUENO.aba], viewBox: ICONE_PEQUENO.viewBox },
];

describe("logo Catalogou", () => {
  it.each(ARQUIVOS)("$nome tem exatamente os traços de caminhos.ts", ({ nome, traco, viewBox }) => {
    const svg = marca(nome);
    expect(traços(svg)).toEqual([...traco].sort());
    expect(svg).toContain(`viewBox="${viewBox}"`);
  });

  it("src/app/icon.svg é igual, byte a byte, ao ícone pequeno", () => {
    expect(readFileSync(raiz("src/app/icon.svg"))).toEqual(readFileSync(raiz("design-system/catalogo-loja/marca/catalogou-icone-pequeno.svg")));
  });

  it.each([...ARQUIVOS.map((a) => `design-system/catalogo-loja/marca/${a.nome}`), "src/app/icon.svg"])("%s é só contorno, sem texto nem fonte", (rel) => {
    const svg = readFileSync(raiz(rel), "utf8");
    expect(svg).not.toContain("<text");
    expect(svg).not.toContain("font-family");
  });
});
