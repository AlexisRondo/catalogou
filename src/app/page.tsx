import type { Metadata, Viewport } from "next";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { MarcaPalavra } from "@/components/marca/Marca";
import { classeBotao } from "@/components/ui/Botao";
import { EtiquetaStatus } from "@/components/ui/EtiquetaStatus";
import { RevistaHome } from "./_home/RevistaHome";
import capa from "./_home/fotos/capa.webp";
import peca from "./_home/fotos/peca.webp";

export const metadata: Metadata = {
  title: "Catalogou",
  description: "Catálogo digital em formato de revista para lojistas do Brás. A cliente folheia, monta o pedido e envia pelo WhatsApp.",
};

// cover: o pé com "Criar minha revista" respeita a área segura (env(safe-area-inset-*)).
export const viewport: Viewport = { viewportFit: "cover" };

// Home "Folheie para entender" (Fase 13, home.html opção B): uma revista curta de 5 páginas que mostra uma venda, da revista ao
// painel. As fotos são arquivos do projeto (D9): a home não depende do Supabase. O pedido #0042 é ilustração, não depoimento.
export default function Home() {
  return (
    <div className="mx-auto flex h-dvh min-h-[560px] w-full max-w-[480px] flex-col md:max-w-[540px] bg-mesa pt-[env(safe-area-inset-top)]">
      <header className="flex h-14 flex-none items-center justify-between pr-3 pl-5 md:pr-7 md:pl-10">
        <Link href="/" aria-label="Catalogou, página inicial" className="inline-flex min-h-11 items-center">
          <MarcaPalavra altura={26} />
        </Link>
        <Link href="/entrar" className="inline-flex min-h-11 items-center px-3 font-medium underline underline-offset-3">Entrar</Link>
      </header>

      {/* Um filho por página (display: contents, para o conteúdo seguir o flex da folha que a RevistaHome desenha). */}
      <RevistaHome>
        <div className="contents">
          <div className="relative min-h-0 flex-[1_1_440px] max-h-[440px] md:max-h-none">
            <Image src={capa} alt="Modelo com conjunto vinho de regata e short" fill preload sizes="(min-width: 768px) 460px, (min-width: 480px) 456px, calc(100vw - 24px)" className="object-cover object-top" />
          </div>
          <div className="flex-none px-[22px] pt-[22px] pb-6">
            <h1 className="font-titulo text-[34px]/[1.05] font-medium! tracking-[-.01em] text-balance">Sua loja do Brás em forma de revista</h1>
            <p className="mt-2 text-[15px] text-tinta-2">Passe as páginas para ver como uma venda acontece.</p>
          </div>
        </div>

        <div className="contents">
          <Texto titulo="A cliente folheia no celular">Cada peça tem foto grande, cores e tamanhos. Ela vê na hora o que tem e o que acabou.</Texto>
          <Palco>
            <div className="grid grid-cols-[128px_1fr] items-start gap-3.5">
              <Image src={peca} alt="Conjunto de frio marrom café" sizes="128px" className="h-40 w-32 object-cover object-top" />
              <div>
                <b className="block text-[15px]/[1.3] font-semibold">Conjunto de frio malha canelada</b>
                <p className="mt-0.5 mb-2.5 text-[15px] tabular-nums">R$ 220,00</p>
                <div aria-hidden="true" className="mb-2.5 flex flex-wrap gap-1.5">
                  <Tamanho ultimas>M</Tamanho>
                  <Tamanho className="border-tinta bg-tinta text-papel">G</Tamanho>
                  <Tamanho>GG</Tamanho>
                  <Tamanho className="border-transparent bg-tinta/7 text-tinta-3 line-through">G1</Tamanho>
                </div>
                <EtiquetaStatus status="disponivel" />
              </div>
            </div>
            <p className="text-sm/[1.4] text-tinta-2">&quot;Disponível&quot;, &quot;Últimas 3 unidades&quot;, &quot;Esgotado&quot; e &quot;Volta em breve&quot; mudam sozinhos com o seu estoque.</p>
          </Palco>
        </div>

        <div className="contents">
          <Texto titulo="Ou pergunta para a assistente">Ela conhece as peças da sua loja e responde a qualquer hora.</Texto>
          <Palco>
            <p className="max-w-[84%] self-end rounded-2xl rounded-br-[4px] bg-tinta px-3.5 py-2.5 text-[15px]/[1.4] text-papel">Tem o conjunto de frio marrom café no GG?</p>
            <p className="max-w-[84%] rounded-2xl rounded-bl-[4px] border border-linha bg-branco px-3.5 py-2.5 text-[15px]/[1.4]">Tem sim. Separei aqui para você ver:</p>
            <div className="grid grid-cols-[64px_1fr] gap-3 rounded-campo border border-linha bg-branco p-2.5">
              <Image src={peca} alt="" sizes="64px" className="h-20 w-16 object-cover object-top" />
              <div>
                <b className="block text-[15px]/[1.3] font-semibold">Conjunto de frio malha canelada</b>
                <p className="mt-0.5 mb-1.5 text-[15px] tabular-nums">Marrom café, GG, R$ 220,00</p>
                <EtiquetaStatus status="disponivel" />
              </div>
            </div>
            <p className="text-sm/[1.4] text-tinta-2">A assistente só mostra peças que você cadastrou.</p>
          </Palco>
        </div>

        <div className="contents">
          <Texto titulo="O pedido chega pronto no seu WhatsApp">Com número, peças, cor, tamanho e total. Sem precisar perguntar nada.</Texto>
          <Palco>
            <div className="rounded-[8px_8px_8px_2px] border border-linha bg-branco px-4 pt-3.5 pb-2.5 text-[15px]/[1.5] tabular-nums">
              <b>Pedido #0042</b>, Rondo Wear<br />Luana Prado
              <div className="my-2 grid gap-1.5 border-y border-linha py-2">
                <div className="flex justify-between gap-3"><span>2 Conjunto de frio, Marrom café, GG</span><span className="whitespace-nowrap">R$ 440,00</span></div>
                <div className="flex justify-between gap-3"><span>1 Conjunto alfaiataria, Marsala, G2</span><span className="whitespace-nowrap">R$ 110,00</span></div>
              </div>
              <div className="flex justify-between font-semibold"><span>3 peças</span><span>R$ 550,00</span></div>
              <span className="mt-1 block text-right text-xs text-tinta-3">10:05</span>
            </div>
          </Palco>
        </div>

        <div className="contents">
          <Texto titulo="Você confirma no painel">O estoque só desconta quando você confirma. Pedido sem resposta expira em 36 horas.</Texto>
          <Palco>
            <div className="grid gap-1 rounded-campo border border-linha bg-branco px-4 py-3.5 tabular-nums">
              <span className="flex justify-between font-medium"><span>#0042 Luana Prado</span><span>R$ 550,00</span></span>
              <span className="flex items-center justify-between text-sm text-tinta-2">
                <span>3 peças, chegou 10:05</span>
                <span className="inline-flex items-center rounded-pilula bg-pendente-fundo px-[9px] py-1 text-xs/[1.2] font-medium whitespace-nowrap text-pendente">Expira em 35h</span>
              </span>
            </div>
            <div aria-hidden="true" className="grid h-[52px] place-items-center rounded-pilula bg-destaque font-semibold text-sobre-destaque">Confirmar pedido</div>
          </Palco>
        </div>
      </RevistaHome>

      <div className="sticky bottom-0 flex-none bg-mesa px-4 pt-1 md:px-10 pb-[max(20px,env(safe-area-inset-bottom))]">
        <Link href="/cadastro" className={`${classeBotao()} w-full`}>Criar minha revista</Link>
      </div>
    </div>
  );
}

// Repetição real: Texto e Palco (4) e Tamanho (4) se repetem nas páginas da revista.
function Texto({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <div className="flex-none px-[22px] pt-6">
      <h2 className="font-titulo text-[26px]/[1.15] font-semibold text-balance">{titulo}</h2>
      <p className="mt-2 text-[15px] text-tinta-2">{children}</p>
    </div>
  );
}

function Palco({ children }: { children: ReactNode }) {
  return <div className="flex min-h-0 flex-1 flex-col justify-center gap-2.5 px-[22px] pt-5 pb-[22px]">{children}</div>;
}

function Tamanho({ children, ultimas = false, className = "border-borda-campo" }: { children: ReactNode; ultimas?: boolean; className?: string }) {
  return (
    <span className={`relative grid h-10 min-w-10 place-items-center rounded-pilula border px-1.5 text-[15px] font-medium ${className}`}>
      {children}
      {ultimas && <span className="absolute top-0.5 right-0.5 size-1.5 rounded-pilula bg-ultimas" />}
    </span>
  );
}

