import Link from "next/link";
import { classeBotao } from "@/components/ui/Botao";
import { caminhoVersao, urlPublica } from "@/lib/fotos-url";
import { Foto } from "../Foto";
import { rotuloModelos } from "./Capa";

export type CartaoRevista = { titulo: string; capa: string | null; slug: string; total: number };

// revista.md 1.2: capa pequena, título e modelos da próxima revista. Fica no pé da final (celular, e PC com a final à direita).
export function CartaoProxima({ cartao, onAbrir }: { cartao: CartaoRevista; onAbrir: (slug: string) => void }) {
  return (
    <button type="button" onClick={() => onAbrir(cartao.slug)} className="grid min-h-11 w-full grid-cols-[64px_1fr] items-center gap-3.5 py-2 text-left">
      {cartao.capa ? (
        // eslint-disable-next-line @next/next/no-img-element -- miniatura de 160px já pronta no Storage
        <img src={urlPublica(caminhoVersao(cartao.capa, 160))} alt="" width={64} height={80} loading="lazy" decoding="async" draggable={false} className="h-20 w-16 bg-mesa object-cover" />
      ) : (
        <span aria-hidden="true" className="h-20 w-16 bg-destaque" />
      )}
      <span className="flex min-w-0 flex-col">
        <span className="text-sm/[1.4] text-tinta-2">Próxima revista</span>
        <span className="font-titulo text-[22px]/[1.15] font-semibold break-words">{cartao.titulo}</span>
        <span className="text-sm/[1.4] text-tinta-2">{rotuloModelos(cartao.total)}</span>
      </span>
    </button>
  );
}

// PC com a final à esquerda (revista.md 1.2): o cartão ocupa sozinho a página da direita, como a capa da próxima revista: a foto
// na altura toda, junto da lombada, e a legenda no alto da outra coluna (protótipo da Fase 13, .capa-proxima, como ele aparece).
export function CapaProxima({ cartao, onAbrir }: { cartao: CartaoRevista; onAbrir: (slug: string) => void }) {
  return (
    <button type="button" onClick={() => onAbrir(cartao.slug)} className="grid h-full w-full grid-cols-[minmax(0,1fr)_44%] items-start text-left focus-visible:-outline-offset-4 xl:grid-cols-[minmax(0,1fr)_50%]">
      <span className="relative h-full overflow-hidden bg-destaque">
        {cartao.capa ? <Foto caminho={cartao.capa} alt="" className="absolute inset-0 h-full w-full object-[50%_30%]" /> : null}
      </span>
      <span className="flex flex-col px-8 pt-5 pb-7">
        <span className="text-sm/[1.4] text-tinta-2">Próxima revista</span>
        <span className="font-titulo text-[32px]/[1.1] font-medium break-words">{cartao.titulo}</span>
        <span className="text-sm/[1.4] text-tinta-2">{rotuloModelos(cartao.total)}</span>
      </span>
    </button>
  );
}

// revista.md 1.2 e protótipo da Fase 13 (.final): tudo centralizado; nome da loja, convite, "Chamar no WhatsApp" (D7) e
// "Informações da loja" (se houver) no meio; o cartão "Próxima revista" (se couber nesta página) e "Feito com Catalogou" no pé.
// Celular: 56px de margem dos lados, para as setas (área de 44px a 10px da borda) nunca cobrirem o texto, e 40px embaixo, acima
// dos pontos.
export function PaginaFinal({ nome, whatsapp, informacoes, cartao, onAbrir }: {
  nome: string; whatsapp: string; informacoes: string; cartao: CartaoRevista | null; onAbrir: (slug: string) => void;
}) {
  const texto = informacoes.trim();
  return (
    <div className="flex h-full touch-pan-y touch-pinch-zoom flex-col items-center overflow-y-auto px-14 pt-6 pb-10 text-center lg:px-10 lg:pb-5">
      <div className="my-auto flex flex-col items-center gap-3.5">
        <h2 className="font-titulo text-[28px]/[1.1] font-medium break-words">{nome}</h2>
        <p className="max-w-[26ch] text-[15px]/[1.5] text-tinta-2">Ficou com dúvida sobre alguma peça? Fale direto com a loja.</p>
        <a
          href={`https://wa.me/${whatsapp.replace(/\D/g, "")}`}
          target="_blank"
          rel="noopener noreferrer"
          className={`${classeBotao("secundario")} px-4! text-[15px]! font-medium! whitespace-nowrap`}
        >
          Chamar no WhatsApp
        </a>
        {texto ? (
          <section aria-labelledby="info-loja" className="mt-3 max-w-[40ch]">
            <h3 id="info-loja" className="text-base/[1.4] font-semibold">Informações da loja</h3>
            <p className="mt-1 text-[15px]/[1.5] whitespace-pre-line text-tinta-2">{texto}</p>
          </section>
        ) : null}
      </div>
      {cartao ? <div className="mt-6 w-full max-w-80"><CartaoProxima cartao={cartao} onAbrir={onAbrir} /></div> : null}
      <Link href="/" prefetch={false} className="mt-3 inline-flex min-h-11 items-center text-[13px]/[1.2] text-tinta-3 underline-offset-2 hover:underline">
        Feito com Catalogou
      </Link>
    </div>
  );
}
