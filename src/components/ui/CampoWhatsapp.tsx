"use client";

import type { ComponentProps } from "react";
import { mascararWhatsapp } from "@/lib/mascara";
import { Campo } from "./Campo";

type Props = Omit<Extract<ComponentProps<typeof Campo>, { como?: "input" }>, "como" | "onChange"> & {
  onChange?: (valor: string) => void;
};

// Campo com máscara de WhatsApp. Controlado: quem usa guarda o valor já mascarado.
export function CampoWhatsapp({ onChange, ...props }: Props) {
  return <Campo type="tel" inputMode="tel" autoComplete="tel" {...props} onChange={(e) => onChange?.(mascararWhatsapp(e.target.value, typeof props.value === "string" ? props.value : ""))} />;
}
