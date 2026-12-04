import type { ComponentProps } from "react";
import { Campo } from "./Campo";

type Props = Omit<Extract<ComponentProps<typeof Campo>, { como?: "input" }>, "como" | "prefixo">;

// Campo de preço com "R$" fixo dentro; o valor continua o texto digitado (paraCentavos converte).
export function CampoPreco(props: Props) {
  return <Campo inputMode="decimal" {...props} prefixo="R$" />;
}
