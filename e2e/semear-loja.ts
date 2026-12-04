// Loja de demonstração reutilizável (E2E e Lighthouse): lojista confirmada + loja aprovada + 4 categorias + 31 produtos
// com 2–3 cores, grade P M G GG, estoques variados e fotos WebP reais nos 3 tamanhos (1200, 800 e 160) no Storage local.
// `minima`: uma categoria e um produto sem destaque, publicado há 60 dias (loja com uma revista só).
//
// Sem chave service_role: o usuário e os dados entram por SQL como `postgres` (banco local) e as fotos sobem pela sessão
// da própria lojista, com a anon key (política de Storage da dona). Autocontido: o script de Lighthouse também o importa.
import { chromium } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { Client } from "pg";

const DB_URL = "postgresql://postgres:postgres@127.0.0.1:54322/postgres"; // só o banco local
export const SENHA_SEMENTE = "Senha1234e2e";
const TAMANHOS = ["P", "M", "G", "GG"];

export type CorSemeada = { id: string; nome: string; hex: string; estoque: Record<string, number> };
export type ProdutoSemeado = { id: string; nome: string; categoria: string; destaque: boolean; novidade: boolean; preco: number; cores: CorSemeada[] };
/** Uma revista da loja: endereço, título e rótulos das páginas em ordem ("capa", "produto:<nome>", "final"). */
export type RevistaSemeada = { slug: string; titulo: string; paginas: string[] };
export type LojaSemeada = {
  lojaId: string; slug: string; nome: string; email: string; senha: string; produtos: ProdutoSemeado[];
  /** Na ordem da loja: Destaques, Novidades e as categorias. */
  revistas: RevistaSemeada[];
  /** `/<slug>/<revista>?p=N` da página do produto; sem `revista`, a da categoria dele. */
  enderecoDoProduto: (nome: string, revista?: string) => string;
};

const PALETA = [
  { nome: "Preto", hex: "#1c1a17" }, { nome: "Branco", hex: "#f2efe9" }, { nome: "Rosa", hex: "#d98fa0" },
  { nome: "Vinho", hex: "#6e1f2f" }, { nome: "Azul", hex: "#2f4f7f" }, { nome: "Verde", hex: "#3f6b4f" },
  { nome: "Caramelo", hex: "#b9763f" }, { nome: "Bege", hex: "#d8c3a5" }, { nome: "Vermelho", hex: "#b3261e" },
  { nome: "Lilás", hex: "#9a82b5" },
];
const CATEGORIAS = ["Vestidos", "Blusas", "Calças", "Conjuntos"];
const ADJETIVOS = ["Midi", "Floral", "Canelado", "Linho", "Plissado", "Alfaiataria", "Evasê"];
const ESTOQUES = [12, 0, 3, 25, 1, 7, 0, 4, 9, 2, 15, 0];

type PlanoProduto = {
  nome: string; categoria: number; descricao: string; preco: number; destaque: boolean; diasPublicado: number;
  cores: { paleta: number; estoque: { quantidade: number; volta?: boolean }[]; fotos?: number }[];
};

