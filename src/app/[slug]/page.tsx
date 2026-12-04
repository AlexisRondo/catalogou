// A resposta 404 com status HTTP real vem do proxy (loja inexistente ou não aprovada é reescrita para /vitrine/inexistente
// antes de renderizar) e é essa a garantia. O notFound() abaixo cobre só a corrida (loja saiu do ar entre o proxy e a página):
// como roda dentro do Suspense, nesse caso a resposta sai 200 com a tela de "não encontrada".
import { Suspense } from "react";
import { preconnect } from "react-dom";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { caminhoVersao, urlPublica } from "@/lib/fotos-url";
import { montarRevistas, type RevistaLoja } from "@/lib/revista";
import { slugValido } from "@/lib/rotas";
import { carregarRevista } from "@/lib/vitrine";
import { Vitrine } from "./Vitrine";

// Esta página atende /<slug> e /<slug>/<revista> ([revista]/page.tsx reexporta tudo daqui).
type Params = Promise<{ slug: string; revista?: string }>;

// Roda antes da primeira pintura: marca <html> quando o endereço pede uma página além da capa (?p=2…). O HTML do servidor sempre
// traz a capa; o CSS (globals.css, .pre-montagem) a esconde até hidratar, para ela não piscar antes da página pedida.
const MARCAR_LINK_COM_PAGINA = String.raw`if(/[?&]p=(?!0*1(?:&|$))\d/.test(location.search))document.documentElement.classList.add("com-p")`;

// Título, descrição e imagem de compartilhamento por loja; na revista, com o título e a capa dela. Slug inválido ou loja inexistente:
// sem consulta / sem metadados próprios (o 404 vem do proxy). carregarRevista é em cache (mesma entrada que a página usa), e `params`
// já adia o resto para a requisição, como o corpo da página.
export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug, revista: segmento } = await params;
  if (!slugValido(slug)) return {};
  const dados = await carregarRevista(slug);
  if (!dados) return {};
  const { nome, informacoes } = dados.loja;
  const texto = informacoes.replace(/\s+/g, " ").trim();
  const description = texto ? (texto.length > 150 ? `${texto.slice(0, 149).trimEnd()}…` : texto) : `Catálogo de ${nome}. Escolha as peças e envie o pedido pelo WhatsApp.`;
  const revistas = montarRevistas(dados);
  const revista = revistas.find((r) => r.slug === segmento);
  const title = revista ? `${revista.titulo} — ${nome}` : `${nome} — catálogo`;
  const foto = (revista ?? revistas[0])?.capa ?? null;
  const images = foto ? [urlPublica(caminhoVersao(foto, 800))] : undefined;
  return {
    title,
    description,
    openGraph: { title, description, type: "website", locale: "pt_BR", images },
    twitter: { card: images ? "summary_large_image" : "summary", title, description, images },
  };
}

export default function Page({ params }: { params: Params }) {
  // Fora do Suspense, para entrar no <head> do shell: as fotos vêm do Storage (outra origem) e a conexão abre antes dos dados.
  preconnect(new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!).origin);
  return (
    <Suspense fallback={null}>
      <Conteudo params={params} />
    </Suspense>
  );
}

// A revista é montada por requisição, dentro de Suspense: o shell (CSS, JS, preconnect) sai antes dos dados e o Next embute o payload
// uma vez só (sem `connection()` ele o embutia duas: HTML de 39 KB para 23 KB comprimido, Lighthouse Q8). Os dados continuam em cache.
async function Conteudo({ params }: { params: Params }) {
  await connection();
  const { slug, revista: segmento } = await params;
  // Slug fora do formato nunca chega ao cache (evita entradas "null" para URLs arbitrárias).
  if (!slugValido(slug)) notFound();
  const dados = await carregarRevista(slug);
  if (!dados) notFound();
  const { id, nome, whatsapp, informacoes, logo_caminho, cor_destaque, pedido_minimo_tipo, pedido_minimo_valor, assistente_ligada } = dados.loja;
  const revistas = montarRevistas(dados);
  // A revista do endereço, se existe; senão a única, quando há só uma. Sem revista (biblioteca, endereço que caiu), ?p= não vale.
  const revistaInicial: RevistaLoja | null = revistas.find((r) => r.slug === segmento) ?? (revistas.length === 1 ? revistas[0] : null);
  // Só o necessário vai para o cliente: cada produto uma vez; as revistas levam só os ids.
  return (
    <>
      {revistaInicial ? <script dangerouslySetInnerHTML={{ __html: MARCAR_LINK_COM_PAGINA }} /> : null}
      <Vitrine loja={{ id, slug, nome, whatsapp, informacoes, logo_caminho, cor_destaque, pedido_minimo_tipo, pedido_minimo_valor, assistente_ligada }} produtos={dados.produtos} revistas={revistas} />
    </>
  );
}
