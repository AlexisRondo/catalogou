"use client";

import { useState, useTransition } from "react";
import { PassoEstoque } from "@/components/painel/PassoEstoque";
import { Botao } from "@/components/ui/Botao";
import type { VarianteResumo } from "@/lib/estoque-resumo";
import { caminhoVersao, urlPublica } from "@/lib/fotos-url";
import { salvarLinhaEstoque, type EstadoEstoque } from "./acoes";

export type LinhaRepor = VarianteResumo & { produto: string; cor: string; foto: string | null };

function Linha({ linha, oculta, onSalvo }: { linha: LinhaRepor; oculta: boolean; onSalvo: (texto: string) => void }) {
  const [estoque, setEstoque] = useState(String(linha.estoque));
  // Último valor salvo (ou vindo do servidor): decide quando a linha "mudou" e o "Era N".
  const [base, setBase] = useState(linha.estoque);
  // Estoque que o banco tinha quando a tela o viu; vira o valor do servidor depois de uma recusa (Q7).
  const [esperado, setEsperado] = useState(linha.estoque);
  const [msg, setMsg] = useState<EstadoEstoque>();
  const [ocupado, iniciar] = useTransition();

  const mudou = estoque.trim() !== String(base);

  // Depois de um refresh vindo de outra ação (ou de outra aba), a linha sem edição pendente acompanha o valor novo;
  // a que tem número digitado e não salvo o conserva (o "esperado" antigo faz o salvar recusar, se o banco mudou).
  const [propAnterior, setPropAnterior] = useState(linha.estoque);
  if (linha.estoque !== propAnterior) {
    setPropAnterior(linha.estoque);
    if (!mudou) {
      setEstoque(String(linha.estoque));
      setBase(linha.estoque);
      setEsperado(linha.estoque);
    }
  }
  const nomeCurto = `${linha.cor} ${linha.tamanho}`;

  function salvar() {
    setMsg(undefined);
    onSalvo(""); // a confirmação anterior sai: só vale a do salvar que acabou de terminar
    if (!/^\d{1,5}$/.test(estoque.trim())) {
      setMsg({ erro: "O estoque precisa ser um número inteiro de 0 a 99999." });
      return;
    }
    const n = Number(estoque);
    iniciar(async () => {
      try {
        const r = await salvarLinhaEstoque(linha.id, n, false, esperado);
        setMsg(r);
        if (r?.ok) {
          setBase(n);
          setEstoque(String(n));
          setEsperado(n);
          onSalvo(`${linha.cor} ${linha.tamanho}: ${n} ${n === 1 ? "peça" : "peças"}. Salvo.`);
        } else if (r?.atual !== undefined) {
          // "Era N" passa a mostrar o valor atual do servidor.
          setEsperado(r.atual);
          setBase(r.atual);
        }
      } catch {
        setMsg({ erro: "Não foi possível concluir. Tente novamente." });
      }
    });
  }

  return (
    <li hidden={oculta} className="border-t border-linha py-2.5">
      <div className="grid grid-cols-[40px_minmax(0,1fr)_auto] items-center gap-3">
        {linha.foto ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={urlPublica(caminhoVersao(linha.foto, 160))} alt="" width={40} height={50} loading="lazy" className="h-[50px] w-10 rounded-[6px] bg-mesa object-cover object-top" />
        ) : (
          <span className="grid h-[50px] w-10 place-items-center bg-mesa p-0.5 text-center text-[10px]/[1.2] text-tinta-2">Sem foto</span>
        )}
        <span className="min-w-0">
          <b className="block font-medium leading-[1.3]">{linha.cor}, {linha.tamanho}</b>
          <small className="block text-[13px]/[1.35] text-tinta-2">{linha.produto}</small>
        </span>
        {/* Travado só enquanto salva: o número enviado é o número na tela. */}
        <fieldset disabled={ocupado} className="min-w-0">
          <PassoEstoque
            valor={estoque} onMudar={(v) => { setEstoque(v); setMsg(undefined); }}
            rotulo={`Estoque ${linha.produto} ${nomeCurto}`} nomeCurto={nomeCurto}
          />
        </fieldset>
      </div>
      {mudou ? (
        <div className="mt-2 flex items-center justify-end gap-3 text-sm text-tinta-2">
          <span>Era {base}</span>
          <Botao tamanho="compacto" onClick={salvar} disabled={ocupado}>{ocupado ? "Salvando..." : "Salvar"}</Botao>
        </div>
      ) : null}
      {msg?.erro ? <p role="alert" className="mt-2 text-right text-sm text-erro">{msg.erro}</p> : null}
    </li>
  );
}

const plural = (n: number, um: string, varios: string) => (n === 1 ? um : varios);
const LIMITE = 5;

// Só os tamanhos de 1 a 4 peças (a faixa em que a revista mostra "Últimas unidades"). Mostra 5 e abre o resto sob demanda.
// As linhas além das 5 ficam montadas (só escondidas) para não perder número digitado ao abrir e fechar.
// A confirmação do último salvar mora aqui, no bloco: continua na tela mesmo se a linha salva sair do "acabando".
export function ParaRepor({ linhas, esgotados, voltaEmBreve }: { linhas: LinhaRepor[]; esgotados: number; voltaEmBreve: number }) {
  const [aberto, setAberto] = useState(false);
  const [confirmacao, setConfirmacao] = useState("");
  const recolhido = linhas.length > LIMITE && !aberto;
  return (
    <section aria-labelledby="para-repor" hidden={!linhas.length && !confirmacao} className="-mx-2 rounded-cartao border border-linha bg-branco px-2 pb-1 lg:mx-0 lg:max-w-xl lg:px-4">
      {linhas.length ? (
        <h2 id="para-repor" className="flex min-h-11 items-center justify-between gap-3 text-base font-semibold">
          Para repor <span className="text-sm font-normal text-tinta-2">acabando</span>
        </h2>
      ) : null}
      <ul id="lista-para-repor" className="tabular-nums">
        {linhas.map((l, i) => <Linha key={l.id} linha={l} oculta={recolhido && i >= LIMITE} onSalvo={setConfirmacao} />)}
        {linhas.length > 0 && esgotados > 0 ? (
          <li className="border-t border-linha py-2.5 text-[15px]">
            {esgotados} {plural(esgotados, "tamanho esgotado", "tamanhos esgotados")}, {voltaEmBreve} {plural(voltaEmBreve, "marcado", "marcados")} &quot;Volta em breve&quot;
          </li>
        ) : null}
      </ul>
      <p role="status" className="text-sm text-ok empty:hidden">{confirmacao}</p>
      {linhas.length > LIMITE ? (
        <button
          type="button" aria-expanded={aberto} aria-controls="lista-para-repor" onClick={() => setAberto((v) => !v)}
          className="inline-flex min-h-11 items-center px-1 text-[15px] font-medium underline underline-offset-[3px]"
        >
          {aberto ? "Mostrar menos" : `Ver os ${linhas.length} tamanhos`}
        </button>
      ) : null}
    </section>
  );
}
