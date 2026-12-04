"use client";

import { BookOpen, ChevronDown, Palette, Ruler, Tag } from "lucide-react";
import { useEffect, useReducer, useRef, useState, useTransition } from "react";
import { flushSync } from "react-dom";
import { PilulaPublicacao } from "@/components/painel/PilulaPublicacao";
import { Botao } from "@/components/ui/Botao";
import { faltaParaPublicar, type VarianteResumo } from "@/lib/estoque-resumo";
import { salvarDados, salvarEstoque, type EstadoCor, type EstadoDados, type ItemEstoque } from "./acoes";
import { FormNovaCor } from "./BlocoCores";
import { BotaoPublicar } from "./BotaoPublicar";
import { CartaoCor, lerEstoque, type Celula, type CorDoProduto, type NomeDaCor } from "./CartaoCor";
import { BotaoApagar, FormularioDados, type DadosDaPeca } from "./FormularioDados";
import { Recolhivel } from "./Recolhivel";

// Só o que a lojista mudou e ainda não salvou; o resto sempre vem das props (o banco). Por isso nada digitado se perde quando a página é atualizada.
// `visto`: o que o banco tinha quando ela mudou; vai ao servidor como "esperado" (Q7).
// `respondida`: o servidor já respondeu por esta edição; ela sai assim que as props trouxerem o valor novo (salvo ou recusado).
type Edicao = Celula & { visto: VarianteResumo; respondida?: boolean };
// `coresPendentes`: ids das cores com nome ou amostra sem salvar quando ela tocou em "Salvar produto"; NOVA é a que ainda não foi adicionada.
type Resultado = { ok?: string; erros?: string[]; aviso?: EstadoDados; coresPendentes?: string[] };

const NOVA = "nova";
const assinar = (form: FormData) => JSON.stringify([...form]);
const CAMPOS = ["nome", "codigo", "categoria_id", "preco", "descricao", "tamanhos", "destaque"];
function camposMudados(form: FormData, salvos: string | null): string[] {
  const antes = new Map(JSON.parse(salvos ?? "[]") as [string, string][]);
  return CAMPOS.filter((c) => form.get(c) !== (antes.get(c) ?? null)); // destaque desligado não vai no formulário
}

