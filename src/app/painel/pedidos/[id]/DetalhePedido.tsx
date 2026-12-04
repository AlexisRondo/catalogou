"use client";

import { useState, useTransition, type ReactNode } from "react";
import { Cartao } from "@/components/painel/Cartao";
import { caminhoVersao, urlPublica } from "@/lib/fotos-url";
import { Botao, classeBotao } from "@/components/ui/Botao";
import { useConfirmar, type OpcoesConfirmar } from "@/components/ui/DialogoConfirmar";
import type { Estado } from "../../../(conta)/acoes";
import { alterarItem, cancelarPedido, confirmarPedido, reativarPedido } from "../acoes";

export type Situacao = "pendente" | "expirado" | "confirmado" | "cancelado";
export type ItemPedido = {
  id: string; removida: boolean; codigo: string | null; foto: string | null; produto: string; cor: string; tamanho: string;
  precoUnitario: string; valor: string; quantidade: number;
  estoque: number | null; // só em pendente e expirado, e só quando a variante ainda existe
};
const qtdMudou = (i: ItemPedido, digitada: string) => digitada.trim() !== String(i.quantidade);
type Executar = (f: () => Promise<Estado>, aviso?: OpcoesConfirmar) => void;

function Item({ item, qtd, setQtd, editavel, ocupado, executar }: {
  item: ItemPedido; qtd: string; setQtd: (v: string) => void; editavel: boolean; ocupado: boolean; executar: Executar;
}) {
  const valida = /^\d{1,3}$/.test(qtd.trim());
  const mudou = qtdMudou(item, qtd);
  const erroQtd = mudou && !valida ? "A quantidade precisa ser um número inteiro de 0 a 999." : undefined;
  const nome = `${item.produto} ${item.cor} ${item.tamanho}`;
  const avisoRemover: OpcoesConfirmar = {
    titulo: "Remover item?",
    texto: `Remover ${item.produto} · ${item.cor} · ${item.tamanho} do pedido? Não dá para desfazer.`,
    rotuloConfirmar: "Remover", perigo: true,
  };
  const salvar = (q: number) => executar(() => alterarItem(item.id, q), q === 0 ? avisoRemover : undefined);

  return (
    <li className="flex flex-col gap-3 border-b border-linha py-3">
      {/* Celular: foto, texto e total. PC (lg): foto, texto, "qtd × preço" e total em colunas. */}
      <div className="grid grid-cols-[48px_1fr_auto] items-center gap-x-3 text-sm lg:grid-cols-[48px_1fr_120px_110px]">
        {item.foto ? (
          <img src={urlPublica(caminhoVersao(item.foto, 160))} alt="" width={48} height={60} className="row-span-4 h-[60px] w-12 rounded-campo border border-linha bg-mesa object-cover object-top lg:row-span-3" />
        ) : (
          <span className="row-span-4 flex h-[60px] w-12 items-center justify-center rounded-campo border border-dashed border-borda-campo px-1 text-center text-[10px] leading-tight text-tinta-2 lg:row-span-3">
            Sem foto
          </span>
        )}
        <p className="col-start-2 font-medium leading-snug">{item.codigo ? `${item.codigo} · ` : ""}{item.produto}</p>
        <p className="col-start-2 text-tinta-2">{item.cor}, {item.tamanho}</p>
        <p className="col-start-2 row-start-3 text-tinta-2 lg:col-start-3 lg:row-span-3 lg:row-start-1 lg:text-right">{item.quantidade} × {item.precoUnitario}</p>
        {item.estoque !== null ? (
          <p className={`col-start-2 row-start-4 lg:row-start-3 ${item.estoque < item.quantidade ? "text-erro" : "text-tinta-2"}`}>Tem {item.estoque} no estoque</p>
        ) : null}
        <p className="col-start-3 row-span-4 row-start-1 text-right font-semibold lg:col-start-4 lg:row-span-3">{item.valor}</p>
      </div>
      {item.removida ? <p className="text-sm text-erro">Este produto não existe mais — remova para confirmar.</p> : null}
      {editavel ? (
        <div className="flex flex-wrap items-center gap-x-3 text-sm">
          <label className="flex items-center gap-2">
            Quantidade
            <input
              aria-label={`Quantidade ${nome}`} inputMode="numeric" value={qtd} onChange={(e) => setQtd(e.target.value)}
              aria-invalid={erroQtd ? true : undefined}
              className={`min-h-11 w-16 rounded-campo border bg-branco px-3 text-base text-tinta focus:border-tinta ${erroQtd ? "border-erro" : "border-borda-campo"}`}
            />
          </label>
          {mudou && valida ? <Botao variante="secundario" tamanho="compacto" disabled={ocupado} onClick={() => salvar(Number(qtd))}>Salvar</Botao> : null}
          <Botao variante="texto" disabled={ocupado} aria-label={`Remover ${nome}`} className="ml-auto !text-sm" onClick={() => salvar(0)}>Remover</Botao>
          {erroQtd ? <p role="alert" className="basis-full text-sm text-erro">{erroQtd}</p> : null}
        </div>
      ) : null}
    </li>
  );
}

