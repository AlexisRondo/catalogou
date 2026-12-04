import type { Metadata } from "next";
import { Bodoni_Moda, Caveat, Jost } from "next/font/google";
import "./globals.css";

const bodoni = Bodoni_Moda({
  variable: "--font-bodoni",
  subsets: ["latin"],
  weight: ["500", "600"],
  display: "swap",
  preload: false, // a vitrine só libera as fontes depois do `load` (ver Vitrine.tsx)
  // Enquanto a fonte não chega, a reserva com as medidas da Bodoni (globals.css), para a troca não mexer no layout (CLS).
  fallback: ["Bodoni reserva Georgia", "Bodoni reserva Noto", "Georgia", "serif"],
});

const jost = Jost({
  variable: "--font-jost",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
  preload: false,
  fallback: ["Jost reserva Segoe", "Jost reserva Roboto", "Jost reserva Arial", "system-ui", "sans-serif"],
});

// Letra de caneta da dica de folhear no PC (revista.md 4). Só é baixada quando a dica aparece.
const caveat = Caveat({
  variable: "--font-caveat",
  subsets: ["latin"],
  weight: ["500"],
  display: "swap",
  preload: false,
  fallback: ["cursive"],
});

export const metadata: Metadata = {
  title: "Catalogou",
  description: "Catálogo digital em formato de revista para lojistas do Brás.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="pt-BR"
      suppressHydrationWarning // o script inline de [slug]/page.tsx acrescenta a classe com-p antes da hidratação
      className={`${bodoni.variable} ${jost.variable} ${caveat.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
