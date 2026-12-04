import { expect, test } from "@playwright/test";
import { SENHA, cadastrarEConfirmar, comBanco, criarLoja, emailUnico, entrar, limpar, novoId } from "./apoio";
import { removerLoja, semearLoja } from "./semear-loja";

test.afterAll(limpar);

test("cada lojista vê só a própria loja e não acessa /admin", async ({ browser }) => {
  const idA = novoId();
  const idB = novoId();
  const nomeA = `Loja Alfa ${idA}`;
  const nomeB = `Loja Beta ${idB}`;

  const a = await (await browser.newContext()).newPage();
  const b = await (await browser.newContext()).newPage();

  await cadastrarEConfirmar(a, emailUnico(), SENHA);
  await criarLoja(a, nomeA, `e2e-a-${idA}`);
  await cadastrarEConfirmar(b, emailUnico(), SENHA);
  await criarLoja(b, nomeB, `e2e-b-${idB}`);

  // Loja pendente: /painel leva à tela da loja.
  await b.goto("/painel");
  await expect(b).toHaveURL(/\/painel\/loja$/);

  // B primeiro, depois A: uma página do servidor cacheada misturaria os dados (Review Focus 5).
  await b.goto("/painel/loja");
  await expect(b.getByLabel("Nome da loja")).toHaveValue(nomeB);
  await expect(b.getByLabel("Nome da loja")).not.toHaveValue(nomeA);
  await expect(b.locator("body")).not.toContainText(`e2e-a-${idA}`);

  await a.goto("/painel/loja");
  await expect(a.getByLabel("Nome da loja")).toHaveValue(nomeA);
  await expect(a.getByLabel("Nome da loja")).not.toHaveValue(nomeB);
  await expect(a.locator("body")).not.toContainText(nomeB);
  await expect(a.locator("body")).not.toContainText(`e2e-b-${idB}`);

  // Review Focus 4: lojista comum não entra em /admin. O guarda chama notFound() dentro de Suspense, então o
  // Next já começou a transmitir (status HTTP 200).
  await b.goto("/admin");
  await expect(b.getByRole("heading", { level: 1, name: "Página não encontrada", exact: true })).toBeVisible();
  await expect(b.getByRole("heading", { name: "Lojas" })).toHaveCount(0);
});

test("moldura do painel: cabeçalho e abas no celular, barra lateral no computador", async ({ browser }) => {
  test.setTimeout(180_000);
  const id = novoId();
  const email = `e2e-${id}@example.test`;
  const loja = await semearLoja({ email, slug: `e2e-${id}`, nome: `Moldura ${id}`, senha: SENHA, minima: true });
  try {
    await comBanco((c) =>
      c.query(
        `insert into public.pedidos (loja_id, numero, cliente_nome, cliente_whatsapp, chave, origem, expira_em)
         select $1, g, 'Cliente ' || g, '55119' || lpad(g::text, 8, '0'), gen_random_uuid(), 'e2e-moldura', now() + interval '30 hours'
           from generate_series(1, 2) g`,
        [loja.lojaId],
      ),
    );

    // Celular: cabeçalho com o logo e o nome da loja; 4 abas, "Pedidos" ativa, contador de pendentes.
    const celular = await (await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })).newPage();
    await entrar(celular, email, SENHA);
    await expect(celular).toHaveURL(/\/painel/);
    await celular.goto("/painel/pedidos");
    const cabecalho = celular.locator("header");
    await expect(cabecalho.getByRole("img", { name: "Catalogou" })).toBeVisible();
    await expect(cabecalho).toContainText(loja.nome);
    const abas = celular.getByRole("navigation", { name: "Painel" });
    await expect(abas.getByRole("link")).toHaveCount(4);
    await expect(abas.getByRole("link", { name: /^Pedidos/ })).toHaveAttribute("aria-current", "page");
    await expect(abas.getByRole("link", { name: /^Pedidos/ })).toContainText("2");
    await expect(abas.getByRole("link", { name: /^Pedidos/ })).toContainText(", 2 pendentes");
    await expect(abas.getByRole("link", { name: "Ver minha revista" })).toHaveCount(0);

    // Computador: logo, "Loja" e o nome, 4 itens e o link da revista aprovada, em outra aba.
    const pc = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
    await entrar(pc, email, SENHA);
    await expect(pc).toHaveURL(/\/painel/);
    await pc.goto("/painel/pedidos");
    const lado = pc.getByRole("navigation", { name: "Painel" });
    await expect(lado.getByRole("img", { name: "Catalogou" })).toBeVisible();
    await expect(lado.getByText("Loja", { exact: true })).toBeVisible();
    await expect(lado).toContainText(loja.nome);
    await expect(lado.locator("ul").getByRole("link")).toHaveCount(4);
    const revista = lado.getByRole("link", { name: "Ver minha revista" });
    await expect(revista).toHaveAttribute("href", `/${loja.slug}`);
    await expect(revista).toHaveAttribute("target", "_blank");
    await expect(pc.locator("header")).toBeHidden();
  } finally {
    await removerLoja(email);
  }
});

test("moldura do painel: loja não aprovada não mostra \"Ver minha revista\"", async ({ browser }) => {
  const id = novoId();
  const pc = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  await cadastrarEConfirmar(pc, emailUnico(), SENHA);
  await criarLoja(pc, `Loja Nova ${id}`, `e2e-${id}`);
  await expect(pc.getByRole("navigation", { name: "Painel" }).getByRole("link", { name: "Pedidos" })).toBeVisible();
  await expect(pc.getByRole("link", { name: "Ver minha revista" })).toHaveCount(0);
});
