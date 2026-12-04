import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, test, type Browser, type Page } from "@playwright/test";

// Home "Folheie para entender" (Fase 13): revista curta de 5 páginas com rolagem horizontal nativa e "Criar minha revista" no pé.

// URL pública do Supabase (do ambiente ou do .env.local), para garantir que a home não depende dele (D9).
function urlSupabase(): string {
  const doAmbiente = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (doAmbiente) return doAmbiente;
  const env = readFileSync(path.join(process.cwd(), ".env.local"), "utf8");
  const url = env.match(/^NEXT_PUBLIC_SUPABASE_URL=(.+)$/m)?.[1].trim();
  if (!url) throw new Error("Falta NEXT_PUBLIC_SUPABASE_URL (.env.local).");
  return url;
}

// Celular de toque, 390×844: sem `hasTouch`/`isMobile` o Chromium se comporta como PC com mouse.
async function celular(browser: Browser): Promise<Page> {
  const contexto = await browser.newContext({ baseURL: "http://127.0.0.1:3000", viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  return contexto.newPage();
}

const titulo = (page: Page, texto: string) => page.getByRole("heading", { level: 2, name: texto });
const proxima = (page: Page) => page.getByRole("button", { name: "Próxima página" });

test("celular: topo, capa e Criar minha revista à vista sem rolar a página", async ({ browser }) => {
  const page = await celular(browser);
  await page.goto("/");
  await expect(page).toHaveTitle("Catalogou");
  await expect(page.getByRole("link", { name: "Catalogou, página inicial" })).toHaveAttribute("href", "/");
  await expect(page.getByRole("link", { name: "Entrar" })).toHaveAttribute("href", "/entrar");
  await expect(page.getByRole("heading", { level: 1, name: "Sua loja do Brás em forma de revista" })).toBeVisible();

  const criar = page.getByRole("link", { name: "Criar minha revista" });
  await expect(criar).toHaveAttribute("href", "/cadastro");
  await expect(criar).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await page.context().close();
});

test("celular: Próxima página folheia até o painel e para na última", async ({ browser }) => {
  const page = await celular(browser);
  await page.goto("/");
  const anuncio = page.locator("p[aria-live=polite]");

  await proxima(page).click();
  await expect(titulo(page, "A cliente folheia no celular")).toBeInViewport({ ratio: 1 });
  await expect(anuncio).toHaveText("Página 2 de 5");

  for (let i = 0; i < 3; i++) await proxima(page).click();
  await expect(titulo(page, "Você confirma no painel")).toBeInViewport({ ratio: 1 });
  await expect(anuncio).toHaveText("Página 5 de 5");
  await expect(proxima(page)).toBeDisabled();
  await page.context().close();
});

test("teclado: a seta para a direita, com a revista focada, avança", async ({ browser }) => {
  const page = await celular(browser);
  await page.goto("/");
  await page.getByRole("region", { name: "Como funciona, em 5 páginas" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(titulo(page, "A cliente folheia no celular")).toBeInViewport({ ratio: 1 });
  await page.context().close();
});

test("teclado na seta: Enter até a página 5 mantém o foco em Próxima página", async ({ browser }) => {
  const page = await celular(browser);
  await page.goto("/");
  await expect(page.locator('section[aria-roledescription="página"]')).toHaveCount(5);
  await expect(page.getByRole("region", { name: "Página 5 de 5" })).toHaveCount(1);
  await proxima(page).focus();
  for (let i = 0; i < 4; i++) await page.keyboard.press("Enter");
  await expect(titulo(page, "Você confirma no painel")).toBeInViewport({ ratio: 1 });
  await expect(proxima(page)).toHaveAttribute("aria-disabled", "true");
  await expect(proxima(page)).toBeFocused();
  expect(await page.evaluate(() => document.activeElement === document.body)).toBe(false);
  await page.context().close();
});

test("a home não faz nenhuma requisição ao Supabase e não usa prova social inventada", async ({ browser }) => {
  const supabase = new URL(urlSupabase()).origin;
  const page = await celular(browser);
  const pedidos: string[] = [];
  page.on("request", (r) => { if (r.url().startsWith(supabase)) pedidos.push(r.url()); });
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  for (let i = 0; i < 4; i++) await proxima(page).click();
  await page.waitForLoadState("networkidle");
  expect(pedidos).toEqual([]);

  const texto = (await page.locator("body").innerText()).toLowerCase();
  expect(texto).not.toMatch(/milhares|depoimento|clientes satisfeitas|\+\s?\d+\s?(lojas|lojistas|clientes)|\d+\s?(lojas|lojistas) (já|usam)/);
  await page.context().close();
});

test("PC, 1440×900: revista centralizada com largura máxima e Criar minha revista à vista", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const revista = page.getByRole("region", { name: "Como funciona, em 5 páginas" });
  const caixa = (await revista.boundingBox())!;
  expect(caixa.width).toBeLessThanOrEqual(560);
  expect(Math.abs(caixa.x + caixa.width / 2 - 720)).toBeLessThanOrEqual(2);
  await expect(page.getByRole("link", { name: "Criar minha revista" })).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
});
