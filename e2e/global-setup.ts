// Mesmo código de `npm run db:segredo`: o E2E não depende de passo manual depois do `db:reset`.
import path from "node:path";
import { pathToFileURL } from "node:url";

export default async function globalSetup() {
  // Import dinâmico por URL: o Playwright converteria um import estático do .mjs para CommonJS e quebraria o import.meta.
  const modulo = pathToFileURL(path.join(process.cwd(), "scripts", "segredo-pedido.mjs")).href;
  const { gravarSegredoPedido } = (await import(modulo)) as { gravarSegredoPedido: () => Promise<void> };
  await gravarSegredoPedido();
}
