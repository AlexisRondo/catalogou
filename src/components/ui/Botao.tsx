import type { ButtonHTMLAttributes } from "react";

export type VarianteBotao = "principal" | "secundario" | "texto" | "perigo" | "positivo";
export type TamanhoBotao = "normal" | "compacto";

const BASE = "inline-flex items-center justify-center gap-2 font-texto font-semibold transition-transform duration-150 active:scale-[.98] disabled:opacity-45 disabled:active:scale-100";

// MASTER 5.4: visual por variante; altura e recuo ficam em ALTURAS, para não brigar com o tamanho compacto.
const VARIANTES: Record<VarianteBotao, string> = {
  principal: "rounded-pilula bg-destaque text-sobre-destaque",
  secundario: "rounded-pilula border border-tinta text-tinta",
  texto: "font-medium text-tinta underline",
  perigo: "rounded-pilula border border-erro text-erro",
  positivo: "rounded-pilula bg-ok-fundo text-ok",
};

// Compacto: ações dentro de linhas e listas (44px de toque, MASTER §7).
const ALTURAS: Record<TamanhoBotao, Record<VarianteBotao, string>> = {
  normal: { principal: "min-h-[52px] px-6 text-base", secundario: "min-h-12 px-6 text-base", texto: "min-h-11 px-2 text-base", perigo: "min-h-12 px-6 text-base", positivo: "min-h-12 px-6 text-base" },
  compacto: { principal: "min-h-11 px-4 text-sm", secundario: "min-h-11 px-4 text-sm", texto: "min-h-11 px-2 text-sm", perigo: "min-h-11 px-4 text-sm", positivo: "min-h-11 px-4 text-sm" },
};

// Abstração justificada por repetição real: links com cara de botão (7+ lugares) usam as mesmas classes do Botao.
export function classeBotao(variante: VarianteBotao = "principal", tamanho: TamanhoBotao = "normal") {
  return `${BASE} ${VARIANTES[variante]} ${ALTURAS[tamanho][variante]}`;
}

export function Botao(
  { variante = "principal", tamanho = "normal", className = "", type = "button", ...resto }:
  ButtonHTMLAttributes<HTMLButtonElement> & { variante?: VarianteBotao; tamanho?: TamanhoBotao },
) {
  return <button type={type} className={`${classeBotao(variante, tamanho)} ${className}`} {...resto} />;
}
