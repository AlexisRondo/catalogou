import { notFound } from "next/navigation";

// Destino interno do proxy para loja inexistente/não aprovada. Sem dado de requisição, o notFound() roda no pré-render
// e a resposta já sai com HTTP 404 (só /vitrine/inexistente existe; /vitrine sozinho continua livre como slug).
export default function Page() {
  notFound();
}
