import { useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";

// Fronteira com o histórico do navegador: ponto único que mexe no history da vitrine (revista.md 1.3 e 3.4; D3 do plano).
// Trocar de revista ou de página nunca recarrega: pushState/replaceState nativos, que o App Router do Next acompanha sem
// buscar a página de novo. O endereço (caminho + ?p=) é lido de uma vez só, para revista e página nunca ficarem
// descasadas entre um render e outro.
const EVENTO = "vitrine:endereco";

const assinar = (cb: () => void) => {
  window.addEventListener("popstate", cb);
  window.addEventListener(EVENTO, cb);
  return () => {
    window.removeEventListener("popstate", cb);
    window.removeEventListener(EVENTO, cb);
  };
};
const ler = () => window.location.pathname + window.location.search;

// D3: a entrada da revista aberta pela biblioteca leva esta marca no history.state; trocar de página ou de revista (substituir)
// mantém a marca da entrada. Só a nossa chave vai no estado: o Next junta as dele (e um estado que já traga __NA o faria
// ignorar a troca de endereço).
const MARCA_BIBLIOTECA = "vitrineDaBiblioteca";
const daBibliotecaAgora = () => window.history.state?.[MARCA_BIBLIOTECA] === true;

export function abrirEndereco(caminho: string, modo: "empilhar" | "substituir", daBiblioteca = false): void {
  if (modo === "empilhar") window.history.pushState(daBiblioteca ? { [MARCA_BIBLIOTECA]: true } : null, "", caminho);
  else window.history.replaceState(daBibliotecaAgora() ? { [MARCA_BIBLIOTECA]: true } : null, "", caminho);
  window.dispatchEvent(new Event(EVENTO));
}

// "‹ Revistas": volta pelo histórico se esta entrada veio da biblioteca; senão empilha a biblioteca.
export function voltarParaBiblioteca(caminhoBiblioteca: string): void {
  if (daBibliotecaAgora()) window.history.back();
  else abrirEndereco(caminhoBiblioteca, "empilhar");
}

// No servidor e na hidratação vale só o caminho (o HTML sempre traz a capa; ?p= é lido depois de hidratar).
export function useEndereco(): { caminho: string; p: string | null } {
  const doServidor = usePathname();
  const endereco = useSyncExternalStore(assinar, ler, () => doServidor);
  const url = new URL(endereco, "http://x");
  return { caminho: url.pathname, p: url.searchParams.get("p") };
}
