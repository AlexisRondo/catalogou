import { useId, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from "react";
import { CircleAlert } from "lucide-react";

type Comum = { rotulo: string; ajuda?: ReactNode; erro?: string; opcional?: boolean; prefixo?: string };
type PropsInput = Comum & { como?: "input" } & InputHTMLAttributes<HTMLInputElement>;
type PropsTextarea = Comum & { como: "textarea" } & TextareaHTMLAttributes<HTMLTextAreaElement>;

const CONTROLE = "w-full rounded-campo border bg-branco px-3 text-base text-tinta focus:border-tinta disabled:bg-mesa disabled:text-tinta-3";

// MASTER 5.11: rótulo acima, ajuda e erro abaixo, "(opcional)" no rótulo, campo de 48px.
export function Campo(props: PropsInput | PropsTextarea) {
  const { rotulo, ajuda, erro, opcional, prefixo, como, ...resto } = props;
  const id = useId();
  const idAjuda = ajuda || erro ? `${id}-msg` : undefined;
  const classe = `${CONTROLE} ${erro ? "border-erro" : "border-borda-campo"}`;
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm/[1.4] font-medium text-tinta">
        {rotulo}
        {opcional ? " (opcional)" : ""}
      </label>
      {como === "textarea" ? (
        <textarea id={id} aria-describedby={idAjuda} aria-invalid={erro ? true : undefined} className={`${classe} py-3`} {...(resto as TextareaHTMLAttributes<HTMLTextAreaElement>)} />
      ) : (
        <div className="relative">
          {prefixo ? <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-base text-tinta-2">{prefixo}</span> : null}
          <input id={id} aria-describedby={idAjuda} aria-invalid={erro ? true : undefined} className={`${classe} min-h-12 ${prefixo ? "pl-10" : ""}`} {...(resto as InputHTMLAttributes<HTMLInputElement>)} />
        </div>
      )}
      {erro ? (
        <p id={idAjuda} role="alert" className="flex items-center gap-1 text-sm/[1.4] text-erro">
          <CircleAlert size={16} strokeWidth={1.5} aria-hidden="true" />
          {erro}
        </p>
      ) : ajuda ? (
        <p id={idAjuda} className="text-sm/[1.4] text-tinta-2">{ajuda}</p>
      ) : null}
    </div>
  );
}