// Produtos fixos que os testes usam pelo nome + 28 genéricos com estoques cíclicos (0, 1–4, ≥5, "volta em breve").
// Na loja mínima, só o Vestido Aurora.
function planejar(minima: boolean): PlanoProduto[] {
  const descricao = "Peça leve e confortável, ótima para o dia a dia e para o fim de semana. Tecido macio, caimento solto e acabamento reforçado. Combina com tudo.";
  const especiais: PlanoProduto[] = [
    {
      nome: "Vestido Aurora", categoria: 0, descricao, preco: 12990, destaque: false, diasPublicado: 60,
      cores: [
        { paleta: 0, estoque: [{ quantidade: 2 }, { quantidade: 30 }, { quantidade: 0, volta: true }, { quantidade: 0 }] },
        { paleta: 2, estoque: [{ quantidade: 8 }, { quantidade: 8 }, { quantidade: 3 }, { quantidade: 0 }] },
      ],
    },
    {
      nome: "Blusa Zero", categoria: 1, descricao, preco: 7990, destaque: false, diasPublicado: 60,
      cores: [
        { paleta: 1, estoque: TAMANHOS.map(() => ({ quantidade: 8 })) },
        { paleta: 4, estoque: TAMANHOS.map(() => ({ quantidade: 8 })), fotos: 2 }, // a única cor com 2 fotos (visor)
      ],
    },
  ];
  if (minima) return especiais.slice(0, 1);
  const genericos: PlanoProduto[] = Array.from({ length: 28 }, (_, i) => {
    const categoria = i % 4;
    const tipo = ["Vestido", "Blusa", "Calça", "Conjunto"][categoria];
    return {
      nome: `${tipo} ${ADJETIVOS[Math.floor(i / 4)]}`,
      categoria,
      descricao,
      preco: 5990 + ((i * 1700) % 14000 - ((i * 1700) % 14000) % 100),
      destaque: i === 0 || i === 5 || i === 10,
      diasPublicado: i % 3 === 1 ? 1 + (i % 10) : 40, // 9 novidades (publicadas há menos de 14 dias)
      cores: Array.from({ length: 2 + (i % 2) }, (_, c) => ({
        paleta: (i + c * 3) % PALETA.length,
        estoque: TAMANHOS.map((_, t) => {
          const quantidade = ESTOQUES[(i * 4 + c * 3 + t) % ESTOQUES.length];
          return { quantidade, volta: quantidade === 0 && (i + c + t) % 3 === 0 };
        }),
      })),
    };
  });
  // Por último, para não mudar a página de nenhum outro: o único produto com todas as variantes sem estoque (sem "volta em breve").
  const esgotado: PlanoProduto = {
    nome: "Vestido Esgotado", categoria: 0, descricao, preco: 8990, destaque: false, diasPublicado: 40,
    cores: [{ paleta: 3, estoque: TAMANHOS.map(() => ({ quantidade: 0 })) }],
  };
  return [...especiais, ...genericos, esgotado];
}

// Mesma regra de montarRevistas e montarPaginas (src/lib/revista.ts), só para os testes saberem o endereço de cada página.
function revistasDaLoja(produtos: (ProdutoSemeado & { dias: number })[], categorias: string[]): RevistaSemeada[] {
  const porCategoria = [...produtos].sort((a, b) => categorias.indexOf(a.categoria) - categorias.indexOf(b.categoria));
  const lista = [
    { slug: "destaques", titulo: "Destaques", itens: porCategoria.filter((p) => p.destaque) },
    { slug: "novidades", titulo: "Novidades", itens: produtos.filter((p) => p.novidade).sort((a, b) => a.dias - b.dias) },
    ...categorias.map((c) => ({
      slug: c.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase(),
      titulo: c,
      itens: produtos.filter((p) => p.categoria === c),
    })),
  ];
  return lista.filter((r) => r.itens.length).map((r) => ({ slug: r.slug, titulo: r.titulo, paginas: ["capa", ...r.itens.map((p) => `produto:${p.nome}`), "final"] }));
}

async function comBanco<T>(fn: (c: Client) => Promise<T>): Promise<T> {
  const c = new Client({ connectionString: DB_URL });
  await c.connect();
  try {
    return await fn(c);
  } finally {
    await c.end();
  }
}

// URL e anon key (públicas) do Supabase local: do ambiente ou do .env.local (nunca a service_role).
function configSupabase(): { url: string; anon: string } {
  let url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  let anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) {
    const env = readFileSync(path.join(process.cwd(), ".env.local"), "utf8");
    const ler = (k: string) => env.match(new RegExp(`^${k}=(.+)$`, "m"))?.[1].trim();
    url = url || ler("NEXT_PUBLIC_SUPABASE_URL");
    anon = anon || ler("NEXT_PUBLIC_SUPABASE_ANON_KEY");
  }
  if (!url || !anon) throw new Error("Faltam NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY (.env.local).");
  return { url, anon };
}

async function entrarComoLojista(email: string, senha: string) {
  const { url, anon } = configSupabase();
  const supabase = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await supabase.auth.signInWithPassword({ email, password: senha });
  if (error) throw new Error(`Login da lojista de demonstração falhou: ${error.message}`);
  return supabase;
}

type Versoes = { principal: Buffer; m800: Buffer; m160: Buffer };