export function EditorProduto({ lojaId, status, cores, dados }: {
  lojaId: string; status: "publicado" | "rascunho"; cores: CorDoProduto[]; dados: DadosDaPeca;
}) {
  const produtoId = dados.id;
  const [edicoes, setEdicoes] = useState<Record<string, Edicao>>({});
  // Nome e amostra digitados em cada cor; só "Salvar cor" grava (E6).
  const [nomes, setNomes] = useState<Record<string, NomeDaCor>>({});
  const [novaCor, setNovaCor] = useState("");
  const [nomeAberto, setNomeAberto] = useState<string | null>(null);
  const [aberta, setAberta] = useState<string | null>(cores[0]?.id ?? null);
  const [dadosAbertos, setDadosAbertos] = useState(false);
  const [resultado, setResultado] = useState<Resultado>({});
  const [voltou, setVoltou] = useState(false);
  const [ocupado, iniciar] = useTransition();

  // Dados da peça como estão no banco: diz se há o que salvar. Pelo ref, e não por id: o Next mantém escondida a tela do produto visitado antes.
  const formDados = useRef<HTMLFormElement>(null);
  const dadosSalvos = useRef<string>(null);
  useEffect(() => {
    if (dadosSalvos.current === null && formDados.current) dadosSalvos.current = assinar(new FormData(formDados.current));
  }, []);

  // Dados salvos (aqui ou em outro aparelho) chegam ao formulário por uma montagem nova, e só quando não há nada digitado sem salvar.
  const dadosDoBanco = JSON.stringify(dados);
  const [dadosNaTela, setDadosNaTela] = useState(dadosDoBanco);
  const montagemLida = useRef(dadosNaTela);
  useEffect(() => {
    if (montagemLida.current !== dadosNaTela) {
      montagemLida.current = dadosNaTela;
      dadosSalvos.current = assinar(new FormData(formDados.current!));
    } else if (!ocupado && dadosDoBanco !== dadosNaTela && assinar(new FormData(formDados.current!)) === dadosSalvos.current) {
      setDadosNaTela(dadosDoBanco);
    }
  }, [dadosDoBanco, dadosNaTela, ocupado]);

  // O que está no formulário agora, relido a cada mudança: diz se falta salvar e quais tamanhos estão escolhidos na tela.
  const [, reler] = useReducer((n: number) => n + 1, 0);
  const [naTela, setNaTela] = useState({ mudou: false, tamanhos: dados.tamanhos.join(",") });
  // eslint-disable-next-line react-hooks/exhaustive-deps -- lê o formulário depois de cada desenho; só muda o estado quando o valor lido mudou
  useEffect(() => {
    const form = new FormData(formDados.current!);
    const novo = { mudou: camposMudados(form, dadosSalvos.current).length > 0, tamanhos: String(form.get("tamanhos")) };
    if (novo.mudou !== naTela.mudou || novo.tamanhos !== naTela.tamanhos) setNaTela(novo);
  });

  const vencidas = cores.flatMap((c) => c.variantes).filter((v) => {
    const e = edicoes[v.id];
    return e?.respondida && (v.estoque !== e.visto.estoque || v.voltaEmBreve !== e.visto.voltaEmBreve);
  });
  if (vencidas.length) {
    const restam = { ...edicoes };
    for (const v of vencidas) delete restam[v.id];
    setEdicoes(restam);
  }

  // Cor recém-adicionada já abre, para receber as fotos.
  const ids = cores.map((c) => c.id);
  const [idsVistos, setIdsVistos] = useState(ids);
  if (ids.join() !== idsVistos.join()) {
    setIdsVistos(ids);
    const nova = ids.find((id) => !idsVistos.includes(id));
    if (nova) setAberta(nova);
  }

  const celula = (v: VarianteResumo): Celula => edicoes[v.id] ?? { estoque: String(v.estoque), volta: v.voltaEmBreve };

  // Compara com o banco: salvar a cor ou voltar ao valor original encerra a pendência sozinho.
  const nomePendente = (c: CorDoProduto) => c.id in nomes && (nomes[c.id].nome.trim() !== c.nome || nomes[c.id].hex !== c.hex);

  function mudar(v: VarianteResumo, parte: Partial<Celula>) {
    const visto = edicoes[v.id]?.visto ?? v;
    const { estoque, volta } = { ...celula(v), ...parte };
    const n = lerEstoque(estoque);
    const restam = { ...edicoes };
    // Igual ao valor atual do banco (o que o campo passa a mostrar): deixa de ser mudança. "Volta em breve" só conta com 0 peças.
    if (n === v.estoque && (n > 0 || volta === v.voltaEmBreve)) delete restam[v.id];
    else restam[v.id] = { estoque, volta, visto };
    setEdicoes(restam);
  }

  // Estoque primeiro, dados depois: assim o aviso de tirar tamanho já conta com as peças recém-digitadas.
  // Uma recusa de um lado não impede o outro, e cada um diz o próprio resultado.
  function salvar(confirmados: string[] = []) {
    setResultado({});
    setVoltou(false);
    const editadas = cores.filter(nomePendente).map((c) => c.id);
    const coresPendentes = novaCor.trim() ? [...editadas, NOVA] : editadas;
    const itens: ItemEstoque[] = [];
    for (const cor of cores) {
      for (const v of cor.variantes) {
        const e = edicoes[v.id];
        if (!e) continue;
        const estoque = lerEstoque(e.estoque);
        if (estoque === null) {
          setAberta(cor.id);
          setResultado({ erros: ["O estoque precisa ser um número inteiro de 0 a 99999."], coresPendentes });
          return;
        }
        itens.push({ id: v.id, estoque, voltaEmBreve: estoque === 0 && e.volta, esperado: e.visto.estoque });
      }
    }
    const form = new FormData(formDados.current!);
    const assinatura = assinar(form);
    const mudados = camposMudados(form, dadosSalvos.current);
    const dadosMudaram = mudados.length > 0;
    if (editadas.length) mostrarNome(editadas[0]);
    if (!itens.length && !dadosMudaram) {
      setResultado(coresPendentes.length ? { coresPendentes } : { ok: "Nenhuma alteração para salvar." });
      return;
    }

    iniciar(async () => {
      const ok: string[] = [];
      const erros: string[] = [];
      let aviso: EstadoDados;
      if (itens.length) {
        try {
          const r = await salvarEstoque(produtoId, itens);
          setEdicoes((atual) => ({ ...atual, ...Object.fromEntries(itens.map((i) => [i.id, { ...edicoes[i.id], respondida: true }])) }));
          if (r?.ok) ok.push(r.ok);
          else {
            const erro = r?.erro ?? "";
            erros.push(/estoque/i.test(erro) ? erro : `O estoque não foi salvo. ${erro}`.trim());
          }
        } catch {
          erros.push("Não foi possível salvar o estoque. Tente novamente.");
        }
      }
      if (dadosMudaram) {
        form.set("confirmados", confirmados.join(","));
        form.set("mudados", mudados.join(","));
        try {
          const r = await salvarDados(undefined, form);
          if (r?.ok) {
            dadosSalvos.current = assinatura;
            ok.push("Dados da peça salvos.");
            setVoltou(r.voltou === true);
          } else {
            setDadosAbertos(true);
            if (r?.aviso) aviso = r;
            else erros.push(`Os dados da peça não foram salvos. ${r?.erro ?? ""}`);
          }
        } catch {
          erros.push("Não foi possível salvar os dados da peça. Tente novamente.");
        }
      }
      setResultado({ ok: ok.join(" "), erros, aviso, coresPendentes });
    });
  }

  const temPendencia = () =>
    Object.values(edicoes).some((e) => !e.respondida) || cores.some(nomePendente) || novaCor.trim() !== "" || camposMudados(new FormData(formDados.current!), dadosSalvos.current).length > 0;

  // Foco no botão, e não no campo: o teclado do celular cobriria o aviso.
  async function mostrarNome(corId: string) {
    flushSync(() => { setAberta(corId); setNomeAberto(corId); });
    const painel = document.getElementById(`nome-${corId}`);
    painel?.querySelector("button")?.focus({ preventScroll: true });
    await Promise.allSettled([painel, document.getElementById(`cor-${corId}`)].flatMap((e) => e?.getAnimations().map((a) => a.finished) ?? []));
    painel?.scrollIntoView({ block: "center" });
  }

  // O foco vai na hora; a rolagem espera a abertura terminar, porque a grade desce com ela. No centro, fica longe da barra fixa.
  async function mudarTamanhos() {
    flushSync(() => setDadosAbertos(true));
    const grade = formDados.current?.querySelector("fieldset");
    grade?.querySelector("button")?.focus({ preventScroll: true });
    await Promise.allSettled(document.getElementById(`painel-${idForm}`)?.getAnimations().map((a) => a.finished) ?? []);
    grade?.scrollIntoView({ block: "center" });
  }

  const falta = faltaParaPublicar({ tamanhos: dados.tamanhos, temCorComFoto: cores.some((c) => c.fotos.length > 0) });
  const publicado = status === "publicado";
  const idForm = `dados-${produtoId}`;
  const faltaSalvar = !ocupado && (naTela.mudou || Object.values(edicoes).some((e) => !e.respondida));
  // O "salvo" anterior deixa de valer quando ela muda algo; com recusa ou pergunta na tela, ele diz o que foi salvo da última vez.
  const okVale = !faltaSalvar || Boolean(resultado.erros?.length || resultado.aviso);
  const faltaSalvarCor = cores.filter((c) => resultado.coresPendentes?.includes(c.id) && nomePendente(c)).map((c) => c.nome);
  if (resultado.coresPendentes?.includes(NOVA) && novaCor.trim()) faltaSalvarCor.push(novaCor.trim());

  return (
    <>
      <div className="-mx-2 rounded-cartao border border-linha bg-branco px-3 lg:mx-0 lg:px-4">
        <button
          type="button" aria-expanded={dadosAbertos} aria-controls={`painel-${idForm}`} onClick={() => setDadosAbertos((v) => !v)}
          className="flex min-h-[60px] w-full items-center gap-3 py-2 text-left"
        >
          <Tag size={22} strokeWidth={1.5} aria-hidden className="shrink-0 text-menu" />
          <span className="min-w-0 flex-1">
            <span className="block font-medium">Dados da peça</span>{" "}
            <span className="block text-sm/[1.35] text-tinta-2">Nome, código, categoria, preço, descrição e destaque</span>
          </span>
          <ChevronDown size={20} strokeWidth={1.5} aria-hidden className={`shrink-0 ${dadosAbertos ? "rotate-180" : ""}`} />
        </button>
        <Recolhivel id={`painel-${idForm}`} aberto={dadosAbertos}>
          <FormularioDados
            key={dadosNaTela} {...dados} ref={formDados} formId={idForm} onEnviar={() => salvar()} aoMudar={reler}
            aoMudarGrade={() => setResultado((r) => ({ ...r, aviso: undefined }))}
          />
        </Recolhivel>
        {/* Com os dados abertos, os tamanhos já estão à vista no formulário. */}
        {dadosAbertos ? null : (
          <div className="flex min-h-[60px] items-center gap-3 border-t border-linha py-2">
            <Ruler size={22} strokeWidth={1.5} aria-hidden className="shrink-0 text-menu" />
            <p className="min-w-0 flex-1">
              <span className="block font-medium">Tamanhos</span>
              <span className="block break-words text-sm/[1.35] text-tinta-2">{naTela.tamanhos.replaceAll(",", ", ") || "Nenhum tamanho escolhido."}</span>
            </p>
            <button type="button" onClick={mudarTamanhos} className="inline-flex min-h-11 items-center font-medium underline underline-offset-[3px]">
              Mudar<span className="sr-only"> tamanhos</span>
            </button>
          </div>
        )}
      </div>

      <section aria-labelledby={`cores-${produtoId}`} className="flex flex-col gap-2.5">
        <h2 id={`cores-${produtoId}`} className="flex items-center gap-2 font-semibold">
          <Palette size={22} strokeWidth={1.5} aria-hidden className="shrink-0 text-menu" />
          Cores <span className="ml-auto text-sm font-normal text-tinta-2">{cores.length}</span>
        </h2>
        {cores.length ? (
          <ul className="-mx-2 flex flex-col gap-2.5 lg:mx-0">
            {cores.map((c) => (
              <CartaoCor
                key={c.id} produtoId={produtoId} lojaId={lojaId} cor={c} tamanhos={dados.tamanhos} salvando={ocupado}
                aberto={aberta === c.id} onAbrir={() => setAberta(aberta === c.id ? null : c.id)}
                nomeDaCor={nomes[c.id] ?? c} onMudarNome={(n) => setNomes((atual) => ({ ...atual, [c.id]: n }))}
                editandoNome={nomeAberto === c.id} onEditarNome={() => setNomeAberto(nomeAberto === c.id ? null : c.id)}
                celula={celula} onMudar={mudar} aoResultado={(r: EstadoCor) => setVoltou(r?.voltou === true)}
              />
            ))}
          </ul>
        ) : <p className="text-sm text-tinta-2">Cadastre os tamanhos e ao menos uma cor para controlar o estoque.</p>}
        <FormNovaCor produtoId={produtoId} primeira={cores.length === 0} nome={novaCor} onMudarNome={setNovaCor} />
      </section>

      <section aria-labelledby={`revista-${produtoId}`} className="-mx-2 flex flex-col gap-3 rounded-cartao border border-linha bg-branco p-3 lg:mx-0 lg:p-4">
        <div className="flex items-center justify-between gap-3">
          <h2 id={`revista-${produtoId}`} className="flex items-center gap-2 font-semibold"><BookOpen size={22} strokeWidth={1.5} aria-hidden className="shrink-0 text-menu" />Na revista</h2>
          <PilulaPublicacao publicado={publicado} />
        </div>
        {publicado ? null : <p className="text-sm text-tinta-2">{falta ?? "As clientes ainda não veem esta peça."}</p>}
        <BotaoPublicar produtoId={produtoId} publicado={publicado} temPendencia={temPendencia} />
      </section>

      {/* Longe do publicar, para um toque errado não cair no outro. */}
      <div className="-mx-2 mt-4 border-x border-t border-x-transparent border-t-linha px-3 pb-2 pt-4 lg:mx-0 lg:px-4">
        <BotaoApagar id={produtoId} />
      </div>

      {/* Acima das abas de baixo no celular (56px). O ::after cobre o vão que as abas deixam quando somem com o teclado aberto. */}
      <div className="sticky bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-10 -mx-5 -mb-6 flex flex-col gap-2 border-t border-linha bg-papel px-5 py-3 after:absolute after:inset-x-0 after:top-full after:h-14 after:bg-papel lg:bottom-0 lg:mx-0 lg:-mb-8 lg:px-0 lg:after:hidden">
        {voltou ? <p role="status" className="text-sm text-pendente">Produto voltou para rascunho porque ficou sem foto ou sem tamanho.</p> : null}
        {resultado.ok && okVale ? <p role="status" className="text-sm text-ok">{resultado.ok}</p> : null}
        {resultado.erros?.map((e) => <p key={e} role="alert" className="text-sm text-erro">{e}</p>)}
        {faltaSalvarCor.length ? <p role="alert" className="text-sm text-pendente">Falta tocar em Salvar cor em {faltaSalvarCor.join(", ")}.</p> : null}
        {resultado.aviso ? (
          <div role="alert" className="flex items-center justify-between gap-3 text-sm">
            <p>{resultado.aviso.aviso}</p>
            <Botao variante="secundario" tamanho="compacto" disabled={ocupado} onClick={() => salvar(resultado.aviso?.perdidos)}>Confirmar</Botao>
          </div>
        ) : null}
        <div className="flex items-center gap-4">
          {faltaSalvar ? <span className="shrink-0 text-sm font-medium text-pendente">Falta salvar</span> : null}
          <Botao type="submit" form={idForm} disabled={ocupado} className="flex-1 lg:flex-none">{ocupado ? "Salvando..." : "Salvar produto"}</Botao>
        </div>
      </div>
    </>
  );
}
