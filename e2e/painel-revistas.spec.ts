import { expect, test } from "@playwright/test";
import { SENHA, comBanco, entrar, limpar, novoId } from "./apoio";
import { removerLoja, semearLoja, type LojaSemeada } from "./semear-loja";

let loja: LojaSemeada;

test.beforeAll(async () => {
  test.setTimeout(180_000);
  const id = novoId();
  loja = await semearLoja({ email: `e2e-${id}@example.test`, slug: `e2e-${id}`, nome: `Moda Painel Revistas ${id}`, senha: SENHA });
});

test.afterAll(async () => {
  test.setTimeout(120_000);
  if (loja) await removerLoja(loja.email, loja.senha);
  await limpar();
});

test("lojista troca a capa de uma revista e o título da coleção, e a revista mostra a mudança", async ({ browser }) => {
  const contexto = await browser.newContext({ baseURL: "http://127.0.0.1:3000", permissions: ["clipboard-read", "clipboard-write"] });
  const page = await contexto.newPage();
  await entrar(page, loja.email, loja.senha);
  await expect(page).toHaveURL(/\/painel/);

  // 1. As revistas da loja, na ordem da vitrine.
  await page.goto("/painel/revistas");
  await expect(page.getByRole("heading", { name: "Revistas", level: 1 })).toBeVisible();
  await expect(page.locator("main li h2:visible")).toHaveText(loja.revistas.map((r) => r.titulo));

  // 2. Trocar a capa de Vestidos pela terceira foto.
  await page.getByRole("button", { name: "Trocar capa de Vestidos" }).click();
  const dialogo = page.getByRole("dialog", { name: "Capa de Vestidos" });
  await dialogo.getByRole("radio", { name: "Foto 3" }).check({ force: true });
  const miniatura = await dialogo.getByRole("radio", { name: "Foto 3" }).locator("xpath=following-sibling::img").getAttribute("src");
  await dialogo.getByRole("button", { name: "Salvar capa" }).click();
  await expect(dialogo).toBeHidden();

  // 3. A revista pública usa essa foto na capa (versão de 800 da mesma foto).
  const publica = await contexto.newPage();
  await publica.goto(`/${loja.slug}/vestidos`);
  await expect(publica.getByRole("heading", { level: 1, name: "Vestidos" })).toBeVisible();
  const esperada = miniatura!.replace("-160.", "-800.");
  await expect(publica.locator(`img[src="${esperada}"]`).first()).toBeAttached();

  // 4. Título da coleção: a capa mostra o título e o endereço continua `destaques`.
  const titulo = page.getByLabel("Título da coleção");
  await titulo.fill("Coleção Inverno");
  await page.getByRole("button", { name: "Salvar título" }).click();
  await expect(page.getByText("Título salvo.")).toBeVisible();
  await publica.goto(`/${loja.slug}/destaques`);
  await expect(publica.getByRole("heading", { level: 1, name: "Coleção Inverno" })).toBeVisible();

  // 5. Apagar o título volta para "Destaques".
  await titulo.fill("");
  await page.getByRole("button", { name: "Salvar título" }).click();
  await expect(page.getByText("Título salvo.")).toBeVisible();
  await publica.goto(`/${loja.slug}/destaques`);
  await expect(publica.getByRole("heading", { level: 1, name: "Destaques" })).toBeVisible();

  // 6. Mais de 40 caracteres.
  await titulo.fill("x".repeat(41));
  await page.getByRole("button", { name: "Salvar título" }).click();
  await expect(page.getByText("O título pode ter até 40 caracteres.")).toBeVisible();

  // 7. Copiar link.
  await page.locator("li", { has: page.getByRole("heading", { name: "Vestidos" }) }).getByRole("button", { name: "Copiar link" }).click();
  await expect(page.getByText("Link copiado")).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(`http://127.0.0.1:3000/${loja.slug}/vestidos`);
});

