import { caminhoVersao, urlPublica } from "@/lib/fotos-url";
import type { Pagina } from "@/lib/revista";
import { Foto } from "../Foto";

export const rotuloModelos = (n: number) => `${n} ${n === 1 ? "modelo" : "modelos"}`;

// revista.md 4. O título da revista é o h1. No alto, o nome da loja em Bodoni, nunca o logo (o logo fica no cabeçalho:
// um logo com fundo viraria um bloco branco sobre a foto).
export function Capa({ pagina, nomeLoja, mostrarDica, canto }: { pagina: Extract<Pagina, { tipo: "capa" }>; nomeLoja: string; mostrarDica: boolean; canto: boolean }) {
  const { titulo, total, foto } = pagina;
  // Dica de folhear do celular (revista.md 4), em toda visita: o texto fica acima do título (o bloco é ancorado embaixo, então o
  // título não se move) e o canto da página dobra quando `canto` (a Revista decide quando: 2 vezes ao abrir e mais 2 depois de 5s).
  const dica = mostrarDica ? (
    <p className="dica-surge mb-4 inline-block rounded-pilula bg-tinta/75 px-3.5 py-1.5 text-sm/[1.4] font-medium text-papel">
      Deslize para folhear
    </p>
  ) : null;
  const dobra = mostrarDica && canto ? (
    <div data-dica-canto aria-hidden="true" className="dica-canto pointer-events-none absolute right-0 bottom-0 z-10">
      <div className="absolute inset-0 bg-mesa [clip-path:polygon(100%_0,100%_100%,0_100%)]" />
      <div className="absolute inset-0 bg-papel drop-shadow-[-2px_-2px_3px_rgb(28_26_23/.25)] [clip-path:polygon(0_0,100%_0,0_100%)]" />
    </div>
  ) : null;
  const loja = <p className="absolute inset-x-0 top-0 truncate px-5 pt-5 font-titulo text-xl/[1.2] font-semibold lg:px-8 lg:pt-6">{nomeLoja}</p>;

  if (foto) {
    return (
      // Enquanto a foto grande do PC não chega, aparece por baixo a de 800, que a Banca já baixou: a capa nunca fica cinza.
      <div className="relative h-full bg-mesa bg-cover bg-center text-papel" style={{ backgroundImage: `url("${urlPublica(caminhoVersao(foto, 800))}")` }}>
        <Foto caminho={foto} alt="" prioridade className="absolute inset-0 h-full w-full bg-transparent!" />
        <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-[45%] bg-gradient-to-t from-[rgb(28_26_23/.55)] to-transparent" />
        {loja}
        <div className="absolute inset-x-0 bottom-0 px-5 pb-6 lg:px-8">
          {dica}
          <h1 className="t-capa">{titulo}</h1>
          <p className="mt-2 text-base">{rotuloModelos(total)}</p>
        </div>
        {dobra}
      </div>
    );
  }
  return (
    <div className="relative flex h-full flex-col justify-center bg-destaque px-5 text-sobre-destaque lg:px-8">
      {loja}
      <div>{dica}</div>
      <h1 className="t-capa">{titulo}</h1>
      <p className="mt-2 text-base">{rotuloModelos(total)}</p>
      {dobra}
    </div>
  );
}
