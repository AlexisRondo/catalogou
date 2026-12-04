"use client";

import { ImageIcon, Settings } from "lucide-react";
import { useActionState, useRef, useState, useTransition } from "react";
import { Bloco } from "@/components/painel/Bloco";
import { Botao, classeBotao } from "@/components/ui/Botao";
import { Campo } from "@/components/ui/Campo";
import { CORES_DESTAQUE, type NomeCor } from "@/lib/cores";
import { comprimirImagem, extensaoDaImagem } from "@/lib/imagem";
import { formatarPreco, paraCentavos } from "@/lib/preco";
import { enviarImagem, urlPublica } from "@/lib/storage";
import { criarClienteNavegador } from "@/lib/supabase/navegador";
import { removerLogo, salvarConfiguracoes, salvarLogo } from "./acoes";

type Tipo = "nenhum" | "pecas" | "valor";

// O pedido mínimo como o campo mostra ("300,00" ou "12") e de volta como o banco guarda.
function textoDoMinimo(tipo: Tipo, minimo: number | null): string {
  if (minimo === null) return "";
  return tipo === "valor" ? formatarPreco(minimo).replace(/^R\$\s*/, "").replace(/\s/g, "") : String(minimo);
}
function numeroDoMinimo(tipo: Tipo, texto: string): number | null {
  if (tipo === "nenhum") return null;
  return tipo === "valor" ? paraCentavos(texto) : Number(texto);
}

function Logo({ caminho }: { caminho: string | null }) {
  const [msg, setMsg] = useState<{ erro?: string; ok?: string }>();
  const [ocupado, iniciar] = useTransition();
  const entrada = useRef<HTMLInputElement>(null);

  function escolher(arquivo: File | undefined) {
    if (!arquivo) return;
    setMsg(undefined);
    iniciar(async () => {
      try {
        const blob = await comprimirImagem(arquivo, 512, true);
        const ext = extensaoDaImagem(blob.type);
        if (!ext) throw new Error("Seu navegador não conseguiu preparar a foto. Atualize o navegador ou tente outro.");
        const supabase = criarClienteNavegador();
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) throw new Error("Sua sessão expirou. Entre novamente.");
        const { data: loja } = await supabase.from("lojas").select("id").eq("dono_id", user.id).single();
        if (!loja) throw new Error("Não foi possível concluir. Tente novamente.");
        const novo = `${loja.id}/logo/${crypto.randomUUID()}.${ext}`;
        await enviarImagem(blob, novo);
        const r = await salvarLogo(novo);
        setMsg(r ?? {});
      } catch (e) {
        setMsg({ erro: e instanceof Error ? e.message : "Não foi possível concluir. Tente novamente." });
      } finally {
        if (entrada.current) entrada.current.value = "";
      }
    });
  }

  function remover() {
    setMsg(undefined);
    iniciar(async () => {
      try {
        setMsg((await removerLogo()) ?? {});
      } catch {
        setMsg({ erro: "Não foi possível concluir. Tente novamente." });
      }
    });
  }

  return (
    <div className="flex flex-col gap-2">
      <h2 className="flex items-center gap-2 text-base/[1.3] font-semibold"><ImageIcon size={22} strokeWidth={1.5} aria-hidden className="shrink-0 text-menu" />Logo da loja</h2>
      {caminho ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={urlPublica(caminho)} alt="Logo da loja" width={96} height={96} className="h-24 w-24 rounded-md border border-borda-campo object-cover" />
      ) : (
        <p className="text-sm text-tinta-2">Nenhuma logo enviada.</p>
      )}
      <div className="flex flex-wrap gap-2">
        <label className={`${classeBotao("secundario")} has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-foco ${ocupado ? "opacity-45" : "cursor-pointer"}`}>
          {ocupado ? "Aguarde..." : caminho ? "Trocar logo" : "Enviar logo"}
          <input
            ref={entrada} type="file" accept="image/*" disabled={ocupado} className="sr-only"
            onChange={(e) => escolher(e.target.files?.[0])}
          />
        </label>
        {caminho ? <Botao variante="secundario" onClick={remover} disabled={ocupado}>Remover logo</Botao> : null}
      </div>
      {msg?.erro ? <p role="alert" className="text-sm text-erro">{msg.erro}</p> : null}
      {msg?.ok ? <p role="status" className="text-sm text-ok">{msg.ok}</p> : null}
    </div>
  );
}

