"use client";

import { Camera, Star, Trash2 } from "lucide-react";
import { useRef, useState, useTransition } from "react";
import { Botao } from "@/components/ui/Botao";
import { useConfirmar } from "@/components/ui/DialogoConfirmar";
import { ehQuatroPorCinco, molduraInicial, type Ajuste } from "@/lib/ajuste-foto";
import { extensaoDaImagem, gerarVersoes, medirFoto, MENSAGEM_NAVEGADOR } from "@/lib/imagem";
import { apagarDoNavegador, caminhosDaFoto, enviarFoto, urlPublica } from "@/lib/storage";
import { AjustarFoto } from "./AjustarFoto";
import { registrarFoto, removerFoto, tornarCapa, type EstadoCor } from "./acoes";

const MAX = 5;
const RESPOSTA_PERDIDA = "A internet caiu no fim do envio. Atualize a página para ver se a foto entrou.";
const GENERICO = "Não foi possível concluir. Tente novamente.";

type Foto = { id: string; caminho: string; ordem: number };
type Pendente = { url: string; largura: number; altura: number; resolver: (ajuste: Ajuste | null) => void };

export function FotosDaCor(
  { produtoId, lojaId, corId, fotos, aoResultado }:
  { produtoId: string; lojaId: string; corId: string; fotos: Foto[]; aoResultado: (r: EstadoCor) => void },
) {
  const [ocupado, iniciar] = useTransition();
  const [progresso, setProgresso] = useState<string>();
  const [msg, setMsg] = useState<EstadoCor>();
  const [pendente, setPendente] = useState<Pendente>();
  const [confirmar, dialogo] = useConfirmar();
  const entrada = useRef<HTMLInputElement>(null);
  const ordenadas = [...fotos].sort((a, b) => a.ordem - b.ordem || a.id.localeCompare(b.id));
  const cheio = fotos.length >= MAX;

  // Foto já em 4:5 segue direto; as outras esperam a escolha da lojista (null = pular a foto).
  async function ajusteDa(arquivo: File): Promise<Ajuste | null> {
    const { largura, altura } = await medirFoto(arquivo);
    if (ehQuatroPorCinco(largura, altura)) return { modo: "recortar", recorte: molduraInicial(largura, altura) };
    const url = URL.createObjectURL(arquivo);
    return new Promise((resolver) => setPendente({
      url, largura, altura,
      resolver: (ajuste) => { URL.revokeObjectURL(url); resolver(ajuste); },
    }));
  }

  function enviar(arquivos: File[]) {
    if (!arquivos.length) return;
    setMsg(undefined);
    aoResultado(undefined);
    iniciar(async () => {
      const vagas = MAX - fotos.length;
      let enviadas = 0;
      let erro: string | undefined;
      const lote = arquivos.slice(0, vagas);
      try {
        for (const [i, arquivo] of lote.entries()) {
          setProgresso(undefined);
          const ajuste = await ajusteDa(arquivo);
          if (!ajuste) continue;
          setProgresso(`Enviando foto ${i + 1} de ${lote.length}...`);
          const versoes = await gerarVersoes(arquivo, ajuste);
          const ext = extensaoDaImagem(versoes.principal.type);
          if (!ext) throw new Error(MENSAGEM_NAVEGADOR);
          const caminho = `${lojaId}/${produtoId}/${corId}/${crypto.randomUUID()}.${ext}`;
          await enviarFoto(versoes, caminho);
          let r: EstadoCor;
          try {
            r = await registrarFoto(produtoId, corId, caminho);
          } catch {
            // A foto pode ter sido gravada: apagar os arquivos deixaria uma imagem quebrada na revista.
            throw new Error(RESPOSTA_PERDIDA);
          }
          if (r?.erro) {
            await apagarDoNavegador(caminhosDaFoto(caminho));
            throw new Error(r.erro);
          }
          enviadas += 1;
        }
        if (arquivos.length > vagas) erro = "Máximo de 5 fotos por cor.";
      } catch (e) {
        erro = e instanceof Error ? e.message : GENERICO;
        if (arquivos.length > 1 && erro !== RESPOSTA_PERDIDA) erro += ` Fotos adicionadas: ${enviadas} de ${arquivos.length}.`;
      } finally {
        setProgresso(undefined);
        if (entrada.current) entrada.current.value = "";
      }
      if (!erro && enviadas === 0) return;
      setMsg(erro ? { erro } : { ok: enviadas === 1 ? "Foto adicionada." : `${enviadas} fotos adicionadas.` });
    });
  }

  function agir(fn: () => Promise<EstadoCor>, repassar: boolean) {
    setMsg(undefined);
    aoResultado(undefined);
    iniciar(async () => {
      let r: EstadoCor;
      try {
        r = await fn();
      } catch {
        r = { erro: GENERICO };
      }
      setMsg(r);
      if (repassar) aoResultado(r);
    });
  }

  async function remover(id: string) {
    const ok = await confirmar({ titulo: "Remover esta foto?", texto: "A foto será apagada. Isso não pode ser desfeito.", rotuloConfirmar: "Sim, remover", perigo: true });
    if (ok) agir(() => removerFoto(id), true);
  }

  return (
    <div className="flex flex-col gap-2">
      <ul className="grid grid-cols-2 gap-2.5">
        {ordenadas.map((f, i) => (
          <li key={f.id} className="relative flex flex-col">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={urlPublica(f.caminho)} alt={`Foto ${i + 1}`} loading="lazy" className="aspect-[4/5] w-full rounded-campo bg-mesa object-cover" />
            <button
              type="button" aria-label={`Remover foto ${i + 1}`} disabled={ocupado} onClick={() => remover(f.id)}
              className="absolute right-1.5 top-1.5 grid h-11 w-11 place-items-center rounded-pilula bg-papel text-tinta disabled:opacity-45"
            >
              <Trash2 size={20} strokeWidth={1.5} aria-hidden />
            </button>
            <div className="flex min-h-11 items-center">
              {i === 0 ? <span className="inline-flex items-center gap-1.5 rounded-pilula bg-menu px-3 py-1 text-sm font-medium text-branco"><Star size={14} aria-hidden className="fill-areia text-areia" />Capa</span> : (
                <Botao variante="texto" disabled={ocupado} onClick={() => agir(() => tornarCapa(f.id), false)} tamanho="compacto" className="-ml-2">Tornar capa</Botao>
              )}
            </div>
          </li>
        ))}
        <li>
          <label className={`flex aspect-[4/5] w-full flex-col items-center justify-center gap-1.5 rounded-campo border border-dashed border-borda-campo p-2 text-center text-[15px] font-medium has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-[-2px] has-[:focus-visible]:outline-foco ${cheio || ocupado ? "opacity-45" : "cursor-pointer"}`}>
            <Camera size={24} strokeWidth={1.5} aria-hidden />
            Adicionar fotos
            <input
              ref={entrada} type="file" accept="image/*" multiple disabled={cheio || ocupado} className="sr-only"
              onChange={(e) => enviar(Array.from(e.target.files ?? []))}
            />
            <small className="text-[13px] font-normal text-tinta-2">{fotos.length} de {MAX}</small>
          </label>
        </li>
      </ul>
      {cheio ? <span className="text-sm text-tinta-2">Máximo de 5 fotos por cor.</span> : null}
      {pendente ? (
        <AjustarFoto
          key={pendente.url}
          url={pendente.url} largura={pendente.largura} altura={pendente.altura}
          aoEscolher={(ajuste) => { setPendente(undefined); pendente.resolver(ajuste); }}
        />
      ) : null}
      {dialogo}
      {progresso ? <p role="status" className="text-sm text-tinta-2">{progresso}</p> : null}
      {msg?.erro ? <p role="alert" className="text-sm text-erro">{msg.erro}</p> : null}
      {msg?.ok ? <p role="status" className="text-sm text-ok">{msg.ok}</p> : null}
    </div>
  );
}