// Gera, no Chromium do Playwright (sem dependência de imagem), uma foto de "peça" por cor, em WebP 0.8 nos 3 tamanhos
// (lado maior 1200, 800 e 160; proporção 4:5). Textura de tecido para o tamanho de arquivo ser realista.
async function gerarFotos(hexes: string[]): Promise<Map<string, Versoes>> {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    const brutas = await page.evaluate(async (lista) => {
      const mulberry = (s: number) => () => {
        s = (s + 0x6d2b79f5) | 0;
        let t = Math.imul(s ^ (s >>> 15), 1 | s);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
      const paraBase64 = async (c: HTMLCanvasElement) => {
        const blob: Blob = await new Promise((ok) => c.toBlob((b) => ok(b!), "image/webp", 0.8));
        if (blob.type !== "image/webp") throw new Error("Chromium sem codificador WebP");
        const bytes = new Uint8Array(await blob.arrayBuffer());
        let s = "";
        for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
        return btoa(s);
      };
      const redimensionar = (origem: HTMLCanvasElement, largura: number, altura: number) => {
        const c = document.createElement("canvas");
        c.width = largura;
        c.height = altura;
        const ctx = c.getContext("2d")!;
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(origem, 0, 0, largura, altura);
        return c;
      };
      const saida: Record<string, { principal: string; m800: string; m160: string }> = {};
      for (const [n, hex] of lista.entries()) {
        const rnd = mulberry(1000 + n);
        const c = document.createElement("canvas");
        c.width = 960;
        c.height = 1200;
        const ctx = c.getContext("2d")!;
        // Fundo de estúdio.
        const fundo = ctx.createLinearGradient(0, 0, 0, 1200);
        fundo.addColorStop(0, "#efece6");
        fundo.addColorStop(1, "#cfc9bf");
        ctx.fillStyle = fundo;
        ctx.fillRect(0, 0, 960, 1200);
        // Peça: silhueta de vestido com a cor.
        ctx.beginPath();
        ctx.moveTo(380, 160);
        ctx.quadraticCurveTo(480, 230, 580, 160);
        ctx.lineTo(650, 520);
        ctx.quadraticCurveTo(740, 800, 800, 1120);
        ctx.lineTo(160, 1120);
        ctx.quadraticCurveTo(220, 800, 310, 520);
        ctx.closePath();
        ctx.fillStyle = hex;
        ctx.fill();
        ctx.save();
        ctx.clip();
        // Tecido: dobras e trama.
        for (let i = 0; i < 24; i++) {
          const x = 160 + rnd() * 640;
          const g = ctx.createLinearGradient(x - 40, 0, x + 40, 0);
          g.addColorStop(0, "rgba(0,0,0,0)");
          g.addColorStop(0.5, `rgba(${rnd() < 0.5 ? "255,255,255" : "0,0,0"},${0.06 + rnd() * 0.1})`);
          g.addColorStop(1, "rgba(0,0,0,0)");
          ctx.fillStyle = g;
          ctx.fillRect(x - 40, 140, 80, 1000);
        }
        for (let i = 0; i < 15000; i++) {
          ctx.strokeStyle = `rgba(${rnd() < 0.5 ? "255,255,255" : "0,0,0"},${0.03 + rnd() * 0.07})`;
          ctx.lineWidth = 1 + rnd() * 2;
          const x = 140 + rnd() * 680;
          const y = 140 + rnd() * 1000;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x + (rnd() - 0.5) * 18, y + (rnd() - 0.5) * 18);
          ctx.stroke();
        }
        ctx.restore();
        // Detalhe de média frequência (sobrevive à redução para 800 e 160).
        for (let i = 0; i < 3500; i++) {
          ctx.fillStyle = `rgba(${rnd() < 0.5 ? "255,255,255" : "0,0,0"},${0.04 + rnd() * 0.1})`;
          const r = 3 + rnd() * 9;
          ctx.beginPath();
          ctx.arc(rnd() * 960, rnd() * 1200, r, 0, 6.2832);
          ctx.fill();
        }
        // Grão leve de fotografia no fundo.
        for (let i = 0; i < 30000; i++) {
          ctx.fillStyle = `rgba(${rnd() < 0.5 ? "255,255,255" : "0,0,0"},${0.02 + rnd() * 0.05})`;
          ctx.fillRect(rnd() * 960, rnd() * 1200, 1 + rnd() * 2, 1 + rnd() * 2);
        }
        saida[hex] = {
          principal: await paraBase64(c),
          m800: await paraBase64(redimensionar(c, 640, 800)),
          m160: await paraBase64(redimensionar(c, 128, 160)),
        };
      }
      return saida;
    }, hexes);
    return new Map(
      Object.entries(brutas).map(([hex, v]) => [
        hex,
        { principal: Buffer.from(v.principal, "base64"), m800: Buffer.from(v.m800, "base64"), m160: Buffer.from(v.m160, "base64") },
      ]),
    );
  } finally {
    await browser.close();
  }
}

