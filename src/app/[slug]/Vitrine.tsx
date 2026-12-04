"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { DadosCarrinho } from "@/lib/carrinho";
import { paramPorIndice } from "@/lib/navegacao";
import type { RevistaLoja } from "@/lib/revista";
import type { ProdutoRevista } from "@/lib/vitrine";
import { recarregarProdutos } from "./acoes";
import { abrirEndereco, useEndereco, voltarParaBiblioteca } from "./historico";
import { Biblioteca } from "./Biblioteca";
import { Revista, type LojaRevista, type SelecaoProduto } from "./Revista";
import { ProvedorCarrinho } from "./carrinho/ProvedorCarrinho";

const CHAVE_FONTES = "fontes-liberadas";

// Tela da vitrine em /<slug> e /<slug>/<revista> (revista.md 1.3). Fica montada ao trocar de revista: o endereço muda pelo
// histórico (historico.ts), sem buscar a página de novo, e carrinho, escolhas de cor e tamanho e chat continuam.
// A revista vem sempre do endereço atual (no servidor, do caminho pedido).
export function Vitrine({ loja, produtos: doServidor, revistas }: { loja: LojaRevista; produtos: ProdutoRevista[]; revistas: RevistaLoja[] }) {
  const { pedido_minimo_tipo, pedido_minimo_valor } = loja;
  // Depois de "o que mudou" no envio, os produtos recarregados (preço e status atuais) valem no lugar dos da página.
  const [recarregados, setRecarregados] = useState<ProdutoRevista[] | null>(null);
  const produtos = recarregados ?? doServidor;
  const recarregar = useCallback(async () => {
    const novos = await recarregarProdutos(loja.slug);
    if (novos) setRecarregados(novos);
  }, [loja.slug]);
  // O carrinho confere ids, estoque e preço com todas as peças da loja (cada produto uma vez, mesmo em várias revistas).
  const dadosCarrinho = useMemo<DadosCarrinho>(
    () => ({ loja: { pedido_minimo_tipo, pedido_minimo_valor }, produtos }),
    [produtos, pedido_minimo_tipo, pedido_minimo_valor],
  );
  const [selecoes, setSelecoes] = useState<Record<string, SelecaoProduto>>({});
  const onSelecao = useCallback((produtoId: string, selecao: SelecaoProduto) => setSelecoes((atual) => ({ ...atual, [produtoId]: selecao })), []);

  // As fontes da web (~53 KB) só são pedidas depois do evento `load` (a foto principal e o JS já chegaram): antes disso competem com
  // a foto (o LCP, na revista e na Banca) pela banda (Q8). O texto aparece de imediato com a fonte do sistema; o plano B de
  // 2,5 s cobre um `load` que demora. Já liberadas nesta sessão (a fonte está no cache do navegador): libera na hora nas próximas
  // visitas e navegações.
  const [fontesLiberadas, setFontesLiberadas] = useState(false);
  useEffect(() => {
    const liberar = () => {
      setFontesLiberadas(true);
      try {
        sessionStorage.setItem(CHAVE_FONTES, "1");
      } catch {} // armazenamento bloqueado: só perde o atalho
    };
    let jaLiberadas = false;
    try {
      jaLiberadas = sessionStorage.getItem(CHAVE_FONTES) === "1";
    } catch {}
    const planoB = setTimeout(liberar, 2500);
    if (jaLiberadas || document.readyState === "complete") liberar();
    else window.addEventListener("load", liberar, { once: true });
    return () => {
      clearTimeout(planoB);
      window.removeEventListener("load", liberar);
    };
  }, []);

  const { caminho, p } = useEndereco();
  const segmento = caminho.split("/")[2] || null;
  const doEndereco = segmento === null ? null : (revistas.find((r) => r.slug === segmento) ?? null);
  const unica = revistas.length === 1 ? revistas[0] : null;
  // revista.md 1.3 e D4: revista que não existe e o link antigo /<slug>?p=N (com mais de uma revista) caem em /<slug>, endereço limpo.
  const enderecoInvalido = (segmento !== null && !doEndereco) || (segmento === null && p !== null && !unica);
  useEffect(() => {
    if (enderecoInvalido) abrirEndereco(`/${loja.slug}`, "substituir");
  }, [enderecoInvalido, loja.slug]);

  // Revista do endereço; sem ela (/<slug> com mais de uma revista, ou nenhuma revista), a Banca.
  const revista = doEndereco ?? unica;

  // D3: a Banca volta com a capa da última revista vista em foco; "‹ Revistas" volta pelo histórico só se a entrada atual
  // veio da Banca (marca no histórico, historico.ts), senão empilha /<slug>.
  const [ultimaRevista, setUltimaRevista] = useState<string | null>(null);
  if (revista && revista.slug !== ultimaRevista) setUltimaRevista(revista.slug);

  const onAbrirRevista = useCallback((slug: string, pagina = 0) => {
    abrirEndereco(`/${loja.slug}/${slug}${pagina > 0 ? `?p=${paramPorIndice(pagina)}` : ""}`, "substituir");
  }, [loja.slug]);
  const onAbrirDaBiblioteca = useCallback((slug: string) => abrirEndereco(`/${loja.slug}/${slug}`, "empilhar", true), [loja.slug]);
  const onVoltar = useCallback(() => voltarParaBiblioteca(`/${loja.slug}`), [loja.slug]);

  return (
    <ProvedorCarrinho lojaId={loja.id} dados={dadosCarrinho} recarregar={recarregar}>
      {/* display: contents: só troca as variáveis de fonte (globals.css, .fontes-pendentes), sem caixa no layout. */}
      <div className={fontesLiberadas ? "contents" : "contents fontes-pendentes"}>
        {revista ? (
          <Revista
            loja={loja}
            revista={revista}
            revistas={revistas}
            produtos={produtos}
            param={enderecoInvalido ? null : p}
            selecoes={selecoes}
            onSelecao={onSelecao}
            onAbrirRevista={onAbrirRevista}
            onVoltar={unica ? null : onVoltar}
          />
        ) : (
          <Biblioteca
            loja={loja}
            revistas={revistas}
            revistaEmFoco={ultimaRevista}
            onAbrir={onAbrirDaBiblioteca}
          />
        )}
      </div>
    </ProvedorCarrinho>
  );
}
