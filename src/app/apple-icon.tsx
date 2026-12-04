import { ImageResponse } from "next/og";
import { ICONE } from "@/components/marca/caminhos";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

// Ícone grande do Catalogou (C com a aba e a sombra chapada da dobra) a 120px sobre o papel.
export default function Icon() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#FAF8F4" }}>
        <svg xmlns="http://www.w3.org/2000/svg" viewBox={ICONE.viewBox} width={120} height={120}>
          <defs>
            <clipPath id="corte">
              <path clipRule="evenodd" d={ICONE.corte} />
            </clipPath>
          </defs>
          <path fill="#C29A6B" clipPath="url(#corte)" d={ICONE.c} />
          <path fill="#D9BE9C" d={ICONE.sombra} />
          <path fill="#E8D7C2" d={ICONE.aba} />
        </svg>
      </div>
    ),
    size,
  );
}
