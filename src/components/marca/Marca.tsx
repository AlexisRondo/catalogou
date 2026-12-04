import { useId } from "react";
import { PALAVRA, type TracoC } from "./caminhos";

// Repetição real: o logo aparece na home, no painel, na conta e na admin.

// Cores fixas da marca (marca-catalogou: normal, negativo e pequeno).
const CARAMELO = "#C29A6B";
const TINTA = "#1C1A17";
const PAPEL = "#FAF8F4";
const CARAMELO_CLARO = "#E8D7C2";
const SOMBRA = "#D9BE9C"; // verso da dobra, chapado (sem degradê)

type CorAba = { fill: string; sombra?: string };

// O C cortado pela dobra, com a sombra (se houver) e a aba por cima. O id do clipPath vem do useId (vários logos na mesma página).
function C({ traco, aba }: { traco: TracoC & { sombra?: string }; aba: CorAba }) {
  const id = `corte-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  return (
    <>
      <defs>
        <clipPath id={id}>
          <path clipRule="evenodd" d={traco.corte} />
        </clipPath>
      </defs>
      <path fill={CARAMELO} clipPath={`url(#${id})`} d={traco.c} />
      {aba.sombra && traco.sombra && <path fill={aba.sombra} d={traco.sombra} />}
      <path fill={aba.fill} d={traco.aba} />
    </>
  );
}

function proporcao(viewBox: string) {
  const [, , w, h] = viewBox.split(" ").map(Number);
  return w / h;
}

export function MarcaPalavra({ altura = 24, tema = "normal", className }: { altura?: number; tema?: "normal" | "negativo"; className?: string }) {
  const negativo = tema === "negativo";
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={PALAVRA.viewBox}
      height={altura}
      width={Math.round(altura * proporcao(PALAVRA.viewBox) * 10) / 10}
      role="img"
      aria-label="Catalogou"
      className={className}
    >
      <C traco={PALAVRA} aba={negativo ? { fill: PAPEL } : { fill: CARAMELO_CLARO, sombra: SOMBRA }} />
      <path fill={negativo ? PAPEL : TINTA} d={PALAVRA.resto} />
    </svg>
  );
}
