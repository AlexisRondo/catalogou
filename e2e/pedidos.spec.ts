import { expect, test, type Browser, type BrowserContext, type Locator, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import path from "node:path";
import { SEM_ROLAGEM, SENHA, comBanco, entrar, limpar, novoId } from "./apoio";
import { removerLoja, semearLoja, type LojaSemeada } from "./semear-loja";
import { mensagemPedido, type ItemMensagem } from "../src/lib/pedido";
import { dataDoDia } from "../src/lib/pedidos-dia";
import { formatarPreco } from "../src/lib/preco";

// Loja própria (sem pedido mínimo, para os testes montarem carrinhos pequenos) e testes em série: o número do pedido é por loja.
let loja: LojaSemeada;
const MOBILE = { width: 360, height: 740 };

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  test.setTimeout(180_000);
  const id = novoId();
  loja = await semearLoja({ email: `e2e-${id}@example.test`, slug: `e2e-${id}`, nome: `Moda Pedidos ${id}`, senha: SENHA });
  await comBanco((c) => c.query("update public.lojas set pedido_minimo_tipo = null, pedido_minimo_valor = null where id = $1", [loja.lojaId]));
});

test.afterAll(async () => {
  test.setTimeout(120_000);
  if (loja) await removerLoja(loja.email, loja.senha);
  await limpar();
});

const produto = (nome: string) => loja.produtos.find((p) => p.nome === nome)!;
const barra = (page: Page) => page.getByRole("button", { name: /Ver carrinho/ });
const botaoAdicionar = (page: Page | Locator) => page.getByRole("button", { name: /^Adiciona[dr]/ });
const mais = (page: Page | Locator, t: string) => page.getByRole("group", { name: "Tamanho", exact: true }).getByRole("button", { name: `Aumentar ${t}`, exact: true });

// Todo contexto aberto é fechado no afterEach, mesmo quando o teste falha no meio.
const abertos: BrowserContext[] = [];
test.afterEach(async () => {
  await Promise.all(abertos.splice(0).map((c) => c.close().catch(() => {})));
});

async function novaCliente(browser: Browser): Promise<Page> {
  const contexto = await browser.newContext({ baseURL: "http://127.0.0.1:3000", viewport: MOBILE, isMobile: true, hasTouch: true }); // toque: com mouse seria o layout de PC
  abertos.push(contexto);
  return contexto.newPage();
}

// A primeira cor de cada produto (Branco na Blusa Zero, Preto no Vestido Aurora) é a que abre selecionada.
async function adicionar(page: Page, nomeProduto: string, tam: string, vezes: number) {
  await page.goto(loja.enderecoDoProduto(nomeProduto));
  await expect(page.locator('[data-virada="atual"]')).toBeVisible(); // a página à vista só existe depois de hidratar
  for (let i = 0; i < vezes; i++) await mais(page, tam).click();
  await botaoAdicionar(page).click();
}

async function abrirDados(page: Page) {
  await barra(page).click();
  await page.getByRole("dialog", { name: "Seu carrinho" }).getByRole("button", { name: "Enviar pedido" }).click();
}

async function preencher(page: Page, whatsapp: string, completo = true) {
  const folha = page.getByRole("dialog");
  await folha.getByLabel("Nome").fill("Maria Cliente");
  await folha.getByLabel("WhatsApp").fill(whatsapp);
  if (completo) {
    await folha.getByLabel(/^Cidade/).fill("Goiânia");
    await folha.getByLabel("UF").selectOption("GO");
    await folha.getByLabel(/^Observação/).fill("Entregar na sexta");
  }
}

/** Intercepta e aborta a ida ao wa.me (nenhum WhatsApp abre no teste); devolve as URLs que o carrinho tentou abrir. */
async function interceptarWhatsapp(page: Page): Promise<string[]> {
  const urls: string[] = [];
  await page.route(/^https:\/\/wa\.me\//, (rota) => {
    urls.push(rota.request().url());
    return rota.abort("aborted");
  });
  return urls;
}

const contarPedidos = (whatsapp?: string) =>
  comBanco(async (c) => {
    const r = whatsapp
      ? await c.query<{ n: string }>("select count(*) n from public.pedidos where loja_id = $1 and cliente_whatsapp = $2", [loja.lojaId, whatsapp])
      : await c.query<{ n: string }>("select count(*) n from public.pedidos where loja_id = $1", [loja.lojaId]);
    return Number(r.rows[0].n);
  });

const estoqueDe = (nomeProduto: string, cor: string, tam: string) =>
  comBanco(async (c) =>
    (await c.query<{ estoque: number }>(
      "select v.estoque from public.variantes v join public.cores c on c.id = v.cor_id where c.produto_id = $1 and c.nome = $2 and v.tamanho = $3",
      [produto(nomeProduto).id, cor, tam],
    )).rows[0].estoque);

