import { caminhoVersao, urlPublica } from "@/lib/fotos-url";

// Repetição real (capa, produto): um só lugar decide qual versão da foto vai para cada tela. O visor (TelaCheiaFotos) monta
// as URLs dele com as mesmas funções, porque troca da de 800 para a principal só depois de abrir.
// "pagina": -800 até 1023px e a principal (1200) a partir de 1024px. O `sizes` declara um espaço pequeno (200px) no celular
// de propósito: com 3x de densidade o navegador ainda escolhe a de 800 e nunca baixa a de 1200 no celular.
// Os descritores 800w/1200w são os nomes nominais das versões (fotos novas saem com 640 e 960px reais; ver imagem.ts).
// "capa": só a de 800, para as capas da Banca (revista.md 5).
// `prioridade`: fetchpriority alto e sem lazy. `adiada={false}`: sem lazy e sem prioridade (as capas da primeira linha da Banca).
// fontesDaPagina: as mesmas fontes do modo "pagina", também para pré-carregar as outras fotos da cor (PaginaProduto).
export function fontesDaPagina(caminho: string) {
  const m800 = urlPublica(caminhoVersao(caminho, 800));
  return { src: m800, srcSet: `${m800} 800w, ${urlPublica(caminho)} 1200w`, sizes: "(min-width: 1024px) 1200px, 200px" };
}

export function Foto({
  caminho, alt, prioridade = false, adiada = !prioridade, modo = "pagina", className = "",
}: { caminho: string; alt: string; prioridade?: boolean; adiada?: boolean; modo?: "pagina" | "capa"; className?: string }) {
  const pagina = modo === "pagina" ? fontesDaPagina(caminho) : null;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- srcset e versões próprias já vêm do Storage (ver imagem.ts)
    <img
      src={pagina?.src ?? urlPublica(caminhoVersao(caminho, 800))}
      srcSet={pagina?.srcSet}
      sizes={pagina?.sizes}
      alt={alt}
      width={800}
      height={1000}
      loading={adiada ? "lazy" : undefined}
      fetchPriority={prioridade ? "high" : undefined}
      decoding="async"
      draggable={false}
      style={{ aspectRatio: "4 / 5" }}
      className={`bg-mesa object-cover ${className}`}
    />
  );
}
