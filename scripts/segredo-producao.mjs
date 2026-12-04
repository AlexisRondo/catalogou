// Gera o segredo de pedidos de PRODUÇÃO (Fase 8). Rodar no terminal da lojista: node scripts/segredo-producao.mjs
// Imprime o segredo (vai só para a variável PEDIDO_SEGREDO na Vercel) e o SQL com o sha256 dele (vai no editor SQL do Supabase).
// Nada é gravado em arquivo; o segredo nunca entra no SQL.
import { createHash, randomBytes } from "node:crypto";

const segredo = randomBytes(32).toString("hex");
const hash = createHash("sha256").update(segredo).digest("hex");

console.log("1) Segredo: cole na Vercel, variável PEDIDO_SEGREDO (não salve em outro lugar):");
console.log(segredo);
console.log("");
console.log("2) SQL: cole no editor SQL do Supabase, rode e depois apague a consulta do histórico:");
console.log(
  `insert into privado.config(nome, valor) values ('pedido_segredo_sha256', '${hash}') on conflict (nome) do update set valor = excluded.valor;`,
);