test("fluxo completo: cliente envia, lojista confirma, estoque cai e a revista mostra o novo status", async ({ browser }) => {
  const cliente = await novaCliente(browser);
  const urls = await interceptarWhatsapp(cliente);
  await adicionar(cliente, "Blusa Zero", "P", 5);
  await adicionar(cliente, "Vestido Aurora", "M", 1);
  await expect(barra(cliente)).toContainText("6 peças");
  await abrirDados(cliente);
  await preencher(cliente, "(11) 91234-5678");
  // Fechar e reabrir a folha não apaga o formulário.
  await cliente.getByRole("button", { name: "Fechar carrinho" }).click();
  await abrirDados(cliente);
  await expect(cliente.getByRole("dialog").getByLabel("Nome")).toHaveValue("Maria Cliente");
  await expect(cliente.getByRole("dialog").getByLabel(/^Observação/)).toHaveValue("Entregar na sexta");
  await cliente.getByRole("button", { name: "Enviar pelo WhatsApp" }).click();

  await expect(cliente.getByRole("heading", { name: "Seu pedido #0001 está pronto" })).toBeVisible();
  const link = await cliente.getByRole("link", { name: "Abrir WhatsApp" }).getAttribute("href");
  const blusa = produto("Blusa Zero").preco;
  const vestido = produto("Vestido Aurora").preco;
  const esperada = mensagemPedido({
    numero: 1,
    lojaNome: loja.nome,
    cliente: { nome: "Maria Cliente", whatsapp: "5511912345678", cidade: "Goiânia", uf: "GO", observacao: "Entregar na sexta" },
    itens: [
      { produto_codigo: null, produto_nome: "Blusa Zero", cor_nome: "Branco", tamanho: "P", quantidade: 5, preco_centavos: blusa },
      { produto_codigo: null, produto_nome: "Vestido Aurora", cor_nome: "Preto", tamanho: "M", quantidade: 1, preco_centavos: vestido },
    ] satisfies ItemMensagem[],
  });
  const url = new URL(link!);
  expect(url.origin + url.pathname).toBe("https://wa.me/5511988887777");
  expect(url.searchParams.get("text")).toBe(esperada);
  expect(esperada).toContain(`Total: 6 peças · ${formatarPreco(5 * blusa + vestido)}`);
  expect(urls).toEqual([link]); // a navegação automática foi para o mesmo link, e foi interceptada

  // Carrinho vazio e estoque ainda intacto (só desconta na confirmação).
  const itens = await cliente.evaluate((chave) => JSON.parse(localStorage.getItem(chave) ?? "[]") as unknown[], `carrinho:${loja.lojaId}`);
  expect(itens).toHaveLength(0);
  expect(await estoqueDe("Blusa Zero", "Branco", "P")).toBe(8);

  // A lojista confirma pelo painel.
  const painel = await novaCliente(browser);
  await entrar(painel, loja.email, loja.senha);
  await expect(painel).toHaveURL(/\/painel/);
  await painel.goto("/painel/pedidos");
  await painel.getByRole("link", { name: /#0001.*Maria Cliente/ }).click();
  const itemBlusa = painel.getByRole("listitem").filter({ hasText: "Blusa Zero" });
  await expect(itemBlusa.locator("img")).toHaveAttribute("src", /\/storage\/v1\/object\/public\/fotos\//);
  await expect(itemBlusa).toContainText("Branco, P");
  await expect(itemBlusa).toContainText(`5 × ${formatarPreco(blusa)}`);
  await expect(itemBlusa).toContainText(formatarPreco(5 * blusa));
  await expect(painel.getByRole("link", { name: "Avisar ajuste" })).toHaveCount(0); // nada foi ajustado
  await painel.getByRole("button", { name: "Confirmar pedido" }).click();
  await expect(painel.getByRole("status").filter({ hasText: "Pedido confirmado" })).toBeVisible();
  await expect(painel.getByRole("link", { name: "Avisar confirmação" })).toBeVisible();
  await expect(painel.getByRole("link", { name: "Avisar ajuste" })).toHaveCount(0);
  await painel.context().close();

  expect(await estoqueDe("Blusa Zero", "Branco", "P")).toBe(3);
  expect(await estoqueDe("Vestido Aurora", "Preto", "M")).toBe(29);

  // A revista recarregada mostra o novo status.
  await cliente.getByRole("button", { name: "Voltar para a revista" }).click();
  await cliente.goto(loja.enderecoDoProduto("Blusa Zero"));
  await expect(cliente.locator('[data-virada="atual"]')).toBeVisible();
  await expect(cliente.getByText("Últimas 3 unidades", { exact: true })).toBeVisible();
  await cliente.context().close();
});

test("tela de mudanças: lista preço e esgotado, não cria pedido e o reenvio usa o preço novo", async ({ browser }) => {
  const whatsapp = "5511922223333";
  const cliente = await novaCliente(browser);
  await interceptarWhatsapp(cliente);
  await adicionar(cliente, "Blusa Zero", "G", 1);
  await adicionar(cliente, "Vestido Aurora", "M", 1);
  const antes = await contarPedidos();

  // Com o carrinho montado, o preço do vestido sobe direto no banco e a lojista zera a blusa G pelo painel. O painel invalida
  // o cache da revista (uma escrita direta no banco não invalida): sem isso a recarga dos produtos antes do reenvio traria o preço velho.
  const precoAntigo = produto("Vestido Aurora").preco;
  const novoPreco = precoAntigo + 1000;
  await comBanco((c) => c.query("update public.produtos set preco_centavos = $1 where id = $2", [novoPreco, produto("Vestido Aurora").id]));
  const painel = await novaCliente(browser);
  await entrar(painel, loja.email, loja.senha);
  await expect(painel).toHaveURL(/\/painel/);
  await painel.goto(`/painel/produtos/${produto("Blusa Zero").id}`);
  await painel.getByLabel("Estoque Branco G", { exact: true }).fill("0");
  await painel.getByRole("button", { name: "Salvar produto" }).click();
  await expect(painel.getByRole("status").filter({ hasText: "Estoque salvo." })).toBeVisible();
  await painel.context().close();
  expect(await estoqueDe("Blusa Zero", "Branco", "G")).toBe(0);

  await abrirDados(cliente);
  await preencher(cliente, "(11) 92222-3333", false);
  await cliente.getByRole("button", { name: "Enviar pelo WhatsApp" }).click();

  const folha = cliente.getByRole("dialog");
  await expect(folha.getByRole("heading", { name: "Algumas peças mudaram enquanto você escolhia" })).toBeVisible();
  await expect(folha.getByText("Blusa Zero · Branco · G esgotou e saiu do pedido.")).toBeVisible();
  await expect(folha.getByText(`Vestido Aurora · Preto · M mudou de ${formatarPreco(precoAntigo)} para ${formatarPreco(novoPreco)}.`)).toBeVisible();
  expect(await contarPedidos()).toBe(antes);
  expect(await contarPedidos(whatsapp)).toBe(0);

  await folha.getByRole("button", { name: "Enviar pedido ajustado" }).click();
  await expect(folha.getByRole("heading", { name: /^Seu pedido #\d{4} está pronto$/ })).toBeVisible();
  const itens = await comBanco(async (c) =>
    (await c.query<{ produto_nome: string; preco_centavos: number; quantidade: number }>(
      `select i.produto_nome, i.preco_centavos, i.quantidade from public.pedido_itens i join public.pedidos p on p.id = i.pedido_id
        where p.loja_id = $1 and p.cliente_whatsapp = $2`,
      [loja.lojaId, whatsapp],
    )).rows);
  expect(itens).toEqual([{ produto_nome: "Vestido Aurora", preco_centavos: novoPreco, quantidade: 1 }]);
  await cliente.context().close();
});

// Sobe o preço direto no banco e salva um estoque pelo painel: o painel invalida o cache da revista (a escrita direta não).
async function subirPreco(browser: Browser, nomeProduto: string, rotuloEstoque: string, estoque: number) {
  const id = produto(nomeProduto).id;
  const antigo = await comBanco(async (c) =>
    (await c.query<{ preco: number }>("select preco_centavos preco from public.produtos where id = $1", [id])).rows[0].preco);
  const novo = antigo + 1000;
  await comBanco((c) => c.query("update public.produtos set preco_centavos = $1 where id = $2", [novo, id]));
  const painel = await novaCliente(browser);
  await entrar(painel, loja.email, loja.senha);
  await expect(painel).toHaveURL(/\/painel/);
  await painel.goto(`/painel/produtos/${id}`);
  await painel.getByRole("button", { name: new RegExp(`^${rotuloEstoque.split(" ")[1]}`) }).click(); // abre o cartão da cor (não é a primeira)
  await painel.getByLabel(rotuloEstoque, { exact: true }).fill(String(estoque));
  await painel.getByRole("button", { name: "Salvar produto" }).click();
  await expect(painel.getByRole("status").filter({ hasText: "Estoque salvo." })).toBeVisible();
  await painel.context().close();
  return { antigo, novo };
}

const itensDoPedido = (whatsapp: string) =>
  comBanco(async (c) =>
    (await c.query<{ produto_nome: string; preco_centavos: number; quantidade: number }>(
      `select i.produto_nome, i.preco_centavos, i.quantidade from public.pedido_itens i join public.pedidos p on p.id = i.pedido_id
        where p.loja_id = $1 and p.cliente_whatsapp = $2`,
      [loja.lojaId, whatsapp],
    )).rows);

// Envia, confere a tela de mudanças depois de a rede assentar, volta ao carrinho com o preço novo e reenvia por ele.
async function enviarComMudancaDePreco(cliente: Page, abrirCarrinho: () => Promise<void>, whatsapp: string, antigo: number, novo: number) {
  await abrirCarrinho();
  const folha = cliente.getByRole("dialog");
  await folha.getByRole("button", { name: "Enviar pedido" }).click();
  await preencher(cliente, whatsapp, false);
  await folha.getByRole("button", { name: "Enviar pelo WhatsApp" }).click();

  const aviso = folha.getByRole("heading", { name: "Algumas peças mudaram enquanto você escolhia" });
  await expect(aviso).toBeVisible();
  await expect(folha.getByText(`Vestido Aurora · Preto · M mudou de ${formatarPreco(antigo)} para ${formatarPreco(novo)}.`)).toBeVisible();
  await cliente.waitForLoadState("networkidle");
  await expect(aviso).toBeVisible();

  await folha.getByRole("button", { name: "Voltar ao carrinho" }).click();
  await expect(folha.getByRole("heading", { name: "Seu carrinho" })).toBeVisible();
  await expect(folha.locator("[data-linha]")).toContainText(formatarPreco(novo));
  await folha.getByRole("button", { name: "Enviar pedido" }).click();
  await folha.getByRole("button", { name: "Enviar pelo WhatsApp" }).click();
  await expect(folha.getByRole("heading", { name: /^Seu pedido #\d{4} está pronto$/ })).toBeVisible();
}

test("tela de mudanças na revista aberta pela Banca: continua à vista e o carrinho passa ao preço novo", async ({ browser }) => {
  const whatsapp = "5511966667777";
  const cliente = await novaCliente(browser);
  await interceptarWhatsapp(cliente);
  await cliente.addInitScript(() => localStorage.setItem("revista-dica-vista", "1"));
  await cliente.goto(`/${loja.slug}`);
  const banca = cliente.getByRole("list", { name: "Revistas da loja" });
  await expect(banca).toHaveAttribute("data-montada", "true"); // hidratada
  await banca.getByRole("link", { name: /^Abrir revista Vestidos, / }).click();
  await expect(cliente).toHaveURL(new RegExp(`/${loja.slug}/vestidos$`));
  await expect(cliente.locator('[data-virada="atual"]')).toBeVisible();
  expect(loja.enderecoDoProduto("Vestido Aurora")).toBe(`/${loja.slug}/vestidos?p=2`);
  await cliente.keyboard.press("ArrowRight");
  await expect(cliente).toHaveURL(/[?&]p=2$/);
  await mais(cliente, "M").click();
  await botaoAdicionar(cliente).click();
  await expect(barra(cliente)).toContainText("1 peça");

  const { antigo, novo } = await subirPreco(browser, "Vestido Aurora", "Estoque Rosa P", 7);
  await enviarComMudancaDePreco(cliente, () => barra(cliente).click(), "(11) 96666-7777", antigo, novo);
  expect(await itensDoPedido(whatsapp)).toEqual([{ produto_nome: "Vestido Aurora", preco_centavos: novo, quantidade: 1 }]);
  await cliente.context().close();
});

test("tela de mudanças depois de trocar de revista pela aba do PC: continua à vista e o carrinho passa ao preço novo", async ({ browser }) => {
  const whatsapp = "5511977778888";
  const contexto = await browser.newContext({ baseURL: "http://127.0.0.1:3000", viewport: { width: 1280, height: 800 } });
  abertos.push(contexto);
  const cliente = await contexto.newPage();
  await interceptarWhatsapp(cliente);
  await cliente.addInitScript(() => localStorage.setItem("revista-dica-vista", "1"));
  await cliente.goto(loja.enderecoDoProduto("Vestido Aurora"));
  await expect(cliente.locator('[data-virada="atual"]')).toBeVisible();
  const pagina = cliente.getByRole("region", { name: /: Vestido Aurora$/ }); // no PC a página aparece aos pares
  await mais(pagina, "M").click();
  await botaoAdicionar(pagina).click();
  const sacola = cliente.getByRole("button", { name: /^Abrir sacola, 1 peça/ });
  await expect(sacola).toBeVisible();
  await cliente.getByRole("navigation", { name: "Revistas" }).getByRole("button", { name: "Blusas", exact: true }).click();
  await expect(cliente).toHaveURL(new RegExp(`/${loja.slug}/blusas$`));

  const { antigo, novo } = await subirPreco(browser, "Vestido Aurora", "Estoque Rosa P", 6);
  await enviarComMudancaDePreco(cliente, () => sacola.click(), "(11) 97777-8888", antigo, novo);
  expect(await itensDoPedido(whatsapp)).toEqual([{ produto_nome: "Vestido Aurora", preco_centavos: novo, quantidade: 1 }]);
  await cliente.context().close();
});

test("concorrência: duas confirmações para a última peça, só uma passa e o estoque fica em 0", async () => {
  const blusa = produto("Blusa Zero");
  const montagem = await comBanco(async (c) => {
    const v = await c.query<{ id: string }>(
      "select v.id from public.variantes v join public.cores c on c.id = v.cor_id where c.produto_id = $1 and c.nome = 'Branco' and v.tamanho = 'GG'",
      [blusa.id],
    );
    await c.query("update public.variantes set estoque = 1 where id = $1", [v.rows[0].id]);
    const dono = await c.query<{ dono_id: string }>("select dono_id from public.lojas where id = $1", [loja.lojaId]);
    const ids: string[] = [];
    for (const [i, numero] of [101, 102].entries()) {
      const p = await c.query<{ id: string }>(
        `insert into public.pedidos (loja_id, numero, cliente_nome, cliente_whatsapp, chave, origem)
         values ($1, $2, $3, $4, gen_random_uuid(), 'e2e-concorrencia') returning id`,
        [loja.lojaId, numero, `Cliente ${i + 1}`, `551190000000${i}`],
      );
      await c.query(
        `insert into public.pedido_itens (loja_id, pedido_id, variante_id, produto_nome, cor_nome, tamanho, preco_centavos, quantidade, ordem)
         values ($1, $2, $3, 'Blusa Zero', 'Branco', 'GG', $4, 1, 0)`,
        [loja.lojaId, p.rows[0].id, v.rows[0].id, blusa.preco],
      );
      ids.push(p.rows[0].id);
    }
    return { pedidos: ids, dono: dono.rows[0].dono_id };
  });

  // Cada conexão é uma lojista logada (papel authenticated + claims) com a própria transação.
  const confirmar = (pedidoId: string) =>
    comBanco(async (c) => {
      await c.query("begin");
      try {
        await c.query("set local role authenticated");
        await c.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: montagem.dono, role: "authenticated" })]);
        const r = await c.query<{ r: { ok: boolean; motivo?: string } }>("select public.confirmar_pedido($1) as r", [pedidoId]);
        await c.query("commit");
        return r.rows[0].r;
      } catch (e) {
        await c.query("rollback");
        throw e;
      }
    });
  const resultados = await Promise.all(montagem.pedidos.map(confirmar));

  expect(resultados.filter((r) => r.ok)).toHaveLength(1);
  expect(resultados.find((r) => !r.ok)).toMatchObject({ ok: false, motivo: "faltas" });
  expect(await estoqueDe("Blusa Zero", "Branco", "GG")).toBe(0);
});

test("sem o segredo, a chamada direta à criar_pedido é recusada e não cria pedido", async () => {
  let url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  let anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) {
    const env = readFileSync(path.join(process.cwd(), ".env.local"), "utf8");
    const ler = (k: string) => env.match(new RegExp(`^${k}=(.+)$`, "m"))?.[1].trim();
    url = url || ler("NEXT_PUBLIC_SUPABASE_URL");
    anon = anon || ler("NEXT_PUBLIC_SUPABASE_ANON_KEY");
  }
  const antes = await contarPedidos();
  // Variante real, com estoque e preço certos: só o segredo errado pode barrar a chamada.
  const varianteId = await comBanco(async (c) =>
    (await c.query<{ id: string }>(
      "select v.id from public.variantes v join public.cores c on c.id = v.cor_id where c.produto_id = $1 and c.nome = 'Branco' and v.tamanho = 'M'",
      [produto("Blusa Zero").id],
    )).rows[0].id);
  const r = await fetch(`${url}/rest/v1/rpc/criar_pedido`, {
    method: "POST",
    headers: { apikey: anon!, Authorization: `Bearer ${anon}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      p_segredo: "segredo-errado",
      p_loja_id: loja.lojaId,
      p_chave: crypto.randomUUID(),
      p_origem: "e2e-sem-segredo",
      p_cliente: { nome: "Intrusa", whatsapp: "5511933334444", cidade: null, uf: null, observacao: null },
      p_itens: [{ variante_id: varianteId, quantidade: 1, preco_centavos: produto("Blusa Zero").preco }],
    }),
  });
  const corpo = (await r.json()) as { code?: string; message?: string };
  expect(r.status).toBe(401); // PostgREST mapeia o errcode 42501 para 401 quando o papel é anon (403 se autenticado)
  expect(corpo.code).toBe("42501");
  expect(corpo.message).toBe("nao_autorizado");
  expect(await contarPedidos()).toBe(antes);
  expect(await contarPedidos("5511933334444")).toBe(0);
});

test("dois toques seguidos em Enviar criam um só pedido", async ({ browser }) => {
  const whatsapp = "5511944445555";
  const cliente = await novaCliente(browser);
  await interceptarWhatsapp(cliente);
  await adicionar(cliente, "Blusa Zero", "M", 1);
  await abrirDados(cliente);
  await preencher(cliente, "(11) 94444-5555", false);
  // Dois cliques no mesmo instante, antes de o React desabilitar o botão.
  await cliente.getByRole("button", { name: "Enviar pelo WhatsApp" }).evaluate((b: HTMLButtonElement) => {
    b.click();
    b.click();
  });
  await expect(cliente.getByRole("heading", { name: /^Seu pedido #\d{4} está pronto$/ })).toBeVisible();
  expect(await contarPedidos(whatsapp)).toBe(1);
  await cliente.context().close();
});

// O próximo envio chega ao servidor, mas a resposta se perde no caminho (4G caiu).
async function perderProximaResposta(page: Page) {
  let perdida = false;
  await page.route("**/*", async (rota) => {
    if (perdida || !rota.request().headers()["next-action"]) return rota.fallback();
    perdida = true;
    await rota.fetch();
    await rota.abort();
  });
}
const SEM_CONEXAO = "Não conseguimos enviar. Confira sua conexão e tente de novo.";

test("resposta perdida ao enviar o pedido ajustado: tentar de novo não cria outro pedido", async ({ browser }) => {
  const cliente = await novaCliente(browser);
  await interceptarWhatsapp(cliente);
  await adicionar(cliente, "Vestido Aurora", "M", 5);
  const ajustar = (estoque: number) => comBanco((c) => c.query(
    "update public.variantes v set estoque = $1 from public.cores c where c.id = v.cor_id and c.produto_id = $2 and c.nome = 'Preto' and v.tamanho = 'M'",
    [estoque, produto("Vestido Aurora").id],
  ));
  const antes = await estoqueDe("Vestido Aurora", "Preto", "M");
  try {
    await ajustar(3);
    await abrirDados(cliente);
    await preencher(cliente, "(11) 95555-1111", false);
    await cliente.getByRole("button", { name: "Enviar pelo WhatsApp" }).click();
    const enviar = cliente.getByRole("button", { name: "Enviar pedido ajustado" });
    await expect(enviar).toBeEnabled();
    await perderProximaResposta(cliente);
    await enviar.click();
    await expect(cliente.getByText(SEM_CONEXAO)).toBeVisible();
    expect(await contarPedidos("5511955551111")).toBe(1);
    await enviar.click();
    await expect(cliente.getByRole("heading", { name: /^Seu pedido #\d{4} está pronto$/ })).toBeVisible();
    expect(await contarPedidos("5511955551111")).toBe(1);
  } finally {
    await ajustar(antes);
  }
});

test("resposta perdida e página recarregada: enviar o mesmo carrinho não cria outro pedido", async ({ browser }) => {
  const cliente = await novaCliente(browser);
  await interceptarWhatsapp(cliente);
  await adicionar(cliente, "Vestido Aurora", "M", 2);
  await abrirDados(cliente);
  await preencher(cliente, "(11) 95555-2222", false);
  await perderProximaResposta(cliente);
  await cliente.getByRole("button", { name: "Enviar pelo WhatsApp" }).click();
  await expect(cliente.getByText(SEM_CONEXAO)).toBeVisible();

  await cliente.reload();
  await expect(cliente.locator('[data-virada="atual"]')).toBeVisible();
  await abrirDados(cliente);
  await preencher(cliente, "(11) 95555-2222", false);
  await cliente.getByRole("button", { name: "Enviar pelo WhatsApp" }).click();
  await expect(cliente.getByRole("heading", { name: /^Seu pedido #\d{4} está pronto$/ })).toBeVisible();
  expect(await contarPedidos("5511955552222")).toBe(1);

  // A mensagem do WhatsApp pode não ter sido enviada: recarregar traz o pedido e o botão de volta, até a cliente fechar.
  const pronto = cliente.getByRole("dialog", { name: "Falta enviar no WhatsApp" });
  const link = await pronto.getByRole("link", { name: "Abrir WhatsApp" }).getAttribute("href");
  await cliente.reload();
  await expect(pronto.getByRole("heading", { name: /^Seu pedido #\d{4} está pronto$/ })).toBeVisible();
  await expect(pronto.getByRole("link", { name: "Abrir WhatsApp" })).toHaveAttribute("href", link!);
  await expect(pronto.getByRole("heading", { name: "Falta enviar no WhatsApp" })).toHaveCSS("outline-style", "none"); // o título recebe o foco, sem anel
  await pronto.getByRole("button", { name: "Voltar para a revista" }).click();
  await expect(pronto).toHaveCount(0);
  await cliente.reload();
  await expect(cliente.locator('[data-virada="atual"]')).toBeVisible();
  await expect(pronto).toHaveCount(0);

  // Pedido criado: o mesmo carrinho, montado de novo, é um pedido novo.
  await adicionar(cliente, "Vestido Aurora", "M", 2);
  await abrirDados(cliente);
  await preencher(cliente, "(11) 95555-2222", false);
  await cliente.getByRole("button", { name: "Enviar pelo WhatsApp" }).click();
  await expect(cliente.getByRole("heading", { name: /^Seu pedido #\d{4} está pronto$/ })).toBeVisible();
  expect(await contarPedidos("5511955552222")).toBe(2);
});

test("sinal cai ao abrir o carrinho: a revista avisa em português, e recarregar traz o carrinho de volta", async ({ browser }) => {
  const cliente = await novaCliente(browser);
  await adicionar(cliente, "Vestido Aurora", "M", 2);
  const codigo = "**/_next/static/**";
  await cliente.route(codigo, (rota) => rota.abort("internetdisconnected"));
  await barra(cliente).click();
  await expect(cliente.getByRole("heading", { name: "A revista não carregou" })).toBeVisible();
  await cliente.unroute(codigo);
  await cliente.getByRole("button", { name: "Recarregar a revista" }).click();
  await expect(barra(cliente)).toContainText("2 peças");
});

test("fechar o carrinho durante o envio não esconde o resultado", async ({ browser }) => {
  const cliente = await novaCliente(browser);
  await interceptarWhatsapp(cliente);
  await adicionar(cliente, "Vestido Aurora", "M", 1);
  await abrirDados(cliente);
  await preencher(cliente, "(11) 95555-3333", false);
  let soltar = () => {};
  const espera = new Promise<void>((ok) => { soltar = ok; });
  await cliente.route("**/*", async (rota) => {
    if (rota.request().headers()["next-action"]) await espera;
    await rota.fallback();
  });
  await cliente.getByRole("button", { name: "Enviar pelo WhatsApp" }).click();
  await expect(cliente.getByRole("button", { name: "Enviando…" })).toBeVisible();
  await expect(cliente.getByRole("button", { name: "Fechar carrinho" })).toBeDisabled();
  await cliente.keyboard.press("Escape");
  await cliente.keyboard.press("Escape");
  await cliente.mouse.click(180, 5); // fora da folha
  await expect(cliente.getByRole("button", { name: "Enviando…" })).toBeVisible();
  soltar();
  await expect(cliente.getByRole("heading", { name: /^Seu pedido #\d{4} está pronto$/ })).toBeVisible();
});

async function publicacao(painel: Page, acao: "Publicar na revista" | "Tirar da revista") {
  await painel.getByRole("button", { name: acao, exact: true }).click();
  await expect(painel.getByTestId("status-produto")).toHaveText(acao === "Publicar na revista" ? "Publicado" : "Rascunho");
}

test("aba antiga da revista não tira do carrinho a peça publicada depois", async ({ browser }) => {
  const painel = await lojista(browser);
  await painel.goto(`/painel/produtos/${produto("Blusa Zero").id}`);
  await publicacao(painel, "Tirar da revista");
  const antiga = await novaCliente(browser);
  await antiga.goto(loja.enderecoDoProduto("Vestido Aurora"));
  await expect(antiga.locator('[data-virada="atual"]')).toBeVisible();
  await publicacao(painel, "Publicar na revista");

  const nova = await antiga.context().newPage();
  await adicionar(nova, "Blusa Zero", "M", 1);
  await expect(barra(antiga)).toContainText("1 peça"); // a aba antiga busca os produtos atuais e reconhece a peça
  await expect(barra(nova)).toContainText("1 peça");
});

test("peça despublicada com a cliente na página dela: avisa no lugar de ficar em branco", async ({ browser }) => {
  const cliente = await novaCliente(browser);
  await adicionar(cliente, "Blusa Zero", "M", 1);
  const painel = await lojista(browser);
  await painel.goto(`/painel/produtos/${produto("Blusa Zero").id}`);
  await publicacao(painel, "Tirar da revista");
  await abrirDados(cliente);
  await preencher(cliente, "(11) 95555-4444", false);
  await cliente.getByRole("button", { name: "Enviar pelo WhatsApp" }).click();
  await expect(cliente.getByRole("heading", { name: "Algumas peças mudaram enquanto você escolhia" })).toBeVisible();
  await cliente.getByRole("button", { name: "Fechar carrinho" }).click();
  await expect(cliente.getByText("Esta peça saiu do catálogo.")).toBeVisible();
  await publicacao(painel, "Publicar na revista");
});

test("voltar ao painel atualiza o número de pedidos pendentes", async ({ browser }) => {
  const painel = await lojista(browser);
  const aba = painel.getByRole("navigation", { name: "Painel" }).getByRole("link", { name: /^Pedidos/ });
  const pendentes = () => comBanco(async (c) =>
    Number((await c.query<{ n: string }>("select count(*) n from public.pedidos where loja_id = $1 and status = 'pendente'", [loja.lojaId])).rows[0].n));
  await expect(aba).toBeVisible();
  await pedidoPeloBanco(210, [{ produto: "Vestido Aurora", cor: "Preto", tamanho: "M", quantidade: 1 }]);
  const agora = await pendentes();
  await painel.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(aba).toContainText(`${agora} pendentes`);
});

// Pedido pendente criado direto no banco (os limites por WhatsApp/IP da criar_pedido não valem para a montagem do teste).
async function pedidoPeloBanco(numero: number, itens: { produto: string; cor: string; tamanho: string; quantidade: number }[]): Promise<string> {
  return comBanco(async (c) => {
    const p = await c.query<{ id: string }>(
      `insert into public.pedidos (loja_id, numero, cliente_nome, cliente_whatsapp, chave, origem)
       values ($1, $2, 'Cliente Banco', $3, gen_random_uuid(), 'e2e-banco') returning id`,
      [loja.lojaId, numero, `55119${String(numero).padStart(8, "0")}`],
    );
    for (const [ordem, i] of itens.entries()) {
      const v = await c.query<{ id: string }>(
        "select v.id from public.variantes v join public.cores c on c.id = v.cor_id where c.produto_id = $1 and c.nome = $2 and v.tamanho = $3",
        [produto(i.produto).id, i.cor, i.tamanho],
      );
      await c.query(
        `insert into public.pedido_itens (loja_id, pedido_id, variante_id, produto_nome, cor_nome, tamanho, preco_centavos, quantidade, ordem)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [loja.lojaId, p.rows[0].id, v.rows[0].id, i.produto, i.cor, i.tamanho, produto(i.produto).preco, i.quantidade, ordem],
      );
    }
    return p.rows[0].id;
  });
}

async function lojista(browser: Browser): Promise<Page> {
  const painel = await novaCliente(browser);
  await entrar(painel, loja.email, loja.senha);
  await expect(painel).toHaveURL(/\/painel\/pedidos$/);
  return painel;
}

// Negativo do diálogo: espera 1,5s por qualquer POST (ação do servidor); só depois o banco é conferido como inalterado.
const houvePost = (pagina: Page) =>
  pagina.waitForRequest((r) => r.method() === "POST", { timeout: 1500 }).then(() => true, () => false);

test("cancelar pedido confirmado pelo diálogo: Manter não faz nada; Cancelar pedido devolve o estoque", async ({ browser }) => {
  const id = await pedidoPeloBanco(201, [{ produto: "Blusa Zero", cor: "Azul", tamanho: "M", quantidade: 2 }]);
  const painel = await lojista(browser);
  await painel.goto(`/painel/pedidos/${id}`);
  await painel.getByRole("button", { name: "Confirmar pedido" }).click();
  await expect(painel.getByRole("status").filter({ hasText: "Pedido confirmado" })).toBeVisible();
  expect(await estoqueDe("Blusa Zero", "Azul", "M")).toBe(6);

  const dialogo = painel.getByRole("dialog", { name: "Cancelar este pedido?" });
  await painel.getByRole("button", { name: "Cancelar pedido" }).click();
  await expect(dialogo).toContainText("As peças voltam ao estoque.");
  const enviouAcao = houvePost(painel);
  await dialogo.getByRole("button", { name: "Manter", exact: true }).click();
  await expect(dialogo).toBeHidden();
  expect(await enviouAcao).toBe(false);
  expect(await estoqueDe("Blusa Zero", "Azul", "M")).toBe(6);
  expect((await comBanco((c) => c.query<{ status: string }>("select status from public.pedidos where id = $1", [id]))).rows[0].status).toBe("confirmado");

  await painel.getByRole("button", { name: "Cancelar pedido" }).click();
  await dialogo.getByRole("button", { name: "Cancelar pedido", exact: true }).click();
  await expect(painel.getByRole("status").filter({ hasText: "Pedido cancelado" })).toBeVisible();
  expect(await estoqueDe("Blusa Zero", "Azul", "M")).toBe(8);
  expect((await comBanco((c) => c.query<{ status: string }>("select status from public.pedidos where id = $1", [id]))).rows[0].status).toBe("cancelado");
});

test("quantidade digitada e não salva: confirmar avisa e não desconta; salva, desconta a nova", async ({ browser }) => {
  const id = await pedidoPeloBanco(209, [{ produto: "Blusa Zero", cor: "Azul", tamanho: "M", quantidade: 5 }]);
  const antes = await estoqueDe("Blusa Zero", "Azul", "M");
  const painel = await lojista(browser);
  await painel.goto(`/painel/pedidos/${id}`);
  await painel.getByLabel("Quantidade Blusa Zero Azul M").fill("3");
  const enviouAcao = houvePost(painel);
  await painel.getByRole("button", { name: "Confirmar pedido" }).click();
  await expect(painel.getByRole("alert").filter({ hasText: "Você mudou uma quantidade. Toque em Salvar antes de confirmar." })).toBeVisible();
  expect(await enviouAcao).toBe(false);
  expect(await estoqueDe("Blusa Zero", "Azul", "M")).toBe(antes);

  // Salva 3, volta a 5 e salva 3 de novo: o campo mostra sempre a quantidade salva, nunca a digitada antes.
  const campo = painel.getByLabel("Quantidade Blusa Zero Azul M");
  for (const n of ["3", "5", "3"]) {
    await campo.fill(n);
    await painel.getByRole("button", { name: "Salvar" }).click();
    await expect(painel.getByRole("article")).toContainText(`${n} peças`);
    await expect(campo).toHaveValue(n);
  }

  // Só avisa o que foi salvo: com uma quantidade digitada e não salva, o botão espera.
  const ajuste = painel.getByRole("link", { name: "Avisar ajuste" });
  const href = (await ajuste.getAttribute("href"))!;
  expect(href.startsWith("https://wa.me/5511900000209?text=")).toBe(true);
  expect(new URL(href).searchParams.get("text")).toContain("M(*3)");
  await campo.fill("2");
  await expect(ajuste).toHaveCount(0);
  await campo.fill("3");
  await painel.reload();
  await expect(ajuste).toBeVisible(); // o ajuste fica guardado no pedido
  await painel.getByRole("button", { name: "Confirmar pedido" }).click();
  await expect(painel.getByRole("status").filter({ hasText: "Pedido confirmado" })).toBeVisible();
  expect(await estoqueDe("Blusa Zero", "Azul", "M")).toBe(antes - 3);
  await painel.getByRole("button", { name: "Cancelar pedido" }).click(); // devolve o estoque aos próximos testes
  await painel.getByRole("dialog").getByRole("button", { name: "Cancelar pedido", exact: true }).click();
  await expect(painel.getByRole("status").filter({ hasText: "Pedido cancelado" })).toBeVisible();
});

test("remover item pelo diálogo: Cancelar mantém o item; Remover tira o item do pedido", async ({ browser }) => {
  const id = await pedidoPeloBanco(202, [
    { produto: "Blusa Zero", cor: "Azul", tamanho: "P", quantidade: 1 },
    { produto: "Vestido Aurora", cor: "Rosa", tamanho: "P", quantidade: 1 },
  ]);
  const painel = await lojista(browser);
  await painel.goto(`/painel/pedidos/${id}`);
  const itens = () => comBanco(async (c) => Number((await c.query<{ n: string }>("select count(*) n from public.pedido_itens where pedido_id = $1", [id])).rows[0].n));
  const dialogo = painel.getByRole("dialog", { name: "Remover item?" });

  await painel.getByRole("button", { name: "Remover Blusa Zero Azul P" }).click();
  await expect(dialogo).toContainText("Remover Blusa Zero · Azul · P do pedido?");
  const enviouAcao = houvePost(painel);
  await dialogo.getByRole("button", { name: "Cancelar", exact: true }).click();
  await expect(dialogo).toBeHidden();
  expect(await enviouAcao).toBe(false);
  expect(await itens()).toBe(2);
  await expect(painel.getByLabel("Quantidade Blusa Zero Azul P")).toBeVisible();

  await painel.getByRole("button", { name: "Remover Blusa Zero Azul P" }).click();
  await dialogo.getByRole("button", { name: "Remover", exact: true }).click();
  await expect(painel.getByRole("status").filter({ hasText: "Salvo" })).toBeVisible();
  await expect(painel.getByLabel("Quantidade Blusa Zero Azul P")).toHaveCount(0);
  expect(await itens()).toBe(1);
});

test("detalhe do pedido pendente: topo, itens com estoque, total, confirmar em destaque e nota", async ({ browser }) => {
  // Estoques conhecidos para o teste (restaurados no fim): o pedido pede 3 e 1; sobram 7 e 5.
  const antes = { blusa: await estoqueDe("Blusa Zero", "Azul", "M"), vestido: await estoqueDe("Vestido Aurora", "Rosa", "P") };
  const ajustar = (nomeProduto: string, tam: string, estoque: number) =>
    comBanco((c) => c.query(
      "update public.variantes v set estoque = $1 from public.cores c where c.id = v.cor_id and c.produto_id = $2 and c.nome = $3 and v.tamanho = $4",
      [estoque, produto(nomeProduto).id, nomeProduto === "Blusa Zero" ? "Azul" : "Rosa", tam],
    ));
  try {
    await ajustar("Blusa Zero", "M", 7);
    await ajustar("Vestido Aurora", "P", 5);
    const id = await pedidoPeloBanco(301, [
      { produto: "Blusa Zero", cor: "Azul", tamanho: "M", quantidade: 3 },
      { produto: "Vestido Aurora", cor: "Rosa", tamanho: "P", quantidade: 1 },
    ]);
    const painel = await lojista(browser);
    await painel.goto(`/painel/pedidos/${id}`);
    const artigo = painel.getByRole("article", { name: "Pedido #0301" });
    await expect(artigo).toBeVisible();
    expect(await painel.evaluate(SEM_ROLAGEM), "o detalhe rola na horizontal em 360px").toBe(true);

    await expect(artigo.getByText(/^Expira (hoje|amanhã|em \d{2}\/\d{2}) às \d{1,2}h(\d{2})?, em 3[45]h$/)).toBeVisible();
    const titulo = painel.getByRole("heading", { level: 1, name: "Pedido #0301" });
    await expect(titulo).toBeVisible();
    await expect(painel.getByRole("heading", { name: "Pedido", exact: true })).toHaveCount(0);
    const voltar = await painel.getByRole("link", { name: "Voltar para pedidos" }).boundingBox();
    expect(voltar!.y).toBeLessThan((await titulo.boundingBox())!.y);
    expect(await titulo.evaluate((e) => getComputedStyle(e).fontFamily)).toMatch(/bodoni/i);
    await expect(artigo).toContainText("Cliente Banco");
    await expect(artigo).toContainText("(11) 90000-0301");
    await expect(artigo).toContainText(/Chegou hoje, \d{1,2}h/);
    await expect(artigo.getByRole("link", { name: "Conversar com Cliente no WhatsApp" })).toHaveAttribute("href", /^https:\/\/wa\.me\/5511900000301/);

    const blusa = artigo.getByRole("listitem").filter({ hasText: "Blusa Zero" });
    await expect(blusa.locator("img")).toHaveAttribute("src", /\/storage\/v1\/object\/public\/fotos\//);
    await expect(blusa).toContainText("Azul, M");
    await expect(blusa).toContainText(`3 × ${formatarPreco(produto("Blusa Zero").preco)}`);
    await expect(blusa).toContainText("Tem 7 no estoque");
    await expect(blusa).toContainText(formatarPreco(3 * produto("Blusa Zero").preco));
    const vestido = artigo.getByRole("listitem").filter({ hasText: "Vestido Aurora" });
    await expect(vestido).toContainText("Tem 5 no estoque");
    await expect(artigo).toContainText("4 peças");
    await expect(artigo).toContainText(formatarPreco(3 * produto("Blusa Zero").preco + produto("Vestido Aurora").preco));

    // Só a ação principal tem o fundo caramelo.
    expect(await painel.locator("main *").evaluateAll((els) => els.filter((e) => getComputedStyle(e).backgroundColor === "rgb(194, 154, 107)").length)).toBe(1);
    await expect(artigo.getByRole("button", { name: "Confirmar pedido" })).toBeVisible();
    await expect(artigo.getByText("Ao confirmar, as 4 peças saem do estoque.")).toBeVisible();
    await expect(artigo.getByRole("button", { name: "Cancelar pedido" })).toBeVisible();

    // Quantidade maior que o estoque: o aviso fica em erro.
    await ajustar("Blusa Zero", "M", 1);
    await painel.reload();
    const falta = artigo.getByText("Tem 1 no estoque");
    await expect(falta).toBeVisible();
    expect(await falta.evaluate((e) => getComputedStyle(e).color)).toBe("rgb(161, 42, 31)");
    await expect(artigo.getByText("Tem 5 no estoque")).not.toHaveCSS("color", "rgb(161, 42, 31)");

    // Com 1 peça só, a nota fica no singular.
    await painel.getByLabel("Quantidade Blusa Zero Azul M").fill("0");
    await painel.getByRole("button", { name: "Salvar" }).click();
    await painel.getByRole("dialog", { name: "Remover item?" }).getByRole("button", { name: "Remover", exact: true }).click();
    await expect(artigo.getByText("Ao confirmar, a peça sai do estoque.")).toBeVisible();
  } finally {
    await ajustar("Blusa Zero", "M", antes.blusa);
    await ajustar("Vestido Aurora", "P", antes.vestido);
  }
});

test("detalhe do pedido expirado: Reativar pedido aparece, sem nota nem estoque confirmado, e volta a pendente", async ({ browser }) => {
  const id = await pedidoPeloBanco(302, [{ produto: "Blusa Zero", cor: "Azul", tamanho: "P", quantidade: 1 }]);
  await comBanco((c) => c.query("update public.pedidos set criado_em = now() - interval '40 hours', expira_em = now() - interval '4 hours' where id = $1", [id]));
  const painel = await lojista(browser);
  await painel.goto(`/painel/pedidos/${id}`);
  const artigo = painel.getByRole("article", { name: "Pedido #0302" });
  await expect(artigo.getByText(/^Expirado · reativar até /)).toBeVisible();
  await expect(artigo).toContainText("Tem 8 no estoque");
  await expect(artigo.getByRole("button", { name: "Confirmar pedido" })).toHaveCount(0);
  await expect(artigo.getByText(/^Ao confirmar/)).toHaveCount(0);
  await artigo.getByRole("button", { name: "Reativar pedido" }).click();
  await expect(painel.getByRole("status").filter({ hasText: "Pedido reativado" })).toBeVisible();
  await painel.reload();
  await expect(painel.getByRole("article", { name: "Pedido #0302" }).getByRole("button", { name: "Confirmar pedido" })).toBeVisible();
});

test("detalhe do pedido: Outros pedidos desta cliente lista os da mesma cliente e abre o outro", async ({ browser }) => {
  // Mesmo WhatsApp: pedidoPeloBanco deriva o número do telefone do número do pedido; força o mesmo nos dois.
  const a = await pedidoPeloBanco(303, [{ produto: "Blusa Zero", cor: "Azul", tamanho: "P", quantidade: 1 }]);
  const b = await pedidoPeloBanco(304, [{ produto: "Blusa Zero", cor: "Azul", tamanho: "P", quantidade: 1 }]);
  await comBanco((c) => c.query("update public.pedidos set cliente_whatsapp = '5511900000303' where id in ($1, $2)", [a, b]));
  const painel = await lojista(browser);
  await painel.goto(`/painel/pedidos/${a}`);
  const outros = painel.getByRole("region", { name: "Outros pedidos desta cliente" });
  await expect(outros.getByRole("link")).toHaveCount(1);
  await outros.getByRole("link", { name: /^#0304 · Pendente/ }).click();
  await expect(painel).toHaveURL(new RegExp(`/painel/pedidos/${b}$`));
  await expect(painel.getByRole("heading", { level: 1, name: "Pedido #0304" })).toBeVisible();
});

test("item de produto apagado mostra Sem foto", async ({ browser }) => {
  const id = await pedidoPeloBanco(203, [{ produto: "Vestido Aurora", cor: "Rosa", tamanho: "P", quantidade: 1 }]);
  // Apaga o produto só depois de criar o pedido; o item guarda o nome e perde o vínculo com a variante.
  await comBanco((c) => c.query("delete from public.produtos where id = $1", [produto("Vestido Aurora").id]));
  const painel = await lojista(browser);
  await painel.goto(`/painel/pedidos/${id}`);
  const item = painel.getByRole("listitem").filter({ hasText: "Vestido Aurora" });
  await expect(item.getByText("Sem foto")).toBeVisible();
  await expect(item).toContainText("Vestido Aurora");
  await expect(item.getByText("Este produto não existe mais — remova para confirmar.")).toBeVisible();
});

test("paginação: 51 pedidos pendentes mostram 50 na página 1 com Próximos e 1 na página 2 com Anteriores", async ({ browser }) => {
  // Parte de uma lista conhecida: só os 51 pedidos deste teste ficam pendentes.
  await comBanco(async (c) => {
    await c.query("delete from public.pedidos where loja_id = $1 and status = 'pendente'", [loja.lojaId]);
    await c.query(
      `insert into public.pedidos (loja_id, numero, cliente_nome, cliente_whatsapp, chave, origem, criado_em, expira_em)
       select $1, 1000 + g, 'Cliente ' || g, '55119' || lpad(g::text, 8, '0'), gen_random_uuid(), 'e2e-paginacao',
              now() - g * interval '1 minute', now() + interval '30 hours'
         from generate_series(1, 51) g`,
      [loja.lojaId],
    );
  });
  const painel = await lojista(browser);
  const linhas = painel.getByRole("list").locator("li").filter({ has: painel.getByRole("link", { name: /^#\d{4} · Cliente/ }) });

  await painel.goto("/painel/pedidos/todos?aba=pendentes");
  await expect(linhas).toHaveCount(50);
  await expect(painel.getByText("Página 1")).toBeVisible();
  await expect(painel.getByRole("link", { name: "Anteriores" })).toHaveCount(0);
  await painel.getByRole("link", { name: "Próximos" }).click();
  await expect(painel).toHaveURL(/pagina=2/);
  await expect(painel.getByText("Página 2")).toBeVisible();
  await expect(linhas).toHaveCount(1);
  await expect(painel.getByRole("link", { name: "Próximos" })).toHaveCount(0);
  await painel.getByRole("link", { name: "Anteriores" }).click();
  await expect(linhas).toHaveCount(50);
});

// ---------- Lista do dia ----------

const MIN = 60e3;
const H = 60 * MIN;

type Semente = { numero: number; cliente: string; pecas: number; totalCentavos: number; criadoHa: number; expiraEm: number; confirmadoHa?: number };

// Pedidos direto no banco, com horários relativos a agora (o teste vale em qualquer dia e hora). Um item só, com a quantidade e o total pedidos.
async function semear(pedidos: Semente[]): Promise<Record<number, string>> {
  const agora = Date.now();
  const iso = (ms: number) => new Date(ms).toISOString();
  return comBanco(async (c) => {
    const ids: Record<number, string> = {};
    for (const p of pedidos) {
      const r = await c.query<{ id: string }>(
        `insert into public.pedidos (loja_id, numero, status, cliente_nome, cliente_whatsapp, chave, origem, criado_em, expira_em, confirmado_em)
         values ($1, $2, $3, $4, $5, gen_random_uuid(), 'e2e-dia', $6, $7, $8) returning id`,
        [loja.lojaId, p.numero, p.confirmadoHa === undefined ? "pendente" : "confirmado", p.cliente, `55119${String(p.numero).padStart(8, "0")}`,
          iso(agora - p.criadoHa), iso(p.expiraEm), p.confirmadoHa === undefined ? null : iso(agora - p.confirmadoHa)],
      );
      await c.query(
        `insert into public.pedido_itens (loja_id, pedido_id, variante_id, produto_nome, cor_nome, tamanho, preco_centavos, quantidade, ordem)
         values ($1, $2, null, 'Peça', 'Preto', 'M', $3, $4, 0)`,
        [loja.lojaId, r.rows[0].id, p.totalCentavos / p.pecas, p.pecas],
      );
      ids[p.numero] = r.rows[0].id;
    }
    return ids;
  });
}

test("lista do dia: loja sem pedido nenhum", async ({ browser }) => {
  await comBanco((c) => c.query("delete from public.pedidos where loja_id = $1", [loja.lojaId]));
  const painel = await lojista(browser);
  await painel.goto("/painel/pedidos");
  await expect(painel.getByText("Nenhum pedido ainda")).toBeVisible();
  await expect(painel.getByRole("link", { name: "Ver minha revista" })).toBeVisible();
});

test("lista do dia no celular: blocos por prazo, urgente, reativar, confirmados e links", async ({ browser }) => {
  await comBanco((c) => c.query("delete from public.pedidos where loja_id = $1", [loja.lojaId]));
  const agora = Date.now();
  // Fora de ordem de propósito: a lista ordena pelo prazo.
  const ids = await semear([
    { numero: 48, cliente: "Kátia Ramos", pecas: 3, totalCentavos: 33000, criadoHa: 14 * H, expiraEm: agora + 23 * H },
    { numero: 46, cliente: "Débora Lins", pecas: 6, totalCentavos: 132000, criadoHa: 34 * H, expiraEm: agora + 90 * MIN },
    { numero: 49, cliente: "Simone Araújo", pecas: 2, totalCentavos: 33000, criadoHa: 1 * H, expiraEm: agora + 35 * H },
    { numero: 47, cliente: "Luana Prado", pecas: 4, totalCentavos: 66000, criadoHa: 22 * H, expiraEm: agora + 14 * H },
    { numero: 43, cliente: "Marta Siqueira", pecas: 8, totalCentavos: 88000, criadoHa: 40 * H, expiraEm: agora - 4 * H },
    { numero: 41, cliente: "Velha Demais", pecas: 1, totalCentavos: 1000, criadoHa: 80 * H, expiraEm: agora - 37 * H },
    { numero: 45, cliente: "Renata Campos", pecas: 10, totalCentavos: 165000, criadoHa: 30 * H, expiraEm: agora - 6 * H, confirmadoHa: 2 * H },
    { numero: 40, cliente: "Confirmada Antiga", pecas: 1, totalCentavos: 1000, criadoHa: 100 * H, expiraEm: agora - 90 * H, confirmadoHa: 80 * H },
  ]);
  const painel = await lojista(browser);
  await painel.goto("/painel/pedidos");

  await expect(painel.getByRole("heading", { level: 1, name: "Pedidos" })).toBeVisible();
  await expect(painel.getByText(dataDoDia(Date.now()), { exact: true })).toBeVisible();
  await expect(painel.getByText(/^4 pedidos esperando você, somando R\$\s2\.640,00\. O primeiro expira (hoje|amanhã) às /)).toBeVisible();

  const esperando = painel.getByRole("region", { name: "Esperando você" });
  const linhas = esperando.getByRole("listitem");
  await expect(linhas).toHaveCount(4);
  for (const [i, nome] of ["#0046 Débora Lins", "#0047 Luana Prado", "#0048 Kátia Ramos", "#0049 Simone Araújo"].entries()) {
    await expect(linhas.nth(i)).toContainText(nome);
  }
  await expect(linhas.nth(0)).toContainText(/1h(29|30)/); // alguns segundos se passam entre semear e abrir
  await expect(esperando.locator("ul [data-urgente]")).toHaveCount(1);
  await expect(linhas.nth(0)).toHaveAttribute("data-urgente", "");
  await expect(linhas.nth(1)).toContainText(/1[34]h/);
  await expect(linhas.nth(0).getByRole("link")).toHaveAttribute("href", `/painel/pedidos/${ids[46]}`);

  const pode = painel.getByRole("region", { name: "Pode reativar" });
  await expect(pode).toContainText("#0043 Marta Siqueira");
  await expect(pode).toContainText("Dá para reativar até");
  await expect(pode).not.toContainText("Velha Demais");
  await expect(pode.getByRole("link", { name: /#0043 Marta Siqueira/ })).toHaveAttribute("href", `/painel/pedidos/${ids[43]}`);
  expect((await pode.getByRole("link", { name: /#0043/ }).boundingBox())!.height).toBeGreaterThanOrEqual(44);
  const confirmados = painel.getByRole("region", { name: "Confirmados" });
  await expect(confirmados.getByRole("listitem")).toHaveCount(1);
  await expect(confirmados).toContainText("#0045 Renata Campos");
  await expect(confirmados.getByRole("link")).toHaveAttribute("href", `/painel/pedidos/${ids[45]}`);

  await expect(painel.getByText("Pedido pendente expira 36 horas depois que chega. O estoque só desconta quando você confirma.")).toBeVisible();
  await expect(painel.getByRole("link", { name: "Ver todos os pedidos" })).toHaveAttribute("href", "/painel/pedidos/todos");
  expect(await painel.evaluate(SEM_ROLAGEM), "a lista rola na horizontal em 360px").toBe(true);

  // Reativar: a linha sai de "Pode reativar" e entra em "Esperando você" (36h de prazo novo, no fim da fila).
  await pode.getByRole("button", { name: /Reativar/ }).click();
  await expect(esperando.getByRole("listitem")).toHaveCount(5);
  await expect(esperando.getByRole("listitem").last()).toContainText("#0043 Marta Siqueira");
  await expect(painel.getByRole("region", { name: "Pode reativar" })).toHaveCount(0);

  await linhas.nth(0).getByRole("link").click();
  await expect(painel).toHaveURL(new RegExp(`/painel/pedidos/${ids[46]}$`));
  await painel.goBack();
  await painel.getByRole("link", { name: "Ver todos os pedidos" }).click();
  await expect(painel).toHaveURL(/\/painel\/pedidos\/todos$/);
  await expect(painel.getByRole("link", { name: "Voltar para pedidos" })).toBeVisible();
});

test("lista do dia no computador: os três blocos em tabela", async ({ browser }) => {
  await comBanco((c) => c.query("delete from public.pedidos where loja_id = $1", [loja.lojaId]));
  const agora = Date.now();
  await semear([
    { numero: 46, cliente: "Débora Lins", pecas: 6, totalCentavos: 132000, criadoHa: 34 * H, expiraEm: agora + 90 * MIN },
    { numero: 43, cliente: "Marta Siqueira", pecas: 8, totalCentavos: 88000, criadoHa: 40 * H, expiraEm: agora - 4 * H },
    { numero: 45, cliente: "Renata Campos", pecas: 10, totalCentavos: 165000, criadoHa: 30 * H, expiraEm: agora - 6 * H, confirmadoHa: 2 * H },
  ]);
  const contexto = await browser.newContext({ baseURL: "http://127.0.0.1:3000", viewport: { width: 1440, height: 900 } });
  abertos.push(contexto);
  const pc = await contexto.newPage();
  await entrar(pc, loja.email, loja.senha);
  await expect(pc).toHaveURL(/\/painel\/pedidos$/);
  await expect(pc.getByRole("table")).toHaveCount(3);

  const esperando = pc.getByRole("region", { name: "Esperando você" }).getByRole("table");
  for (const c of ["Pedido", "Cliente", "Peças", "Total", "Chegou", "Expira"]) {
    await expect(esperando.getByRole("columnheader", { name: c, exact: true })).toBeVisible();
  }
  const linha = esperando.getByRole("row").filter({ hasText: "Débora Lins" });
  await expect(linha).toContainText(/em 1h(29|30)/);
  await expect(linha).toHaveAttribute("data-urgente", "");
  const tabelaPode = pc.getByRole("region", { name: "Pode reativar" }).getByRole("table");
  await expect(tabelaPode).toContainText("Marta Siqueira");
  for (const nome of ["#0043", "Marta Siqueira"]) {
    await expect(tabelaPode.getByRole("link", { name: nome })).toHaveAttribute("href", /\/painel\/pedidos\/[0-9a-f-]{36}$/);
  }
  await expect(pc.getByRole("region", { name: "Pode reativar" }).getByRole("button", { name: /Reativar/ })).toBeVisible();
  await expect(pc.getByRole("region", { name: "Confirmados" }).getByRole("table")).toContainText("Renata Campos");
});