export function DetalhePedido({ pedidoId, situacao, numero, topo, itens, pecas, total, aviso }: {
  pedidoId: string; situacao: Situacao; numero: string; topo: ReactNode; itens: ItemPedido[]; pecas: number; total: string;
  aviso?: { rotulo: string; href: string };
}) {
  // Quantidades digitadas. `de`: a que estava salva; quando ela muda (aqui ou em outro aparelho), o digitado deixa de valer.
  const [qtds, setQtds] = useState<Record<string, { texto: string; de: number }>>({});
  const qtdDe = (i: ItemPedido) => (qtds[i.id]?.de === i.quantidade ? qtds[i.id].texto : String(i.quantidade));
  const [msg, setMsg] = useState<Estado>();
  const [ocupado, iniciar] = useTransition();
  const [confirmar, dialogo] = useConfirmar();

  async function executar(f: () => Promise<Estado>, aviso?: OpcoesConfirmar) {
    if (aviso && !(await confirmar(aviso))) return;
    setMsg(undefined);
    iniciar(async () => {
      try {
        setMsg(await f());
      } catch {
        setMsg({ erro: "Não foi possível concluir. Tente novamente." });
      }
    });
  }

  const confirmarVenda = () =>
    itens.some((i) => qtdMudou(i, qtdDe(i)))
      ? setMsg({ erro: "Você mudou uma quantidade. Toque em Salvar antes de confirmar." })
      : executar(() => confirmarPedido(pedidoId));

  const cancelar = () =>
    executar(() => cancelarPedido(pedidoId), {
      titulo: "Cancelar este pedido?",
      texto: situacao === "confirmado" ? "As peças voltam ao estoque." : "Não dá para desfazer.",
      rotuloConfirmar: "Cancelar pedido", rotuloCancelar: "Manter", perigo: true,
    });

  // O aviso leva o que está salvo: com uma quantidade digitada e não salva, ele espera.
  const podeAvisar = situacao !== "pendente" || !itens.some((i) => qtdMudou(i, qtdDe(i)));

  return (
    <>
      <Cartao className="flex flex-col gap-4 lg:border-0 lg:bg-transparent lg:p-0">
        <article aria-label={`Pedido ${numero}`} className="flex flex-col gap-4">
          {topo}
          <ul className="flex flex-col border-t border-linha">
            {itens.map((i) => (
              <Item
                key={i.id} item={i} qtd={qtdDe(i)} setQtd={(texto) => setQtds((atual) => ({ ...atual, [i.id]: { texto, de: i.quantidade } }))}
                editavel={situacao === "pendente"} ocupado={ocupado} executar={executar}
              />
            ))}
          </ul>
          <p className="flex justify-between text-[17px] font-semibold lg:text-lg">
            <span>{pecas} {pecas === 1 ? "peça" : "peças"}</span><span>{total}</span>
          </p>
          {aviso && podeAvisar ? (
            <a
              href={aviso.href} target="_blank" rel="noopener noreferrer"
              className={situacao === "confirmado" ? classeBotao() : `${classeBotao("secundario", "compacto")} self-start`}
            >
              {aviso.rotulo}
            </a>
          ) : null}

          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between lg:gap-6">
            {situacao !== "cancelado" ? (
              <button
                type="button" disabled={ocupado} onClick={cancelar}
                className="inline-flex min-h-11 items-center justify-center self-center font-medium text-erro underline disabled:opacity-45 max-lg:order-last lg:self-auto lg:whitespace-nowrap"
              >
                Cancelar pedido
              </button>
            ) : null}
            {situacao === "pendente" || situacao === "expirado" ? (
              <div className="flex flex-col-reverse gap-2 text-center lg:flex-row lg:items-center lg:gap-4 lg:text-left">
                {situacao === "pendente" ? <p className="text-sm text-tinta-2">Ao confirmar, {pecas === 1 ? "a peça sai" : `as ${pecas} peças saem`} do estoque.</p> : null}
                {situacao === "pendente" ? (
                  <Botao disabled={ocupado} onClick={confirmarVenda}>Confirmar pedido</Botao>
                ) : (
                  <Botao disabled={ocupado} onClick={() => executar(() => reativarPedido(pedidoId))}>Reativar pedido</Botao>
                )}
              </div>
            ) : null}
          </div>
          {situacao === "confirmado" ? <p className="text-sm text-tinta-2">Ao cancelar, as peças voltam ao estoque.</p> : null}
          {situacao === "cancelado" ? <p className="text-sm text-tinta-2">Pedido cancelado.</p> : null}
          {msg?.erro ? <p role="alert" className="text-sm text-erro">{msg.erro}</p> : null}
          {msg?.ok ? <p role="status" className="text-sm text-ok">{msg.ok}</p> : null}
        </article>
      </Cartao>
      {dialogo}
    </>
  );
}
