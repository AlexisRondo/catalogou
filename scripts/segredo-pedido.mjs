// Grava no banco LOCAL o sha256 do segredo de pedidos (PEDIDO_SEGREDO do .env.local) em privado.config.
// Rodar depois de cada `npm run db:reset`: npm run db:segredo
// O texto puro do segredo nunca vai para o banco nem para arquivo versionado.
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import pg from "pg";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DB_URL = "postgresql://postgres:postgres@127.0.0.1:54322/postgres"; // só o banco local

export async function gravarSegredoPedido() {
  const arquivo = path.join(RAIZ, ".env.local");
  if (!process.env.PEDIDO_SEGREDO && existsSync(arquivo)) process.loadEnvFile(arquivo);
  const segredo = process.env.PEDIDO_SEGREDO;
  if (!segredo || segredo.length < 32) {
    throw new Error(
      "PEDIDO_SEGREDO ausente ou com menos de 32 caracteres: gere um com `openssl rand -hex 32` e coloque PEDIDO_SEGREDO=<valor> no .env.local.",
    );
  }
  const hash = createHash("sha256").update(segredo).digest("hex");
  const c = new pg.Client({ connectionString: DB_URL });
  await c.connect();
  try {
    await c.query(
      `insert into privado.config (nome, valor) values ('pedido_segredo_sha256', $1)
       on conflict (nome) do update set valor = excluded.valor`,
      [hash],
    );
  } finally {
    await c.end();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  gravarSegredoPedido()
    .then(() => console.log("Hash do segredo de pedidos gravado no banco local."))
    .catch((e) => {
      console.error(e.message);
      process.exit(1);
    });
}
