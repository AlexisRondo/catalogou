import type { Estado } from "@/app/(conta)/acoes";

// Repetição real (categorias, cores do produto e revistas): resultado de uma ação do painel, erro ou confirmação.
export function Mensagem({ msg }: { msg: Estado }) {
  if (msg?.erro) return <p role="alert" className="text-sm text-erro">{msg.erro}</p>;
  if (msg?.ok) return <p role="status" className="text-sm text-ok">{msg.ok}</p>;
  return null;
}