/** Remove a loja de demonstração: apaga os objetos do Storage (pela sessão dela) e o usuário (cascata leva loja e catálogo). */
export async function removerLoja(email: string, senha = SENHA_SEMENTE): Promise<void> {
  const nomes = await comBanco(async (c) =>
    (await c.query<{ name: string }>(
      `select o.name from storage.objects o
         join public.lojas l on o.name like l.id::text || '/%'
         join auth.users u on u.id = l.dono_id
        where o.bucket_id = 'fotos' and u.email = $1`,
      [email],
    )).rows.map((r) => r.name));
  if (nomes.length) {
    const supabase = await entrarComoLojista(email, senha);
    for (let i = 0; i < nomes.length; i += 100) {
      const { error } = await supabase.storage.from("fotos").remove(nomes.slice(i, i + 100));
      if (error) throw new Error(`Falha ao apagar fotos da loja de demonstração: ${error.message}`);
    }
  }
  await comBanco(async (c) => {
    await c.query("delete from public.lojas where dono_id in (select id from auth.users where email = $1)", [email]);
    await c.query("delete from auth.users where email = $1", [email]);
  });
}

export async function semearLoja(opcoes: { email: string; slug: string; nome?: string; senha?: string; minima?: boolean }): Promise<LojaSemeada> {
  const { email, slug } = opcoes;
  const categorias = opcoes.minima ? CATEGORIAS.slice(0, 1) : CATEGORIAS;
  const nome = opcoes.nome ?? "Moda Brás Demo";
  const senha = opcoes.senha ?? SENHA_SEMENTE;
  await removerLoja(email, senha); // idempotente: recomeça do zero se já existir

  const plano = planejar(opcoes.minima === true);
  const userId = randomUUID();
  const lojaId = randomUUID();

  // 1) Usuária confirmada, loja aprovada, categorias, produtos (rascunho), cores e estoques.
  const produtos = await comBanco(async (c) => {
    await c.query("begin");
    await c.query(
      `insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
                               created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change)
       values ('00000000-0000-0000-0000-000000000000', $1, 'authenticated', 'authenticated', $2, extensions.crypt($3, extensions.gen_salt('bf')), now(),
               '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', '')`,
      [userId, email, senha],
    );
    await c.query(
      `insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
       values (gen_random_uuid(), $1::uuid, $1::uuid::text, jsonb_build_object('sub', $1::uuid::text, 'email', $2::text, 'email_verified', true), 'email', now(), now(), now())`,
      [userId, email],
    );
    await c.query(
      `insert into public.lojas (id, dono_id, nome, slug, whatsapp, status, pedido_minimo_tipo, pedido_minimo_valor, informacoes, limite_ia_dia)
       values ($1, $2, $3, $4, '5511988887777', 'aprovada', 'pecas', 12, 'Atendemos de segunda a sábado, no Brás.', 300)`,
      [lojaId, userId, nome, slug],
    );
    const categoriaIds: string[] = [];
    for (const [ordem, nomeCat] of categorias.entries()) {
      const r = await c.query<{ id: string }>("insert into public.categorias (loja_id, nome, ordem) values ($1, $2, $3) returning id", [lojaId, nomeCat, ordem]);
      categoriaIds.push(r.rows[0].id);
    }
    const saida: (ProdutoSemeado & { dias: number })[] = [];
    for (const [ordem, p] of plano.entries()) {
      const r = await c.query<{ id: string }>(
        `insert into public.produtos (loja_id, categoria_id, nome, descricao, preco_centavos, destaque, ordem, tamanhos, publicado_em)
         values ($1, $2, $3, $4, $5, $6, $7, $8, now() - make_interval(days => $9::int)) returning id`,
        [lojaId, categoriaIds[p.categoria], p.nome, p.descricao, p.preco, p.destaque, ordem, TAMANHOS, p.diasPublicado],
      );
      const produtoId = r.rows[0].id;
      const cores: CorSemeada[] = [];
      for (const [corOrdem, cor] of p.cores.entries()) {
        const { nome: nomeCor, hex } = PALETA[cor.paleta];
        const rc = await c.query<{ id: string }>("insert into public.cores (loja_id, produto_id, nome, hex, ordem) values ($1, $2, $3, $4, $5) returning id", [lojaId, produtoId, nomeCor, hex, corOrdem]);
        const estoque: Record<string, number> = {};
        for (const [t, tam] of TAMANHOS.entries()) {
          const e = cor.estoque[t];
          estoque[tam] = e.quantidade;
          await c.query("update public.variantes set estoque = $1, volta_em_breve = $2 where cor_id = $3 and tamanho = $4", [e.quantidade, e.volta === true, rc.rows[0].id, tam]);
        }
        cores.push({ id: rc.rows[0].id, nome: nomeCor, hex, estoque });
      }
      saida.push({ id: produtoId, nome: p.nome, categoria: categorias[p.categoria], destaque: p.destaque, novidade: p.diasPublicado < 14, preco: p.preco, cores, dias: p.diasPublicado });
    }
    await c.query("commit");
    return saida;
  });

  // 2) Fotos: uma por cor (ou `fotos` do plano), 3 arquivos cada, enviados pela sessão da lojista.
  const imagens = await gerarFotos([...new Set(produtos.flatMap((p) => p.cores.map((c) => c.hex)))]);
  const supabase = await entrarComoLojista(email, senha);
  const trabalhos = produtos.flatMap((p, i) =>
    p.cores.flatMap((cor, c) => Array.from({ length: plano[i].cores[c].fotos ?? 1 }, (_, ordem) => ({ produtoId: p.id, cor, ordem }))));
  const fotos: { corId: string; caminho: string; ordem: number }[] = [];
  let proximo = 0;
  const enviar = async () => {
    while (proximo < trabalhos.length) {
      const { produtoId, cor, ordem } = trabalhos[proximo++];
      const base = `${lojaId}/${produtoId}/${cor.id}/${randomUUID()}`;
      const v = imagens.get(cor.hex)!;
      for (const [sufixo, buf] of [["", v.principal], ["-800", v.m800], ["-160", v.m160]] as const) {
        const { error } = await supabase.storage.from("fotos").upload(`${base}${sufixo}.webp`, buf, { contentType: "image/webp", cacheControl: "31536000", upsert: false });
        if (error) throw new Error(`Upload da foto falhou: ${error.message}`);
      }
      fotos.push({ corId: cor.id, caminho: `${base}.webp`, ordem });
    }
  };
  await Promise.all(Array.from({ length: 8 }, enviar));

  // 3) Registra as fotos e publica (a regra de publicação exige cor com foto e ao menos uma variante).
  await comBanco(async (c) => {
    await c.query("begin");
    for (const f of fotos) await c.query("insert into public.fotos (loja_id, cor_id, caminho, ordem) values ($1, $2, $3, $4)", [lojaId, f.corId, f.caminho, f.ordem]);
    await c.query("update public.produtos set status = 'publicado' where loja_id = $1", [lojaId]);
    await c.query("commit");
  });

  const revistas = revistasDaLoja(produtos, categorias);
  const enderecoDoProduto = (nomeProduto: string, revista?: string) => {
    const produto = produtos.find((p) => p.nome === nomeProduto);
    const r = revistas.find((x) => x.slug === (revista ?? revistas.find((y) => y.titulo === produto?.categoria)?.slug));
    const i = r?.paginas.indexOf(`produto:${nomeProduto}`) ?? -1;
    if (!r || i < 0) throw new Error(`Produto fora da revista semeada: ${nomeProduto} (${revista ?? "categoria"})`);
    return `/${slug}/${r.slug}?p=${i + 1}`;
  };
  return { lojaId, slug, nome, email, senha, produtos, revistas, enderecoDoProduto };
}
