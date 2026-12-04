"use client";

import { Check, Plus } from "lucide-react";
import { useState } from "react";
import { Botao } from "@/components/ui/Botao";
import { Campo } from "@/components/ui/Campo";
import { GRADES, MAX_CARACTERES_TAMANHO, MAX_TAMANHOS, juntarTamanhos, lerGradeLivre } from "@/lib/grade";

const PRONTAS = [["letras", "P ao GG"], ["numeros", "36 ao 46"], ["unico", "Único"]] as const;

// Os tamanhos da mesma grade pronta aparecem desmarcados, para entrar com um toque.
const comOsVizinhos = (tamanhos: string[]) =>
  juntarTamanhos(tamanhos, [GRADES.letras, GRADES.numeros].filter((g) => g.some((t) => tamanhos.includes(t))).flat());

// Um botão por tamanho, que marca e desmarca com um toque; o valor vai ao servidor no campo oculto "tamanhos" (lista separada por vírgulas).
export function SeletorGrade({ inicial, aoMudar }: { inicial: string[]; aoMudar: () => void }) {
  const [opcoes, setOpcoes] = useState(() => comOsVizinhos(inicial));
  const [marcados, setMarcados] = useState(inicial);
  const [outro, setOutro] = useState("");
  const [erro, setErro] = useState<string>();

  // O que foi digitado sem tocar em "Adicionar" também é salvo.
  const digitados = lerGradeLivre(outro);
  const escolhidos = juntarTamanhos(opcoes.filter((t) => marcados.includes(t)), digitados);

  function mudar(novos: string[]) {
    setMarcados(novos);
    setErro(undefined);
    aoMudar();
  }

  function adicionar() {
    if (!digitados.length) return;
    if (digitados.some((t) => t.length > MAX_CARACTERES_TAMANHO)) return setErro(`Cada tamanho pode ter até ${MAX_CARACTERES_TAMANHO} letras ou números.`);
    if (escolhidos.length > MAX_TAMANHOS) return setErro(`Use no máximo ${MAX_TAMANHOS} tamanhos.`);
    setOpcoes(juntarTamanhos(opcoes, digitados));
    mudar(escolhidos);
    setOutro("");
  }

  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="text-sm/[1.4] font-medium text-tinta">Tamanhos</legend>
      <div className="flex flex-wrap items-center gap-x-4 text-sm">
        <span className="text-tinta-2">Começar com:</span>
        {PRONTAS.map(([grade, rotulo]) => (
          <button
            key={grade} type="button" onClick={() => { setOpcoes(GRADES[grade]); mudar(GRADES[grade]); }}
            className="inline-flex min-h-11 items-center font-medium underline underline-offset-[3px]"
          >
            {rotulo}
          </button>
        ))}
      </div>
      {opcoes.length ? (
        <div className="flex flex-wrap gap-2">
          {opcoes.map((t) => {
            const marcado = marcados.includes(t);
            return (
              <button
                key={t} type="button" aria-pressed={marcado} onClick={() => mudar(marcado ? marcados.filter((m) => m !== t) : [...marcados, t])}
                className={`inline-flex min-h-11 items-center gap-1.5 rounded-pilula border px-3.5 text-base font-medium ${marcado ? "border-menu bg-menu text-branco" : "border-borda-campo"}`}
              >
                {t}
                {marcado ? <Check size={16} strokeWidth={2} aria-hidden /> : <Plus size={16} strokeWidth={2} aria-hidden />}
              </button>
            );
          })}
        </div>
      ) : null}
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <Campo
            rotulo="Outro tamanho" value={outro} placeholder="Ex.: PP" autoCapitalize="characters" autoComplete="off" enterKeyHint="done"
            onChange={(e) => { setOutro(e.target.value); setErro(undefined); aoMudar(); }}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              e.preventDefault(); // o Enter adiciona o tamanho, e não salva o produto
              adicionar();
              if (matchMedia("(pointer: coarse)").matches) e.currentTarget.blur(); // no celular, fecha o teclado e deixa "Salvar produto" à vista
            }}
          />
        </div>
        <Botao variante="secundario" onClick={(e) => { adicionar(); e.currentTarget.focus(); }}>Adicionar</Botao>
      </div>
      {erro ? <p role="alert" className="text-sm text-erro">{erro}</p> : null}
      <input type="hidden" name="tamanhos" value={escolhidos.join(",")} />
    </fieldset>
  );
}
