import { FolhaAviso } from "@/components/FolhaAviso";

export default function NotFound() {
  return (
    <FolhaAviso titulo="Loja não encontrada">
      <p>Confira o endereço com quem enviou o link. Ele pode ter um erro de digitação, ou a loja não está mais no ar.</p>
    </FolhaAviso>
  );
}
