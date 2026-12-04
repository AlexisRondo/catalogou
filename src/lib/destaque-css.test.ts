import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CORES_DESTAQUE } from "./cores";

// Garante que as regras [data-destaque] do CSS usam os mesmos hex de CORES_DESTAQUE.
describe("globals.css x CORES_DESTAQUE", () => {
  const css = readFileSync("src/app/globals.css", "utf8");
  for (const [nome, cor] of Object.entries(CORES_DESTAQUE)) {
    it(`regra de "${nome}" bate com o mapa`, () => {
      const m = css.match(new RegExp(String.raw`\[data-destaque="${nome}"\]\s*\{([^}]*)\}`));
      expect(m, `regra ${nome} ausente`).not.toBeNull();
      expect(m![1]).toMatch(new RegExp(String.raw`--destaque:\s*${cor.destaque}\b`, "i"));
      expect(m![1]).toMatch(new RegExp(String.raw`--sobre-destaque:\s*${cor.sobreDestaque}\b`, "i"));
    });
  }
});