test("revista sem nenhuma foto não oferece Trocar capa", async ({ page }) => {
  await comBanco(async (c) => {
    const cat = await c.query<{ id: string }>("insert into public.categorias (loja_id, nome, ordem) values ($1, 'Sem Fotos', 9) returning id", [loja.lojaId]);
    await c.query(
      `insert into public.produtos (loja_id, categoria_id, nome, descricao, preco_centavos, ordem, tamanhos, status, publicado_em)
       values ($1, $2, 'Peça Sem Foto', 'Sem foto ainda.', 5000, 99, '{P}', 'publicado', now() - interval '60 days')`,
      [loja.lojaId, cat.rows[0].id],
    );
  });
  await entrar(page, loja.email, loja.senha);
  await expect(page).toHaveURL(/\/painel/);
  await page.goto("/painel/revistas");
  const item = page.locator("li", { has: page.getByRole("heading", { name: "Sem Fotos" }) });
  await expect(item.getByRole("button", { name: "Copiar link" })).toBeVisible();
  await expect(item.getByRole("button", { name: /^Trocar capa/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Trocar capa de Vestidos" })).toBeVisible();
});

test("Revistas e Mais no visual novo: volta para Loja, ícone de aba nova e nada rola de lado", async ({ browser }) => {
  const contexto = await browser.newContext({ baseURL: "http://127.0.0.1:3000", viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await contexto.newPage();
  await entrar(page, loja.email, loja.senha);
  await expect(page).toHaveURL(/\/painel/);

  // Revistas mora em Loja: o link "Loja" no alto leva para lá.
  await page.goto("/painel/revistas");
  await expect(page.locator("main").getByRole("link", { name: "Loja", exact: true })).toHaveAttribute("href", "/painel/loja");
  await expect(page.getByText("Os links funcionam depois que a loja for aprovada.")).toHaveCount(0);

  // Mais: linha com seta, "Ver minha revista" em aba nova com o ícone.
  await page.goto("/painel/mais");
  const revista = page.getByRole("link", { name: "Ver minha revista" });
  await expect(revista).toHaveAttribute("target", "_blank");
  await expect(revista.getByRole("img", { name: "abre em outra aba" })).toBeVisible();
  await expect(page.getByText("Sua revista fica no ar depois da aprovação")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Sair" })).toBeVisible();
  await expect(page.locator("summary", { hasText: "Como funcionam os pedidos" }).locator("svg.lucide-chevron-right")).toHaveCount(1);

  // Em 360px nenhuma dessas telas rola na horizontal.
  await page.setViewportSize({ width: 360, height: 740 });
  for (const rota of ["/painel/revistas", "/painel/mais", "/painel/categorias", "/painel/loja"]) {
    await page.goto(rota);
    await expect(page.locator("main h1")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `${rota} rola na horizontal`).toBe(true);
  }
});

test("Loja no computador: campos e interruptor ficam limitados a 560px", async ({ browser }) => {
  const contexto = await browser.newContext({ baseURL: "http://127.0.0.1:3000", viewport: { width: 1440, height: 900 } });
  const page = await contexto.newPage();
  await entrar(page, loja.email, loja.senha);
  await expect(page).toHaveURL(/\/painel/);
  await page.goto("/painel/loja");
  for (const campo of [page.getByLabel("WhatsApp"), page.getByLabel("Informações da loja"), page.locator("label", { hasText: "Assistente ligada" })]) {
    await expect(campo).toBeVisible();
    const caixa = await campo.boundingBox();
    expect(caixa!.width).toBeLessThanOrEqual(560);
  }
  const formulario = await page.getByLabel("Informações da loja").boundingBox();
  expect(formulario!.width).toBeGreaterThan(400);
});

test("a cor de destaque da loja vale também para os botões do painel, sem recarregar", async ({ browser }) => {
  const contexto = await browser.newContext({ baseURL: "http://127.0.0.1:3000", viewport: { width: 390, height: 844 } });
  const page = await contexto.newPage();
  await entrar(page, loja.email, loja.senha);
  await expect(page).toHaveURL(/\/painel/);
  await page.goto("/painel/loja");
  const vinho = ["background-color", "rgb(109, 31, 53)"] as const;
  const salvar = page.getByRole("button", { name: "Salvar configurações" });
  await expect(salvar).not.toHaveCSS(...vinho);
  await page.getByRole("radio", { name: "Vinho" }).check({ force: true });
  await salvar.click();
  await expect(page.getByText("Configurações salvas.")).toBeVisible();
  await expect(salvar).toHaveCSS(...vinho);

  // Em "Para repor", o Salvar que aparece ao mudar o número é um botão cheio, na mesma cor.
  await page.goto("/painel/produtos");
  const repor = page.getByRole("region", { name: "Para repor" });
  await repor.getByRole("button", { name: /^Pôr/ }).first().click();
  await expect(repor.getByRole("button", { name: "Salvar" })).toHaveCSS(...vinho);
  await contexto.close();
});

test("dois aparelhos nas configurações da loja: salvar num não desfaz o que foi salvo no outro", async ({ browser }) => {
  const contexto = await browser.newContext({ baseURL: "http://127.0.0.1:3000", viewport: { width: 390, height: 844 } });
  const page = await contexto.newPage();
  await entrar(page, loja.email, loja.senha);
  await expect(page).toHaveURL(/\/painel/);
  const noBanco = () => comBanco(async (c) => (await c.query(
    "select informacoes, cor_destaque, pedido_minimo_tipo, pedido_minimo_valor, assistente_ligada from public.lojas where slug = $1", [loja.slug])).rows[0]);
  const gravar = (sql: string) => comBanco((c) => c.query(`update public.lojas set ${sql} where slug = $1`, [loja.slug]));
  const salvar = async () => {
    const resposta = page.waitForResponse((r) => r.request().method() === "POST" && r.url().includes("/painel/loja"));
    await page.getByRole("button", { name: "Salvar configurações" }).click();
    await (await resposta).finished();
    await expect(page.getByText("Configurações salvas.")).toBeVisible();
  };
  await gravar("informacoes = 'Antiga', cor_destaque = 'caramelo', pedido_minimo_tipo = null, pedido_minimo_valor = null, assistente_ligada = true");
  await page.goto("/painel/loja");
  await page.waitForLoadState("networkidle"); // digitar antes de a página ficar pronta mistura o texto
  await expect(page.getByLabel("Informações da loja")).toHaveValue("Antiga");

  // O outro aparelho muda o resto; este só muda as informações.
  await gravar("cor_destaque = 'vinho', pedido_minimo_tipo = 'valor', pedido_minimo_valor = 30000, assistente_ligada = false");
  await page.getByLabel("Informações da loja").fill("Nova");
  await salvar();
  expect(await noBanco()).toEqual({ informacoes: "Nova", cor_destaque: "vinho", pedido_minimo_tipo: "valor", pedido_minimo_valor: 30000, assistente_ligada: false });
  // A tela passa a mostrar o que o outro aparelho salvou.
  await expect(page.getByRole("radio", { name: "Vinho" })).toBeChecked();
  await expect(page.getByLabel("Valor em reais")).toHaveValue("300,00");
  await expect(page.getByRole("switch", { name: "Assistente ligada" })).not.toBeChecked();

  // Valor digitado sem centavos e já salvo não conta como mudança no próximo salvar.
  await page.getByLabel("Valor em reais").fill("450");
  await salvar();
  expect(await noBanco()).toMatchObject({ pedido_minimo_tipo: "valor", pedido_minimo_valor: 45000 });
  await gravar("pedido_minimo_tipo = 'pecas', pedido_minimo_valor = 12");
  await page.getByLabel("Informações da loja").fill("Mais nova");
  await salvar();
  expect(await noBanco()).toMatchObject({ informacoes: "Mais nova", pedido_minimo_tipo: "pecas", pedido_minimo_valor: 12 });
  await expect(page.getByLabel("Quantidade de peças")).toHaveValue("12");

  // Salvar sem mudar nada não grava por cima.
  await gravar("cor_destaque = 'caramelo'");
  await salvar();
  expect(await noBanco()).toMatchObject({ informacoes: "Mais nova", cor_destaque: "caramelo" });
  await contexto.close();
});

for (const modo of ["toque", "clique"] as const) {
  test(`celular: com um campo em foco, o primeiro ${modo} num botão no fim da tela funciona`, async ({ browser }) => {
    const contexto = await browser.newContext({ baseURL: "http://127.0.0.1:3000", viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const page = await contexto.newPage();
    await entrar(page, loja.email, loja.senha);
    await expect(page).toHaveURL(/\/painel/);
    await page.goto("/painel/loja");
    await page.waitForLoadState("networkidle");
    const barra = page.getByRole("navigation", { name: "Painel" });
    await expect(barra).toBeVisible();
    await page.getByLabel("Informações da loja").fill(`Texto do ${modo}`);
    await expect(barra).toBeHidden();

    // Botão encostado no fim da tela, onde a barra de abas volta quando o campo perde o foco.
    const botao = page.getByRole("button", { name: "Salvar configurações" });
    await botao.evaluate((b) => window.scrollBy(0, b.getBoundingClientRect().bottom - window.innerHeight + 4));
    await page.waitForTimeout(200);
    const caixa = (await botao.boundingBox())!;
    expect(caixa.y + caixa.height).toBeGreaterThan(844 - 56);
    const [x, y] = [caixa.x + caixa.width / 2, caixa.y + caixa.height / 2];
    if (modo === "toque") await page.touchscreen.tap(x, y);
    else await page.mouse.click(x, y, { delay: 80 });
    await expect(page.getByText("Configurações salvas.")).toBeVisible();
    await expect(barra).toBeVisible();
    await contexto.close();
  });
}
