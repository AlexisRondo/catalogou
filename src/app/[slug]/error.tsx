"use client";

import { FolhaAviso } from "@/components/FolhaAviso";
import { Botao } from "@/components/ui/Botao";

// Erro inesperado na revista (ex.: o sinal caiu ao baixar o carrinho). Recarrega a página inteira: repetir só o trecho
// não baixa de novo o código que falhou. O carrinho está no aparelho e volta junto.
export default function ErroRevista() {
  return (
    <FolhaAviso titulo="A revista não carregou">
      <p>Sua internet pode ter caído. As peças do seu carrinho continuam guardadas.</p>
      <Botao className="mt-5 w-full" onClick={() => window.location.reload()}>Recarregar a revista</Botao>
    </FolhaAviso>
  );
}