export function FormularioLoja(
  { informacoes: infoInicial, tipo: tipoInicial, minimoValor, assistenteLigada, usoHoje, limiteDia, logoCaminho, corDestaque }:
  { informacoes: string; tipo: Tipo; minimoValor: number | null; assistenteLigada: boolean; usoHoje: number | null; limiteDia: number; logoCaminho: string | null; corDestaque: NomeCor },
) {
  const [estado, acao, pendente] = useActionState(salvarConfiguracoes, undefined);
  const [, iniciar] = useTransition();
  // Sem `action={}` do formulário: o React 19 o reiniciaria após a ação e o switch voltaria ao valor antigo.
  function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const dados = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
    dados.set("mudados", Object.entries(mudou).filter(([, m]) => m).map(([campo]) => campo).join(","));
    iniciar(() => acao(dados));
  }
  const [cor, setCor] = useState<NomeCor>(corDestaque);
  const [assistente, setAssistente] = useState(assistenteLigada);
  const [informacoes, setInformacoes] = useState(infoInicial);
  const [tipo, setTipo] = useState<Tipo>(tipoInicial);
  const [valor, setValor] = useState(() => textoDoMinimo(tipoInicial, minimoValor));

  // O que a lojista mudou em relação ao último valor vindo do servidor: só isso é salvo.
  const [visto, setVisto] = useState({ infoInicial, corDestaque, tipoInicial, minimoValor, assistenteLigada });
  const mudou = {
    informacoes: informacoes !== visto.infoInicial,
    cor_destaque: cor !== visto.corDestaque,
    minimo: tipo !== visto.tipoInicial || numeroDoMinimo(tipo, valor) !== visto.minimoValor,
    assistente_ligada: assistente !== visto.assistenteLigada,
  };
  // Valor novo do servidor (salvo aqui ou em outro aparelho): o campo sem edição pendente acompanha; o editado fica.
  if (infoInicial !== visto.infoInicial || corDestaque !== visto.corDestaque || tipoInicial !== visto.tipoInicial
      || minimoValor !== visto.minimoValor || assistenteLigada !== visto.assistenteLigada) {
    setVisto({ infoInicial, corDestaque, tipoInicial, minimoValor, assistenteLigada });
    if (!mudou.informacoes) setInformacoes(infoInicial);
    if (!mudou.cor_destaque) setCor(corDestaque);
    if (!mudou.minimo) {
      setTipo(tipoInicial);
      setValor(textoDoMinimo(tipoInicial, minimoValor));
    }
    if (!mudou.assistente_ligada) setAssistente(assistenteLigada);
  }

  return (
    <>
      <Bloco><Logo caminho={logoCaminho} /></Bloco>
      <Bloco>
        <form onSubmit={enviar} aria-labelledby="titulo-configuracoes" className="flex max-w-[560px] flex-col gap-4">
          <h2 id="titulo-configuracoes" className="flex items-center gap-2 text-base/[1.3] font-semibold"><Settings size={22} strokeWidth={1.5} aria-hidden className="shrink-0 text-menu" />Configurações da revista</h2>
          <Campo
            como="textarea" rotulo="Informações da loja" name="informacoes" rows={5} maxLength={2000} value={informacoes}
            onChange={(e) => setInformacoes(e.target.value)}
            placeholder="Ex.: Atendemos de segunda a sábado, das 7h às 16h. Rua Tal, 123, box 45, Brás. Pix ou cartão. Enviamos por transportadora."
            ajuda={<>A assistente responde sobre horário, endereço, pagamento e entrega só com o que estiver aqui. {informacoes.length} de 2000</>}
          />

          <fieldset className="flex flex-col gap-2">
            <legend className="text-sm/[1.4] font-medium">Pedido mínimo</legend>
            {([["nenhum", "Sem mínimo"], ["pecas", "Mínimo em peças"], ["valor", "Mínimo em R$"]] as const).map(([v, rotulo]) => (
              <label key={v} className="flex min-h-11 items-center gap-2 text-base">
                <input type="radio" name="minimo_tipo" value={v} checked={tipo === v} onChange={() => setTipo(v)} className="h-5 w-5" />
                {rotulo}
              </label>
            ))}
            {tipo !== "nenhum" ? (
              <Campo
                rotulo={tipo === "pecas" ? "Quantidade de peças" : "Valor em reais"} name="minimo_valor" required
                inputMode={tipo === "pecas" ? "numeric" : "decimal"} placeholder={tipo === "pecas" ? "12" : "300,00"}
                value={valor} onChange={(e) => setValor(e.target.value)}
              />
            ) : null}
          </fieldset>

          <fieldset className="flex flex-col gap-2">
            <legend className="text-sm/[1.4] font-medium">Cor de destaque</legend>
            <div className="grid grid-cols-2 gap-x-2">
              {(Object.entries(CORES_DESTAQUE) as [NomeCor, (typeof CORES_DESTAQUE)[NomeCor]][]).map(([nome, c]) => (
                <label key={nome} className="relative flex min-h-11 cursor-pointer items-center gap-2 pr-3 text-base">
                  <input
                    type="radio" name="cor_destaque" value={nome} checked={cor === nome} onChange={() => setCor(nome)}
                    className="peer absolute inset-0 h-full w-full cursor-pointer opacity-0"
                  />
                  <span
                    aria-hidden="true"
                    className="m-2 h-7 w-7 shrink-0 rounded-pilula border border-black/15 outline-2 outline-offset-2 outline-transparent peer-checked:outline-tinta peer-focus-visible:ring-2 peer-focus-visible:ring-foco peer-focus-visible:ring-offset-4"
                    style={{ backgroundColor: c.destaque }}
                  />
                  {c.rotulo}
                </label>
              ))}
            </div>
            <div data-destaque={cor} className="flex flex-col gap-1">
              <span className="text-sm/[1.4] text-tinta-2">Prévia dos botões da sua revista e do painel:</span>
              <Botao tabIndex={-1} aria-hidden="true" className="pointer-events-none self-start">Adicionar</Botao>
            </div>
          </fieldset>

          <div className="flex flex-col gap-1">
            {/* Interruptor preto, o mesmo visual do "Volta em breve" do cartão da cor, à direita do texto. */}
            <label className="flex min-h-12 cursor-pointer items-center justify-between gap-3 text-base">
              <span>Assistente ligada</span>
              <span className="relative h-7 w-12 shrink-0">
                <input
                  type="checkbox" name="assistente_ligada" role="switch" checked={assistente} onChange={(e) => setAssistente(e.target.checked)}
                  className="peer absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"
                />
                <span aria-hidden className="absolute inset-0 rounded-pilula border border-borda-campo bg-mesa peer-checked:border-menu peer-checked:bg-menu peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-foco" />
                <span aria-hidden className="absolute left-[3px] top-[3px] h-[22px] w-[22px] rounded-pilula border border-borda-campo bg-branco transition-transform duration-150 peer-checked:translate-x-5 motion-reduce:transition-none" />
              </span>
            </label>
            {limiteDia === 0 ? <p className="text-sm text-tinta-2">A assistente ainda não foi liberada para a sua loja.</p>
              : usoHoje !== null ? <p className="text-sm text-tinta-2">Hoje: {usoHoje} de {limiteDia} mensagens</p> : null}
          </div>

          {estado?.erro ? <p role="alert" className="text-sm text-erro">{estado.erro}</p> : null}
          {estado?.ok ? <p role="status" className="text-sm text-ok">{estado.ok}</p> : null}
          <Botao type="submit" disabled={pendente} className="w-full sm:w-auto sm:self-start">{pendente ? "Aguarde..." : "Salvar configurações"}</Botao>
        </form>
      </Bloco>
    </>
  );
}
