import { expect, test, type Browser, type Locator, type Page } from "@playwright/test";
import { SENHA, comBanco, entrar, limpar, novoId } from "./apoio";
import { removerLoja, semearLoja, type LojaSemeada } from "./semear-loja";

// Uma loja de demonstração (31 produtos, fotos reais no Storage local) para todos os testes deste arquivo.
let loja: LojaSemeada;
const MOBILE = { width: 360, height: 740 };

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  test.setTimeout(180_000);
  const id = novoId();
  loja = await semearLoja({ email: `e2e-${id}@example.test`, slug: `e2e-${id}`, nome: `Moda Revista ${id}`, senha: SENHA });
});

test.afterAll(async () => {
  test.setTimeout(120_000);
  if (loja) await removerLoja(loja.email, loja.senha);
  await limpar();
});

// Celular de toque: sem `hasTouch`/`isMobile` o Chromium tem mouse (hover: hover) e a revista mostra o layout de PC (variante pc:).
async function novaPagina(browser: Browser, opcoes: { densidade?: number; movel?: boolean } = {}): Promise<Page> {
  const contexto = await browser.newContext({
    baseURL: "http://127.0.0.1:3000",
    viewport: MOBILE,
    deviceScaleFactor: opcoes.densidade ?? 1,
    isMobile: opcoes.movel ?? true,
    hasTouch: true,
  });
  return contexto.newPage();
}

// A revista Vestidos (capa, Vestido Aurora, outros 8 vestidos, final) é a padrão destes testes.
const revista = (slug = "vestidos") => loja.revistas.find((r) => r.slug === slug)!;
const endereco = (slug = "vestidos", p?: number) => `/${loja.slug}/${slug}${p ? `?p=${p}` : ""}`;
const nomeNaPagina = (n: number, slug = "vestidos") => revista(slug).paginas[n - 1].split(":")[1];
const PRIMEIRO_PRODUTO = 2; // a capa é a página 1
const capa = (page: Page, tituloRevista = "Vestidos") => page.getByRole("heading", { level: 1, name: tituloRevista });
const semDica = (page: Page) => page.addInitScript(() => localStorage.setItem("revista-dica-vista", "1"));
const titulo = (page: Page, nome: string) => page.getByRole("heading", { name: new RegExp(nome, "i"), level: 2 });
// A unidade à vista (uma página no celular, o spread no PC); só existe depois de hidratar.
const atual = (page: Page) => page.locator('[data-virada="atual"]');
const barra = (page: Page) => page.getByRole("button", { name: /Ver carrinho/ });
const botaoAdicionar = (page: Page | Locator) => page.getByRole("button", { name: /^Adiciona[dr]/ });
const grupoTamanhos = (page: Page | Locator) => page.getByRole("group", { name: "Tamanho", exact: true });
const mais = (page: Page | Locator, t: string) => grupoTamanhos(page).getByRole("button", { name: `Aumentar ${t}`, exact: true });
const menos = (page: Page | Locator, t: string) => grupoTamanhos(page).getByRole("button", { name: `Diminuir ${t}`, exact: true });
const linhasDeTamanho = (page: Page | Locator) => grupoTamanhos(page).locator("[data-tamanho]");
const quantos = (page: Page | Locator, t: string) => grupoTamanhos(page).locator(`[data-tamanho="${t}"] [aria-live]`);
const urlTermina = (p: number) => new RegExp(`[?&]p=${p}$`);

async function aguardarMontada(page: Page) {
  await expect(atual(page)).toBeVisible();
}

test("a loja aprovada responde 200 com a revista e o que não existe responde 404", async ({ page }) => {
  const r = await page.goto(endereco());
  expect(r!.status()).toBe(200);
  await expect(capa(page)).toBeVisible();

  const inexistente = await page.goto("/nao-existe");
  expect(inexistente!.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1, name: "Loja não encontrada", exact: true })).toBeVisible();
  await expect(page.getByText("Confira o endereço com quem enviou o link. Ele pode ter um erro de digitação, ou a loja não está mais no ar.", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Feito com Catalogou" })).toHaveAttribute("href", "/");
});

test("rota que não existe mostra Página não encontrada com Voltar ao início", async ({ page }) => {
  await page.goto("/rota-que-nao-existe/a/b");
  await expect(page.getByRole("heading", { level: 1, name: "Página não encontrada", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Voltar ao início" })).toHaveAttribute("href", "/");
  await expect(page.getByRole("link", { name: "Feito com Catalogou" })).toHaveAttribute("href", "/");
});

test("folhear por botão, teclado e arraste acompanha ?p= e chega até um produto", async ({ browser }) => {
  const page = await novaPagina(browser);
  await page.goto(endereco());
  await aguardarMontada(page);

  await page.getByRole("button", { name: "Próxima página" }).press("Enter");
  await expect(page).toHaveURL(urlTermina(2));
  await expect(titulo(page, nomeNaPagina(2))).toBeVisible();

  await page.keyboard.press("ArrowRight");
  await expect(page).toHaveURL(urlTermina(3));
  await expect(titulo(page, nomeNaPagina(3))).toBeVisible();

  // Arraste da direita para a esquerda (mouse, com passos): vira para a página 4.
  await page.mouse.move(300, 200);
  await page.mouse.down();
  await page.mouse.move(250, 204, { steps: 4 });
  await page.mouse.move(60, 204, { steps: 12 });
  await page.mouse.up();
  await expect(page).toHaveURL(urlTermina(4));
  await expect(titulo(page, nomeNaPagina(4))).toBeVisible();

  await page.keyboard.press("ArrowLeft");
  await expect(page).toHaveURL(urlTermina(3));
  await expect(titulo(page, nomeNaPagina(3))).toBeVisible();
  await page.context().close();
});

// Arraste com o dedo de verdade (eventos de toque pelo CDP). No toque, o navegador prende o ponteiro ao elemento tocado;
// o mouse do teste acima não reproduz isso.
// `pontos` = trajeto do dedo; entre cada par de pontos há 12 passos. `paradoMs` no último ponto: o dedo para antes de soltar.
// Sem isso o Chrome toma o fim do arraste como um "fling" e engole o toque seguinte (ele só vira clique no segundo toque).
async function arrastarComDedo(page: Page, ...pontos: { x: number; y: number; paradoMs?: number }[]) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: pontos[0].x, y: pontos[0].y }] });
  for (let k = 1; k < pontos.length; k++) {
    const [de, ate] = [pontos[k - 1], pontos[k]];
    for (let i = 1; i <= 12; i++) {
      const x = de.x + ((ate.x - de.x) * i) / 12;
      const y = de.y + ((ate.y - de.y) * i) / 12;
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y }] });
    }
  }
  const parado = pontos.at(-1)!.paradoMs;
  if (parado) await new Promise((ok) => setTimeout(ok, parado));
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
}

// Virada leve (revista.md 3): decidida no fim do gesto, com mais de 40px e |dx| > |dy| (ajuste de 2026-12-02).
async function celularDeToque(browser: Browser): Promise<Page> {
  const contexto = await browser.newContext({
    baseURL: "http://127.0.0.1:3000",
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  await contexto.addInitScript(() => localStorage.setItem("revista-dica-vista", "1"));
  return contexto.newPage();
}

test("virada por toque (390×844): 60px vira, 30px não, diagonal mais vertical que lateral não e para a direita volta", async ({ browser }) => {
  const page = await celularDeToque(browser);
  await page.goto(endereco());
  await aguardarMontada(page);

  await arrastarComDedo(page, { x: 250, y: 400 }, { x: 190, y: 400 });
  await expect(page).toHaveURL(urlTermina(2));
  await expect(titulo(page, nomeNaPagina(2))).toBeVisible();

  await arrastarComDedo(page, { x: 250, y: 400 }, { x: 220, y: 400 });
  await page.waitForTimeout(400);
  await expect(page).toHaveURL(urlTermina(2));

  await arrastarComDedo(page, { x: 250, y: 400 }, { x: 200, y: 340 });
  await page.waitForTimeout(400);
  await expect(page).toHaveURL(urlTermina(2));

  await arrastarComDedo(page, { x: 150, y: 400 }, { x: 210, y: 400 });
  await expect(page).not.toHaveURL(/[?&]p=/);
  await expect(capa(page)).toBeVisible();
  await page.context().close();
});

test("virada: a página que sai recebe sai-frente e, passados 800ms, só a atual fica à vista, com no máximo 3 páginas montadas", async ({ browser }) => {
  const page = await celularDeToque(browser);
  await page.goto(endereco("vestidos", PRIMEIRO_PRODUTO));
  await aguardarMontada(page);
  const saiu = await page.locator('[data-virada="atual"] [aria-roledescription="página"]').getAttribute("aria-label");

  await page.getByRole("button", { name: "Próxima página" }).press("Enter");
  await expect(page.locator('[data-virada="sai-frente"] [aria-roledescription="página"]')).toHaveAttribute("aria-label", saiu!);
  await page.waitForTimeout(800);
  const visiveis = await page.locator("[data-virada]").evaluateAll((els) =>
    els.filter((el) => getComputedStyle(el).visibility === "visible").map((el) => el.getAttribute("data-virada")),
  );
  expect(visiveis).toEqual(["atual"]);
  await expect(page.locator('section[aria-roledescription="página"]')).toHaveCount(3);

  // Várias viradas seguidas, sem esperar a anterior: nada se acumula.
  for (let k = 0; k < 4; k++) await page.keyboard.press("ArrowRight");
  await expect(page).toHaveURL(urlTermina(PRIMEIRO_PRODUTO + 5));
  expect(await page.locator('section[aria-roledescription="página"]').count()).toBeLessThanOrEqual(3);
  await page.context().close();
});

// Inclui a que sai, que segue à vista enquanto esmaece: nenhuma das duas gira nem desliza.
test("virada com movimento reduzido: nenhuma página à vista ganha transform durante a troca", async ({ browser }) => {
  const page = await celularDeToque(browser);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(endereco("vestidos", PRIMEIRO_PRODUTO));
  await aguardarMontada(page);
  const transforms = await page.evaluate(
    () =>
      new Promise<string[]>((ok) => {
        const vistos: string[] = [];
        const inicio = performance.now();
        const olhar = () => {
          for (const el of document.querySelectorAll("[data-virada], [data-virada] > [data-area], [data-lado]")) {
            const estilo = getComputedStyle(el);
            if (estilo.visibility === "visible") vistos.push(estilo.transform);
          }
          if (performance.now() - inicio < 400) requestAnimationFrame(olhar);
          else ok(vistos);
        };
        window.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight" }));
        requestAnimationFrame(olhar);
      }),
  );
  await expect(page).toHaveURL(urlTermina(PRIMEIRO_PRODUTO + 1));
  expect(transforms.length).toBeGreaterThan(3);
  expect(new Set(transforms)).toEqual(new Set(["none"]));
  await page.context().close();
});

// Virada de revista (ajustes do teste no celular, 2026-12-02): a folha gira na lombada da esquerda, por cima, e a de baixo fica
// parada e inteira. Mede no meio da animação (250ms depois do toque na seta), dentro da página, sem a ida e volta do Playwright.
type QuadroVirada = { sai: string; angulo: number; opacidade: string; duracao: string; atualTransform: string; atualOpacidade: string; atualAngulo: number; atualDuracao: string; zSai: number; zAtual: number };
async function medirVirada(page: Page, seta: "Próxima página" | "Página anterior"): Promise<QuadroVirada> {
  return page.evaluate(
    (rotulo) =>
      new Promise<QuadroVirada>((ok) => {
        const angulo = (t: string) => {
          if (t === "none") return 0;
          const m = new DOMMatrixReadOnly(t);
          return (Math.atan2(-m.m13, m.m11) * 180) / Math.PI;
        };
        document.querySelector<HTMLButtonElement>(`[data-virada="atual"] button[aria-label="${rotulo}"]`)!.click();
        setTimeout(() => {
          const sai = document.querySelector<HTMLElement>('[data-virada^="sai-"]')!;
          const atual = document.querySelector<HTMLElement>('[data-virada="atual"]')!;
          const folhaSai = getComputedStyle(sai.querySelector("[data-area]")!);
          const folhaAtual = getComputedStyle(atual.querySelector("[data-area]")!);
          ok({
            sai: sai.dataset.virada!,
            angulo: angulo(folhaSai.transform),
            opacidade: getComputedStyle(sai).opacity,
            duracao: folhaSai.transitionDuration,
            atualTransform: folhaAtual.transform,
            atualOpacidade: getComputedStyle(atual).opacity,
            atualAngulo: angulo(folhaAtual.transform),
            atualDuracao: folhaAtual.transitionDuration,
            zSai: Number(getComputedStyle(sai).zIndex),
            zAtual: Number(getComputedStyle(atual).zIndex),
          });
        }, 250);
      }),
    seta,
  );
}

test("virada no celular (390×844): a folha que sai gira na lombada por cima da próxima, parada; voltar é o espelho; 600ms nos dois sentidos", async ({ browser }) => {
  const page = await celularDeToque(browser);
  await page.goto(endereco("vestidos", PRIMEIRO_PRODUTO));
  await aguardarMontada(page);

  const ida = await medirVirada(page, "Próxima página");
  expect(ida.sai).toBe("sai-frente");
  expect(ida.angulo).toBeLessThan(-5); // a borda direita vem para a frente e vai para a esquerda
  expect(ida.angulo).toBeGreaterThan(-90);
  expect(ida.opacidade).toBe("1");
  expect(ida.atualTransform).toBe("none");
  expect(ida.atualOpacidade).toBe("1");
  expect(ida.zSai).toBeGreaterThan(ida.zAtual);
  expect(ida.duracao).toBe("0.6s");
  await expect(page).toHaveURL(urlTermina(PRIMEIRO_PRODUTO + 1));
  await page.waitForTimeout(800);

  const volta = await medirVirada(page, "Página anterior");
  expect(volta.sai).toBe("sai-tras");
  expect(volta.atualAngulo).toBeLessThan(-5); // a anterior vem por cima, de -90° até 0
  expect(volta.atualAngulo).toBeGreaterThan(-90);
  expect(volta.atualOpacidade).toBe("1");
  expect(volta.angulo).toBe(0);
  expect(volta.opacidade).toBe("1");
  expect(volta.zAtual).toBeGreaterThan(volta.zSai);
  expect(volta.atualDuracao).toBe(ida.duracao);
  await expect(page).toHaveURL(urlTermina(PRIMEIRO_PRODUTO));
  await page.context().close();
});

// No PC, as duas metades (a página que sai e depois a que entra) somam 800ms nos dois sentidos.
test("virada no PC (1440×900): as duas metades somam 800ms ao avançar e ao voltar", async ({ browser }) => {
  const contexto = await browser.newContext({ baseURL: "http://127.0.0.1:3000", viewport: { width: 1440, height: 900 } });
  await contexto.addInitScript(() => localStorage.setItem("revista-dica-vista", "1"));
  const page = await contexto.newPage();
  await page.goto(endereco("vestidos", 2));
  await aguardarMontada(page);
  const total = (tecla: string) =>
    page.evaluate((k) => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: k }));
      return new Promise<number>((ok) =>
        requestAnimationFrame(() => {
          const s = (v: string) => parseFloat(v) * (v.endsWith("ms") ? 1 : 1000);
          const fim = [...document.querySelectorAll('[data-virada="atual"] [data-lado], [data-virada^="sai-"] [data-lado]')].map((el) => {
            const e = getComputedStyle(el);
            return s(e.transitionDuration.split(",")[0]) + s(e.transitionDelay.split(",")[0]);
          });
          ok(Math.max(...fim));
        }),
      );
    }, tecla);
  expect(await total("ArrowRight")).toBe(800);
  await expect(page).toHaveURL(urlTermina(4));
  await page.waitForTimeout(1000);
  expect(await total("ArrowLeft")).toBe(800);
  await expect(page).toHaveURL(urlTermina(2));
  await contexto.close();
});

test("virada no PC (1440×900): a página nova só passa à frente na metade do giro, também ao ir, voltar e ir de novo", async ({ browser }) => {
  const contexto = await browser.newContext({ baseURL: "http://127.0.0.1:3000", viewport: { width: 1440, height: 900 } });
  await contexto.addInitScript(() => localStorage.setItem("revista-dica-vista", "1"));
  const page = await contexto.newPage();
  await page.goto(endereco("vestidos", 2));
  await aguardarMontada(page);
  // Vira e diz, 150ms depois (a folha ainda está de pé), se a página que entra está por cima da que sai.
  const novaNaFrente = (tecla: string) =>
    page.evaluate(async (k) => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: k }));
      await new Promise((ok) => setTimeout(ok, 150));
      const [entra, sai] = ['[data-virada="atual"]', '[data-virada^="sai-"]'].map((q) => document.querySelector(q)!);
      const diferenca = Number(getComputedStyle(entra).zIndex) - Number(getComputedStyle(sai).zIndex);
      // Empate: fica por cima quem vem depois na página.
      return diferenca > 0 || (diferenca === 0 && (sai.compareDocumentPosition(entra) & Node.DOCUMENT_POSITION_FOLLOWING) > 0);
    }, tecla);
  for (const tecla of ["ArrowRight", "ArrowLeft", "ArrowRight", "ArrowLeft"]) {
    expect(await novaNaFrente(tecla), tecla).toBe(false);
    await page.waitForTimeout(1200);
  }
  // Mudou de ideia no começo do giro: a folha que estava virando continua por cima enquanto volta.
  expect(await novaNaFrente("ArrowRight")).toBe(false);
  expect(await novaNaFrente("ArrowLeft")).toBe(true);
  await contexto.close();
});

test("virada com mouse (1440×900): arraste de 80px vira o spread, o teclado vira e o histórico não cresce", async ({ browser }) => {
  const contexto = await browser.newContext({ baseURL: "http://127.0.0.1:3000", viewport: { width: 1440, height: 900 } });
  await contexto.addInitScript(() => localStorage.setItem("revista-dica-vista", "1"));
  const page = await contexto.newPage();
  await page.goto(endereco());
  await aguardarMontada(page);
  const historico = await page.evaluate(() => history.length);

  await page.mouse.move(1000, 450);
  await page.mouse.down();
  await page.mouse.move(920, 450, { steps: 8 });
  await page.mouse.up();
  await expect(page).toHaveURL(urlTermina(2));
  await expect(titulo(page, nomeNaPagina(2))).toBeVisible();

  await page.keyboard.press("ArrowRight");
  await expect(page).toHaveURL(urlTermina(4));
  await page.keyboard.press("ArrowLeft");
  await expect(page).toHaveURL(urlTermina(2));
  expect(await page.evaluate(() => history.length)).toBe(historico);
  await contexto.close();
});

test("virada: deslizar que começa num botão de tamanho vira a página e não marca o tamanho", async ({ browser }) => {
  const page = await celularDeToque(browser);
  await page.goto(loja.enderecoDoProduto("Vestido Aurora"));
  await aguardarMontada(page);
  const n = Number(new URL(page.url()).searchParams.get("p"));
  const m = mais(page, "M");
  const antes = (await quantos(page, "M").textContent())!;
  const caixa = (await m.boundingBox())!;
  const y = caixa.y + caixa.height / 2;

  await arrastarComDedo(page, { x: caixa.x + caixa.width / 2, y }, { x: caixa.x + caixa.width / 2 - 80, y });
  await expect(page).toHaveURL(urlTermina(n + 1));
  await page.keyboard.press("ArrowLeft");
  await expect(page).toHaveURL(urlTermina(n));
  await expect(quantos(page, "M")).toHaveText(antes);

  // Com mouse, o clique que fecha o arraste também é engolido.
  const contexto = await browser.newContext({ baseURL: "http://127.0.0.1:3000", viewport: { width: 1440, height: 900 } });
  await contexto.addInitScript(() => localStorage.setItem("revista-dica-vista", "1"));
  const pc = await contexto.newPage();
  await pc.goto(loja.enderecoDoProduto("Vestido Aurora"));
  await aguardarMontada(pc);
  const regiao = pc.getByRole("region", { name: /: Vestido Aurora$/ });
  const mPc = mais(regiao, "M");
  const antesPc = (await quantos(regiao, "M").textContent())!;
  const c = (await mPc.boundingBox())!;
  const url = pc.url();
  await pc.mouse.move(c.x + c.width / 2, c.y + c.height / 2);
  await pc.mouse.down();
  await pc.mouse.move(c.x + c.width / 2 + 80, c.y + c.height / 2, { steps: 8 });
  await pc.mouse.move(c.x + c.width / 2, c.y + c.height / 2, { steps: 8 }); // volta e solta sobre o mesmo botão
  await pc.mouse.up();
  await pc.waitForTimeout(300);
  expect(pc.url()).toBe(url); // voltou ao ponto de partida: não vira
  await expect(quantos(regiao, "M")).toHaveText(antesPc);
  await contexto.close();
  await page.context().close();
});

test("virada: depois de deslizar com o dedo, Enter e Espaço nos controles da nova página funcionam", async ({ browser }) => {
  const page = await celularDeToque(browser);
  await page.goto(endereco("vestidos", PRIMEIRO_PRODUTO - 1));
  await aguardarMontada(page);
  await arrastarComDedo(page, { x: 250, y: 400 }, { x: 170, y: 400 }); // o toque que desliza não gera clique
  await expect(page).toHaveURL(urlTermina(PRIMEIRO_PRODUTO));
  await expect(titulo(page, nomeNaPagina(PRIMEIRO_PRODUTO))).toBeVisible();

  await mais(page, "M").focus();
  await page.keyboard.press("Space");
  await expect(quantos(page, "M")).toHaveText("1");
  // Com a foto inteira, o botão do pé é "Ver opções" (ajuste de 2026-12-02): o Enter desce; depois da proteção, o
  // Enter adiciona. Espera a virada terminar, porque ela devolve a página que chegou à foto inteira.
  await page.waitForTimeout(800);
  await atual(page).getByRole("button", { name: /^Ver opções/ }).focus();
  await page.keyboard.press("Enter");
  await expect(atual(page).getByRole("button", { name: /^Adicionar/ })).toBeFocused();
  await page.waitForTimeout(700);
  await page.keyboard.press("Enter");
  await expect(barra(page)).toContainText("1 peça");
  await page.context().close();
});

test("na página de produto, a área de informações rola com o dedo e o arraste lateral nela vira a página", async ({ browser }) => {
  const page = await novaPagina(browser);
  const n = PRIMEIRO_PRODUTO;
  await page.goto(endereco("vestidos", n));
  await aguardarMontada(page);
  const info = atual(page).locator(".overflow-y-auto").first();
  await expect(info).toBeVisible();
  // Garante que há o que rolar, seja qual for o tamanho da descrição semeada.
  await info.evaluate((el) => {
    (el as HTMLElement).style.maxHeight = "120px";
  });
  const caixa = (await info.boundingBox())!;
  const meio = { x: caixa.x + caixa.width / 2, y: caixa.y + caixa.height / 2 };

  await arrastarComDedo(page, { x: meio.x, y: meio.y + 40 }, { x: meio.x + 2, y: meio.y - 40 });
  await expect.poll(() => info.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
  await expect(page).toHaveURL(urlTermina(n));

  await arrastarComDedo(page, { x: caixa.x + caixa.width - 20, y: meio.y }, { x: caixa.x + 20, y: meio.y + 4 });
  await expect(page).toHaveURL(urlTermina(n + 1));
  await page.context().close();
});

// Ajuste de 2026-12-02: o gesto decide no começo se é de virar ou de rolar, e nunca faz os dois.
async function infoRolavel(page: Page) {
  const info = atual(page).locator(".overflow-y-auto").first();
  await info.evaluate((el) => {
    (el as HTMLElement).style.maxHeight = "120px";
  });
  return { info, caixa: (await info.boundingBox())! };
}

test("polegar em arco: começa inclinado para o lado, vira a página e não rola as informações", async ({ browser }) => {
  const page = await novaPagina(browser);
  const n = PRIMEIRO_PRODUTO;
  await page.goto(endereco("vestidos", n));
  await aguardarMontada(page);
  const { info, caixa } = await infoRolavel(page);
  const y = caixa.y + caixa.height - 10;
  // Arco da direita para a esquerda: sobe bastante no começo, mas já inclinado para o lado; depois vai quase só para o lado.
  await arrastarComDedo(page, { x: caixa.x + caixa.width - 20, y }, { x: caixa.x + caixa.width - 50, y: y - 45 }, { x: caixa.x + 30, y: y - 80 });
  await expect(page).toHaveURL(urlTermina(n + 1));
  expect(await info.evaluate((el) => el.scrollTop)).toBe(0);
  await page.context().close();
});

test("rolar: começa quase reto para cima, rola as informações e não vira, mesmo se o dedo depois for para o lado", async ({ browser }) => {
  const page = await novaPagina(browser);
  const n = PRIMEIRO_PRODUTO;
  await page.goto(endereco("vestidos", n));
  await aguardarMontada(page);
  const { info, caixa } = await infoRolavel(page);
  const y = caixa.y + caixa.height - 10;
  await arrastarComDedo(page, { x: caixa.x + caixa.width - 20, y }, { x: caixa.x + caixa.width - 25, y: y - 60 }, { x: caixa.x + 20, y: y - 70 });
  await page.waitForTimeout(400);
  await expect(page).toHaveURL(urlTermina(n));
  expect(await info.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
  await page.context().close();
});

test("dica no celular em toda visita: o canto dobra 2 vezes e para, volta depois de 5s parada na capa, e a assistente espera o canto", async ({ browser }) => {
  const page = await novaPagina(browser);
  await page.goto(endereco());
  await aguardarMontada(page);
  const texto = page.getByText("Deslize para folhear");
  const canto = page.locator("[data-dica-canto]");
  const assistente = page.locator('button[aria-label="Conversar com a assistente de IA"]');
  await expect(texto).toBeVisible();
  await expect(canto).toHaveCount(1);
  await expect(page.getByText("Arraste para folhear")).toHaveCount(0); // a dica antiga saiu
  if (await assistente.count()) await expect(assistente).toBeHidden();

  // 0,6s + 2 ciclos de 2,8s: o canto para; o texto fica.
  await expect(canto).toHaveCount(0, { timeout: 9000 });
  await expect(texto).toBeVisible();
  if (await assistente.count()) await expect(assistente).toBeVisible();
  // Parada na capa: 5s depois, o canto dobra de novo.
  await expect(canto).toHaveCount(1, { timeout: 8000 });

  await arrastarComDedo(page, { x: 300, y: 400 }, { x: 60, y: 404 });
  await expect(page).toHaveURL(urlTermina(2));
  await expect(texto).toBeHidden();

  // Outra visita (mesmo com a dica do PC já vista): a dica do celular aparece de novo.
  await page.evaluate(() => localStorage.setItem("revista-dica-vista", "1"));
  await page.goto(endereco());
  await aguardarMontada(page);
  await expect(page.getByText("Deslize para folhear")).toBeVisible();
  await expect(page.locator("[data-dica-canto]")).toHaveCount(1);
  await page.context().close();
});

async function paginaDesktop(browser: Browser): Promise<Page> {
  const contexto = await browser.newContext({ baseURL: "http://127.0.0.1:3000", viewport: { width: 1280, height: 800 } });
  return contexto.newPage();
}

test("dica no PC: fundo escurecido com a seta para o ›; clicar fora fecha sem virar e ela não volta", async ({ browser }) => {
  const page = await paginaDesktop(browser);
  await page.goto(endereco());
  await aguardarMontada(page);
  const dica = page.locator("[data-dica-pc]");
  await expect(dica).toBeVisible();
  await expect(dica.getByText("Clique na seta para folhear")).toBeVisible();

  await page.mouse.click(400, 400);
  await expect(dica).toHaveCount(0);
  await expect(page).not.toHaveURL(/[?&]p=/);

  await page.reload();
  await aguardarMontada(page);
  await expect(page.locator("[data-dica-pc]")).toHaveCount(0);
  await page.context().close();
});

test("dica no PC: clicar no › destacado fecha a dica e já vira a página", async ({ browser }) => {
  const page = await paginaDesktop(browser);
  await page.goto(endereco());
  await aguardarMontada(page);
  await expect(page.locator("[data-dica-pc]")).toBeVisible();
  const seta = page.locator("main > button").last(); // a seta lateral direita
  const caixa = (await seta.boundingBox())!;
  await page.mouse.click(caixa.x + caixa.width / 2, caixa.y + caixa.height / 2);
  await expect(page.locator("[data-dica-pc]")).toHaveCount(0);
  await expect(page).toHaveURL(/[?&]p=2$/);
  await page.context().close();
});

const sobrepoe = (a: { x: number; y: number; width: number; height: number }, b: typeof a) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

test("celular sem rodapé: setas à vista e assistente de 48px, sem brilho, ao lado do Adicionar", async ({ browser }) => {
  const page = await novaPagina(browser);
  await page.addInitScript(() => localStorage.setItem("revista-dica-vista", "1"));
  const n = PRIMEIRO_PRODUTO;
  await page.goto(endereco("vestidos", n));
  await aguardarMontada(page);
  await expect(page.locator("footer")).toBeHidden();
  await expect(page.getByRole("button", { name: "Próxima página" })).toBeVisible();

  const botaoChat = page.getByRole("button", { name: "Conversar com a assistente" });
  const botaoAdicionar = atual(page).locator("[data-pe] button"); // com a foto inteira, ele diz "Ver opções"
  await expect(botaoAdicionar).toHaveText(/^Ver opções/);
  const centro = async (l: typeof botaoChat) => { const c = (await l.boundingBox())!; return c.y + c.height / 2; };
  // O botão desliza até a linha do Adicionar (transição de 300ms ao abrir direto num produto).
  await expect.poll(async () => Math.abs((await centro(botaoChat)) - (await centro(botaoAdicionar)))).toBeLessThan(6);
  const chat = (await botaoChat.boundingBox())!;
  const adicionar = (await botaoAdicionar.boundingBox())!;
  expect(chat.width).toBe(48);
  expect(chat.height).toBe(48);
  expect(sobrepoe(chat, adicionar)).toBe(false);
  expect(adicionar.x + adicionar.width).toBeLessThan(chat.x);
  expect(chat.y + chat.height).toBeLessThanOrEqual(740); // dentro da tela
  await expect(botaoChat.locator("svg.lucide-sparkle")).toHaveCount(0); // D2: sem brilho de IA

  await page.getByRole("button", { name: "Próxima página" }).click();
  await expect(page).toHaveURL(urlTermina(n + 1));
  await page.context().close();
});

// Setas sobre a foto (revista.md 2 e 6, Fase 13) e indicador "N de T" no cabeçalho (ajustes de 2026-12-02), celular de toque.
const centroY = (c: { y: number; height: number }) => c.y + c.height / 2;
const setaAnterior = (page: Page) => page.getByRole("button", { name: "Página anterior" });
const setaProxima = (page: Page) => page.getByRole("button", { name: "Próxima página" });

const indicador = (page: Page) => page.locator("header").getByText(/^\d+ de \d+$/);

test("assistente: balão IA na cor da loja; a frase aparece na primeira peça, some sozinha e não volta na mesma visita", async ({ browser }) => {
  const page = await novaPagina(browser);
  await semDica(page);
  await page.goto(endereco());
  await aguardarMontada(page);
  const frase = page.getByText("Ficou com dúvida? Pergunte à IA");
  await page.waitForTimeout(1800);
  await expect(frase).toBeHidden(); // na capa, não
  await page.getByRole("button", { name: "Próxima página" }).click();
  await expect(frase).toBeVisible();
  const botaoChat = page.getByRole("button", { name: "Conversar com a assistente de IA" });
  await expect(botaoChat).toContainText("IA");
  const cores = await botaoChat.evaluate((el) => [getComputedStyle(el).backgroundColor, getComputedStyle(document.querySelector("[data-pe] button")!).backgroundColor]);
  expect(cores[0]).toBe(cores[1]);
  await expect(frase).toBeHidden({ timeout: 8000 });
  await page.reload();
  await aguardarMontada(page);
  await page.waitForTimeout(1800);
  await expect(frase).toBeHidden();
  await page.context().close();
});

test("setas no meio da foto e nada de etiqueta da página (390×844)", async ({ browser }) => {
  const page = await celularDeToque(browser);
  await page.goto(endereco("vestidos", PRIMEIRO_PRODUTO + 3));
  await aguardarMontada(page);
  expect(await page.evaluate(() => matchMedia("(hover: hover) and (pointer: fine)").matches)).toBe(false);
  await expect(page.locator("footer")).toBeHidden();
  await expect(page.locator("[data-etiqueta-pagina]")).toHaveCount(0);

  const moldura = atual(page).locator("[data-moldura]");
  for (const seta of [setaAnterior(page), setaProxima(page)]) {
    await expect(seta).toBeVisible();
    await expect.poll(async () => Math.abs(centroY((await seta.boundingBox())!) - centroY((await moldura.boundingBox())!))).toBeLessThanOrEqual(4);
    const c = (await seta.boundingBox())!;
    expect(c.width).toBeGreaterThanOrEqual(44);
    expect(c.height).toBeGreaterThanOrEqual(44);
  }

  // Ao subir as informações, as setas saem de cima delas.
  await atual(page).locator("[data-corpo]").evaluate((el) => { el.scrollTop = 100; });
  for (const el of [setaAnterior(page), setaProxima(page)]) {
    await expect(el).toHaveCSS("opacity", "0");
    await expect(el).toHaveCSS("pointer-events", "none");
  }

  // A página nova abre do alto, com as setas de volta.
  await page.keyboard.press("ArrowRight");
  await expect(page).toHaveURL(urlTermina(PRIMEIRO_PRODUTO + 4));
  await expect.poll(() => atual(page).locator("[data-corpo]").evaluate((el) => el.scrollTop)).toBe(0);
  await expect(setaProxima(page)).toHaveCSS("opacity", "1");

  // A página que saiu ainda solta eventos da rolagem por inércia depois da virada: eles não escondem as setas da nova.
  await page.locator('[data-virada]:not([data-virada="atual"]) [data-corpo]').first().evaluate((el) => {
    el.scrollTop = 100;
    el.dispatchEvent(new Event("scroll"));
  });
  await page.waitForTimeout(300);
  await expect(setaProxima(page)).toHaveCSS("opacity", "1");
  await page.context().close();
});

test("indicador (390×844): N de T em 12px no cabeçalho, logo abaixo do nome, no mesmo lugar na capa, no produto e na final, sem pontos de página", async ({ browser }) => {
  const page = await celularDeToque(browser);
  const total = revista().paginas.length;
  await page.goto(endereco());
  await aguardarMontada(page);
  await expect(indicador(page)).toHaveText(`1 de ${total}`);
  await expect(indicador(page)).toHaveCSS("font-size", "12px");
  await expect(indicador(page)).toHaveCSS("color", "rgb(87, 82, 75)"); // --tinta-2
  const nome = (await page.locator("header").getByText(loja.nome, { exact: true }).boundingBox())!;
  const naCapa = (await indicador(page).boundingBox())!;
  expect(naCapa.y).toBeGreaterThanOrEqual(nome.y + nome.height - 1); // logo abaixo do nome
  await expect(page.locator("[data-pontos]")).toHaveCount(0);

  await setaProxima(page).click();
  await expect(indicador(page)).toHaveText(`2 de ${total}`);
  const noProduto = (await indicador(page).boundingBox())!;
  expect(Math.abs(noProduto.y - naCapa.y)).toBeLessThanOrEqual(2);
  expect(Math.abs(noProduto.x + noProduto.width / 2 - (naCapa.x + naCapa.width / 2))).toBeLessThanOrEqual(2);
  await expect(page.locator("[data-pontos]")).toHaveCount(0);

  await page.goto(endereco("vestidos", total));
  await aguardarMontada(page);
  await expect(indicador(page)).toHaveText(`${total} de ${total}`);
  expect(Math.abs((await indicador(page).boundingBox())!.y - naCapa.y)).toBeLessThanOrEqual(2);
  await page.context().close();
});

test("na capa e na final as setas ficam no meio da página", async ({ browser }) => {
  const page = await celularDeToque(browser);
  const folha = () => atual(page).locator('[aria-roledescription="página"]');
  await page.goto(endereco());
  await aguardarMontada(page);
  // Primeira página: a seta da esquerda fica desligada (aria-disabled, focável) e fora da vista.
  await expect(setaAnterior(page)).toBeDisabled();
  await expect(setaAnterior(page)).toHaveCSS("opacity", "0");
  await expect.poll(async () => Math.abs(centroY((await setaProxima(page).boundingBox())!) - centroY((await folha().boundingBox())!))).toBeLessThanOrEqual(4);

  await page.goto(endereco("vestidos", revista().paginas.length));
  await aguardarMontada(page);
  await expect(setaProxima(page)).toBeDisabled(); // última página
  await expect(setaProxima(page)).toHaveCSS("opacity", "0");
  await expect.poll(async () => Math.abs(centroY((await setaAnterior(page).boundingBox())!) - centroY((await folha().boundingBox())!))).toBeLessThanOrEqual(4);
  await page.context().close();
});

test("produto sem foto: as setas ficam no meio do quadro Sem foto, não sobre o texto", async ({ browser }) => {
  test.setTimeout(120_000);
  const id = novoId();
  const minima = await semearLoja({ email: `e2e-${id}@example.test`, slug: `e2e-${id}`, nome: `Moda Sem Foto ${id}`, senha: SENHA, minima: true });
  try {
    await comBanco(async (c) => {
      await c.query(
        `insert into public.produtos (loja_id, categoria_id, nome, descricao, preco_centavos, ordem, tamanhos, status, publicado_em)
         select p.loja_id, p.categoria_id, 'Peça Sem Foto', 'Sem foto ainda.', 5000, 99, '{P}', 'publicado', now() - interval '60 days'
           from public.produtos p where p.loja_id = $1 limit 1`,
        [minima.lojaId],
      );
    });
    const page = await celularDeToque(browser);
    await page.goto(`/${minima.slug}?p=3`);
    await aguardarMontada(page);
    const semFoto = atual(page).getByText("Sem foto", { exact: true });
    await expect(semFoto).toBeVisible();
    const quadro = (await semFoto.boundingBox())!;
    for (const seta of [setaAnterior(page), setaProxima(page)]) {
      await expect.poll(async () => Math.abs(centroY((await seta.boundingBox())!) - centroY(quadro))).toBeLessThanOrEqual(4);
      expect(sobrepoe((await seta.boundingBox())!, (await titulo(page, "Peça Sem Foto").boundingBox())!)).toBe(false);
    }
    await page.context().close();
  } finally {
    await removerLoja(minima.email, minima.senha);
  }
});

test("teclado nas setas da foto (390×844): Enter vira e o foco passa para a mesma seta da página nova, inclusive na última", async ({ browser }) => {
  const page = await celularDeToque(browser);
  const total = revista().paginas.length;
  const focoNoBody = () => page.evaluate(() => document.activeElement === document.body);
  await page.goto(endereco("vestidos", PRIMEIRO_PRODUTO));
  await aguardarMontada(page);

  await setaProxima(page).focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(urlTermina(PRIMEIRO_PRODUTO + 1));
  await expect(atual(page).getByRole("button", { name: "Próxima página" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(urlTermina(PRIMEIRO_PRODUTO + 2));
  await expect(atual(page).getByRole("button", { name: "Próxima página" })).toBeFocused();
  expect(await focoNoBody()).toBe(false);

  // Na última página a seta fica desligada (aria-disabled), mas o foco continua nela, e outro Enter não faz nada.
  await page.goto(endereco("vestidos", total - 1));
  await aguardarMontada(page);
  await setaProxima(page).focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(urlTermina(total));
  const ultima = atual(page).getByRole("button", { name: "Próxima página" });
  await expect(ultima).toBeFocused();
  await expect(ultima).toHaveAttribute("aria-disabled", "true");
  expect(await focoNoBody()).toBe(false);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(urlTermina(total));
  await expect(ultima).toBeFocused();

  // Voltando pela seta da esquerda, o foco segue em Página anterior.
  await atual(page).getByRole("button", { name: "Página anterior" }).focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(urlTermina(total - 1));
  await expect(atual(page).getByRole("button", { name: "Página anterior" })).toBeFocused();
  await page.context().close();
});

test("10 viradas seguidas pelas setas, sem esperar a animação, terminam na página certa com no máximo 3 páginas montadas", async ({ browser }) => {
  const page = await celularDeToque(browser);
  await page.goto(endereco());
  await aguardarMontada(page);
  const total = revista().paginas.length;
  expect(total).toBe(11);
  for (let k = 0; k < 10; k++) {
    await setaProxima(page).dispatchEvent("click");
    expect(await page.locator('section[aria-roledescription="página"]').count()).toBeLessThanOrEqual(3);
  }
  await expect(page).toHaveURL(urlTermina(total));
  await expect(atual(page).getByRole("heading", { name: loja.nome })).toBeVisible();
  expect(await page.locator('section[aria-roledescription="página"]').count()).toBeLessThanOrEqual(3);
  await page.context().close();
});

test("barra do carrinho: faixa de papel de 64px com o total à esquerda e Ver carrinho contornado à direita", async ({ browser }) => {
  const page = await celularDeToque(browser);
  await page.goto(loja.enderecoDoProduto("Vestido Aurora"));
  await aguardarMontada(page);
  await mais(page, "M").click();
  await botaoAdicionar(atual(page)).click();
  await expect(barra(page)).toHaveAttribute("aria-haspopup", "dialog");

  const faixa = page.locator("[data-barra-carrinho]");
  await expect(faixa).toBeVisible();
  const f = (await faixa.boundingBox())!;
  expect(f.height).toBe(64);
  expect(f.width).toBe(390);
  await expect(faixa).toHaveCSS("border-top-width", "1px");
  await expect(faixa).toHaveCSS("background-color", "rgb(250, 248, 244)");

  const total = faixa.getByText(/^1 peça · R\$\s?129,90$/);
  await expect(total).toBeVisible();
  await expect(faixa.getByText("Faltam 11 peças para o pedido mínimo de 12")).toBeVisible();
  const ver = faixa.locator("[data-ver-carrinho]");
  await expect(ver).toHaveText("Ver carrinho");
  await expect(ver).toHaveCSS("border-top-width", "1px");
  await expect(ver.locator("svg.lucide-shopping-bag")).toHaveCount(1);
  expect((await total.boundingBox())!.x).toBeLessThan((await ver.boundingBox())!.x);

  // A página encolhe: nada dela fica embaixo da barra.
  const main = (await page.locator("main").boundingBox())!;
  expect(main.y + main.height).toBeLessThanOrEqual(f.y + 0.5);
  await page.context().close();
});

test("PC com mouse em janela estreita (700×900): uma página por vez, com margem, rodapé de setas e sem indicador no cabeçalho nem barra", async ({ browser }) => {
  const contexto = await browser.newContext({ baseURL: "http://127.0.0.1:3000", viewport: { width: 700, height: 900 } });
  await contexto.addInitScript(() => localStorage.setItem("revista-dica-vista", "1"));
  const page = await contexto.newPage();
  const n = revista().paginas.length;
  await page.goto(loja.enderecoDoProduto("Vestido Aurora"));
  await aguardarMontada(page);
  await mais(page, "M").click();
  await botaoAdicionar(page).click();
  await page.goto(endereco());
  await aguardarMontada(page);

  const rodape = page.locator("footer");
  await expect(rodape).toBeVisible();
  await expect(rodape.getByRole("button", { name: "Página anterior" })).toBeVisible();
  await expect(rodape.getByRole("button", { name: "Próxima página" })).toBeVisible();
  await expect(rodape.getByText(`1 de ${n}`, { exact: true })).toBeVisible();
  await expect(page.locator("header").getByText(`1 de ${n}`, { exact: true })).toBeHidden(); // o rodapé já mostra
  await expect(barra(page)).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Abrir sacola, 1 peça/ })).toBeVisible(); // o carrinho fica no cabeçalho, como na tela larga

  const area = (await atual(page).locator('[aria-roledescription="página"]').boundingBox())!;
  const main = (await page.locator("main").boundingBox())!;
  const caixaRodape = (await rodape.boundingBox())!;
  expect(area.y - main.y).toBeGreaterThan(0);
  expect(caixaRodape.y - (area.y + area.height)).toBeGreaterThan(0);

  await rodape.getByRole("button", { name: "Próxima página" }).click();
  await expect(rodape.getByText(`2 de ${n}`, { exact: true })).toBeVisible();
  await contexto.close();
});

test("celular, primeira visita: na capa só a dica aparece; a assistente surge depois da primeira virada", async ({ browser }) => {
  const page = await novaPagina(browser);
  await page.goto(endereco());
  await aguardarMontada(page);
  await expect(page.locator("[data-dica-canto]")).toHaveCount(1);
  const chat = page.getByRole("button", { name: "Conversar com a assistente" });
  await expect(chat).toBeHidden();
  await arrastarComDedo(page, { x: 300, y: 400 }, { x: 60, y: 404 });
  await expect(page).toHaveURL(urlTermina(2));
  await expect(chat).toBeVisible();
  await page.context().close();
});

for (const aparelho of ["celular", "PC"] as const) {
  test(`sumário: gaveta pela esquerda lista os produtos da revista e pula para o escolhido (${aparelho})`, async ({ browser }) => {
    const page = aparelho === "PC" ? await paginaDesktop(browser) : await novaPagina(browser);
    await semDica(page);
    const paginas = revista().paginas;
    const nomeAtual = nomeNaPagina(3);
    await page.goto(endereco("vestidos", 3));
    await aguardarMontada(page);
    await page.getByRole("button", { name: "Abrir sumário" }).click();
    const sumario = page.getByRole("dialog", { name: "Sumário" });
    await expect(sumario).toBeVisible();
    await expect(atual(page)).toBeVisible();

    // Encostada na borda esquerda, em toda a altura, com min(85vw, 360px) de largura.
    const largura = aparelho === "PC" ? 360 : MOBILE.width * 0.85;
    await expect.poll(async () => Math.round((await sumario.boundingBox())!.x)).toBe(0);
    const caixa = (await sumario.boundingBox())!;
    expect(caixa.width).toBeCloseTo(largura, 0);
    expect(caixa.y).toBe(0);
    expect(caixa.height).toBe(aparelho === "PC" ? 800 : MOBILE.height);

    // Todos os produtos da revista, cada um com miniatura (versão de 160, preguiçosa), nome e preço.
    const itens = sumario.getByRole("listitem");
    await expect(itens).toHaveCount(paginas.length - 2);
    const aurora = itens.filter({ hasText: "Vestido Aurora" });
    await expect(aurora.locator("img")).toHaveAttribute("src", /-160\.webp$/);
    await expect(aurora.locator("img")).toHaveAttribute("loading", "lazy");
    await expect(aurora).toContainText(/R\$\s*129,90/);

    // Só o item da página atual tem aria-current; "Esgotado" só no produto sem estoque algum.
    await expect(sumario.locator("[aria-current]")).toHaveCount(1);
    await expect(itens.filter({ hasText: nomeAtual }).getByRole("button")).toHaveAttribute("aria-current", "true");
    await expect(sumario.getByText("Esgotado", { exact: true })).toHaveCount(1);
    await expect(itens.filter({ hasText: "Vestido Esgotado" })).toContainText("Esgotado");
    await expect(aurora).not.toContainText("Esgotado");

    // Escolher o produto sem estoque pula para a página dele.
    await itens.filter({ hasText: "Vestido Esgotado" }).getByRole("button").click();
    await expect(sumario).toBeHidden();
    await expect(page).toHaveURL(/[?&]p=\d+$/);
    await expect(page).not.toHaveURL(urlTermina(3));
    await expect(titulo(page, "Vestido Esgotado")).toBeVisible();

    await page.getByRole("button", { name: "Abrir sumário" }).click();
    await expect(sumario.locator("[aria-current]")).toContainText("Vestido Esgotado");
    // "Ver todas as revistas" leva à Banca.
    await sumario.getByRole("button", { name: "Ver todas as revistas" }).click();
    await expect(page).toHaveURL(new RegExp(`/${loja.slug}$`));
    await aguardarBanca(page);
    await expect(banca(page)).toBeVisible();
    await page.context().close();
  });
}

test("link com ?p=5 não mostra a capa antes da página pedida", async ({ browser }) => {
  const page = await novaPagina(browser);
  // Atrasa o JavaScript: o HTML do servidor (que traz a capa) fica na tela por tempo suficiente para a captura.
  await page.route("**/_next/static/**/*.js", async (rota) => {
    await new Promise((ok) => setTimeout(ok, 1500));
    await rota.continue();
  });
  // A cada quadro pintado, registra se a capa (h1 da revista) esteve visível.
  await page.addInitScript(() => {
    (window as unknown as { __capa: boolean }).__capa = false;
    const olhar = () => {
      const h1 = document.querySelector("h1");
      if (h1 && h1.checkVisibility({ visibilityProperty: true, checkVisibilityCSS: true }) && h1.getBoundingClientRect().width > 0) {
        (window as unknown as { __capa: boolean }).__capa = true;
      }
      requestAnimationFrame(olhar);
    };
    requestAnimationFrame(olhar);
  });
  await page.goto(endereco("vestidos", 5), { waitUntil: "commit" });
  await aguardarMontada(page);
  await expect(titulo(page, nomeNaPagina(5))).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { __capa: boolean }).__capa)).toBe(false);
  await page.context().close();
});

test("cada categoria tem sua revista com capa, produtos e página final", async ({ browser }) => {
  const page = await novaPagina(browser);
  await semDica(page);
  const vestidos = revista("vestidos");
  await page.goto(endereco("vestidos"));
  await aguardarMontada(page);
  const pagina = atual(page);
  await expect(capa(page)).toBeVisible();
  // O nome da loja fica no alto da capa, acima do título da revista (o cabeçalho também mostra o nome: por isso o escopo).
  const nomeLoja = pagina.getByText(loja.nome, { exact: true });
  await expect(nomeLoja).toBeVisible();
  expect((await nomeLoja.boundingBox())!.y).toBeLessThan((await capa(page).boundingBox())!.y);
  await expect(pagina.getByText(`${vestidos.paginas.length - 2} modelos`, { exact: true })).toBeVisible();

  // Os produtos vêm depois da capa, na ordem da revista, e a última página é a final.
  await page.goto(endereco("vestidos", PRIMEIRO_PRODUTO));
  await aguardarMontada(page);
  await expect(titulo(page, nomeNaPagina(PRIMEIRO_PRODUTO))).toBeVisible();
  await page.goto(endereco("vestidos", vestidos.paginas.length));
  await aguardarMontada(page);
  await expect(page.getByRole("heading", { level: 2, name: loja.nome })).toBeVisible();
  await expect(page.getByRole("link", { name: "Chamar no WhatsApp" })).toBeVisible();

  // Outra categoria, outra revista.
  await page.goto(endereco("calcas"));
  await aguardarMontada(page);
  await expect(capa(page, "Calças")).toBeVisible();
  await expect(atual(page).getByText(`${revista("calcas").paginas.length - 2} modelos`, { exact: true })).toBeVisible();
  await page.context().close();
});

const proximaDe = (slug: string) => loja.revistas[(loja.revistas.findIndex((r) => r.slug === slug) + 1) % loja.revistas.length];
const cartaoProxima = /^Próxima revista/;

test("página final mostra o cartão Próxima revista e ele abre a próxima (celular)", async ({ browser }) => {
  const page = await novaPagina(browser);
  await semDica(page);
  const ultima = loja.revistas.at(-1)!; // a última leva à primeira
  await page.goto(endereco(ultima.slug, ultima.paginas.length));
  await aguardarMontada(page);
  const historico = await page.evaluate(() => history.length);
  const cartao = atual(page).getByRole("button", { name: cartaoProxima });
  await expect(cartao).toContainText(loja.revistas[0].titulo);
  await cartao.click();
  await expect(page).toHaveURL(new RegExp(`/${loja.slug}/${loja.revistas[0].slug}$`));
  await expect(capa(page, loja.revistas[0].titulo)).toBeVisible();
  expect(await page.evaluate(() => history.length)).toBe(historico); // trocou o endereço sem empilhar
  await page.context().close();
});

test("página final mostra o cartão Próxima revista e ele abre a próxima (PC, final à esquerda e à direita)", async ({ browser }) => {
  const page = await paginaDesktop(browser);
  await semDica(page);
  const categorias = loja.revistas.filter((r) => r.slug !== "destaques" && r.slug !== "novidades");
  const esquerda = categorias.find((r) => (r.paginas.length - 1) % 2 === 1); // índice da final ímpar: cai à esquerda
  const direita = categorias.find((r) => (r.paginas.length - 1) % 2 === 0);
  expect(esquerda, "uma revista com a final à esquerda").toBeTruthy();
  expect(direita, "uma revista com a final à direita").toBeTruthy();
  const final = page.getByRole("region", { name: /^Página \d+ de \d+: Contato e informações/ });
  const paginaDoCartao = page.getByRole("region", { name: "Próxima revista" });

  // Final à esquerda: o cartão ocupa sozinho a página da direita.
  await page.goto(endereco(esquerda!.slug, esquerda!.paginas.length));
  await aguardarMontada(page);
  await expect(final).toBeVisible();
  await expect(final.getByRole("button", { name: cartaoProxima })).toHaveCount(0);
  await expect(paginaDoCartao.getByRole("button", { name: cartaoProxima })).toContainText(proximaDe(esquerda!.slug).titulo);
  expect((await final.boundingBox())!.x).toBeLessThan((await paginaDoCartao.boundingBox())!.x);
  // Página do cartão no layout da capa da próxima (protótipo .capa-proxima): o cartão é a página inteira, com a foto na
  // altura toda, junto da lombada, e a legenda ao lado.
  const folhaCartao = (await paginaDoCartao.boundingBox())!;
  const botaoCartao = (await paginaDoCartao.getByRole("button", { name: cartaoProxima }).boundingBox())!;
  expect(botaoCartao.height).toBeGreaterThanOrEqual(folhaCartao.height - 2);
  const fotoCartao = (await paginaDoCartao.locator("img").boundingBox())!;
  expect(fotoCartao.height).toBeGreaterThanOrEqual(folhaCartao.height - 2);
  expect(fotoCartao.x).toBeLessThanOrEqual(folhaCartao.x + 1);
  expect(fotoCartao.width).toBeGreaterThan(folhaCartao.width * 0.4);
  const legenda = (await paginaDoCartao.getByText("Próxima revista", { exact: true }).boundingBox())!;
  expect(legenda.x).toBeGreaterThanOrEqual(fotoCartao.x + fotoCartao.width);

  // Final à direita: o cartão fica dentro dela, como no celular.
  await page.goto(endereco(direita!.slug, direita!.paginas.length));
  await aguardarMontada(page);
  await expect(paginaDoCartao).toHaveCount(0);
  const dentro = final.getByRole("button", { name: cartaoProxima });
  await expect(dentro).toContainText(proximaDe(direita!.slug).titulo);
  await dentro.click();
  await expect(page).toHaveURL(new RegExp(`/${loja.slug}/${proximaDe(direita!.slug).slug}$`));
  await expect(capa(page, proximaDe(direita!.slug).titulo)).toBeVisible();
  await page.context().close();
});

// PC (revista.md 2 e 6, Fase 13): cada página do spread tem foto e informações lado a lado, com a foto do lado de fora.
async function paginaPC(browser: Browser, viewport = { width: 1440, height: 900 }): Promise<Page> {
  const contexto = await browser.newContext({ baseURL: "http://127.0.0.1:3000", viewport });
  await contexto.addInitScript(() => localStorage.setItem("revista-dica-vista", "1"));
  return contexto.newPage();
}

test("PC (1440×900): no spread de dois produtos a foto fica do lado de fora e o Adicionar no pé da coluna de informações", async ({ browser }) => {
  const page = await paginaPC(browser);
  await page.goto(endereco("vestidos", PRIMEIRO_PRODUTO));
  await aguardarMontada(page);
  for (const lado of ["esq", "dir"] as const) {
    const folha = atual(page).locator(`[data-lado="${lado}"]`);
    const caixa = (await folha.boundingBox())!;
    const foto = (await folha.locator("[data-moldura]").boundingBox())!;
    const nome = (await folha.getByRole("heading", { level: 2 }).boundingBox())!;
    const adicionar = (await botaoAdicionar(folha).boundingBox())!;
    if (lado === "esq") expect(foto.x + foto.width).toBeLessThanOrEqual(nome.x);
    else expect(nome.x + nome.width).toBeLessThanOrEqual(foto.x);
    // A foto ocupa a página de cima a baixo, e o Adicionar fica na coluna de informações, perto do pé da página.
    expect(foto.height).toBeGreaterThanOrEqual(caixa.height - 2);
    expect(adicionar.x).toBeGreaterThanOrEqual(lado === "esq" ? foto.x + foto.width : caixa.x);
    expect(adicionar.x + adicionar.width).toBeLessThanOrEqual(lado === "esq" ? caixa.x + caixa.width : foto.x);
    expect(caixa.y + caixa.height - (adicionar.y + adicionar.height)).toBeLessThan(72);
    expect(adicionar.y).toBeGreaterThan(nome.y + nome.height);
  }
  await page.context().close();
});

test("PC (1100×800): a coluna da foto tem cerca de 44% da página", async ({ browser }) => {
  const page = await paginaPC(browser, { width: 1100, height: 800 });
  await page.goto(endereco("vestidos", PRIMEIRO_PRODUTO));
  await aguardarMontada(page);
  const folha = atual(page).locator('[data-lado="esq"]');
  const caixa = (await folha.boundingBox())!;
  const foto = (await folha.locator("[data-moldura]").boundingBox())!;
  expect(Math.abs(foto.width / caixa.width - 0.44)).toBeLessThanOrEqual(0.02);
  await page.context().close();
});

// O protótipo trata a altura da página como mínima: em janela baixa, ela cresce com o conteúdo até a área disponível, e nada
// fica cortado sob o Adicionar sem precisar rolar.
async function tamanhosAcimaDoAdicionar(page: Page, lado: "esq" | "dir") {
  const folha = atual(page).locator(`[data-lado="${lado}"]`);
  const ultimo = (await linhasDeTamanho(folha).last().boundingBox())!;
  const adicionar = (await botaoAdicionar(folha).boundingBox())!;
  expect(ultimo.y + ultimo.height).toBeLessThanOrEqual(adicionar.y);
  expect(await folha.locator("[data-info] > div").nth(0).evaluate((el) => el.scrollTop)).toBe(0);
}

test("PC (1024×768): a página cresce com o conteúdo e o último tamanho fica acima do Adicionar sem rolar", async ({ browser }) => {
  const page = await paginaPC(browser, { width: 1024, height: 768 });
  await page.goto(endereco("vestidos", PRIMEIRO_PRODUTO));
  await aguardarMontada(page);
  await tamanhosAcimaDoAdicionar(page, "esq");
  await tamanhosAcimaDoAdicionar(page, "dir");
  // A página não passa da área entre o cabeçalho e o rodapé.
  const folha = (await atual(page).locator('[data-lado="esq"]').boundingBox())!;
  expect(folha.y + folha.height).toBeLessThanOrEqual((await page.locator("footer").boundingBox())!.y);
  await page.context().close();
});

test("PC (1440×900): as informações do produto não passam da largura da coluna, que assim não ganha barra de rolagem para o lado", async ({ browser }) => {
  const page = await paginaPC(browser, { width: 1440, height: 900 });
  await page.goto(endereco("vestidos", PRIMEIRO_PRODUTO));
  await aguardarMontada(page);
  const sobra = await atual(page).locator("[data-info] > div").first().evaluate((el) => el.scrollWidth - el.clientWidth);
  expect(sobra).toBe(0);
  await page.context().close();
});

test("notebook (1366×650): capa e produtos têm a mesma altura, e os 4 tamanhos aparecem sem rolar", async ({ browser }) => {
  const page = await paginaPC(browser, { width: 1366, height: 650 });
  const alturas: number[] = [];
  for (const p of [1, 4, 6]) {
    await page.goto(endereco("vestidos", p));
    await aguardarMontada(page);
    alturas.push((await atual(page).locator("[data-lado]").first().boundingBox())!.height);
    for (const info of await atual(page).locator("[data-info] > div:first-of-type").all()) {
      expect(await info.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(0);
    }
  }
  expect(new Set(alturas.map(Math.round)).size).toBe(1);
  await page.context().close();
});

test("PC (1100×800): com nome longo de 4 linhas e 6 tamanhos, a área de informações rola até o último, acima do Adicionar", async ({ browser }) => {
  test.setTimeout(120_000);
  const id = novoId();
  const longa = await semearLoja({ email: `e2e-${id}@example.test`, slug: `e2e-${id}`, nome: `Moda PC ${id}`, senha: SENHA, minima: true });
  try {
    await comBanco(async (c) => {
      const produtoId = longa.produtos[0].id;
      await c.query("update public.produtos set nome = $1, tamanhos = $2 where id = $3", ["Conjunto de frio malha canelada peluciada por dentro", ["P", "M", "G", "GG", "G1", "G2"], produtoId]);
      await c.query("update public.variantes v set estoque = case c.nome when 'Rosa' then 0 else 10 end from public.cores c where c.id = v.cor_id and c.produto_id = $1", [produtoId]);
    });
    const page = await paginaPC(browser, { width: 1100, height: 800 });
    await page.goto(`/${longa.slug}?p=2`);
    await aguardarMontada(page);
    const folha = atual(page).locator('[data-lado="esq"]');
    await expect(linhasDeTamanho(folha)).toHaveCount(6);
    // Cor toda sem estoque: o pé manda escolher outra.
    await folha.getByRole("radio", { name: "Rosa, esgotada" }).click();
    await expect(folha.getByText("Escolha outra cor", { exact: true })).toBeVisible();
    await folha.getByRole("radio", { name: "Preto" }).click();
    expect((await folha.getByRole("heading", { level: 2 }).boundingBox())!.height).toBeGreaterThan(80); // 4 linhas
    // Uma linha por tamanho não cabe inteira nesta altura: a área rola por dentro, e o último tamanho sobe até acima do Adicionar.
    const ultimo = linhasDeTamanho(folha).last();
    await ultimo.scrollIntoViewIfNeeded();
    const u = (await ultimo.boundingBox())!;
    expect(u.y + u.height).toBeLessThanOrEqual((await botaoAdicionar(folha).boundingBox())!.y);
    await mais(folha, "G2").click();
    await expect(quantos(folha, "G2")).toHaveText("1");
    await page.context().close();
  } finally {
    await removerLoja(longa.email, longa.senha);
  }
});

test("página final no PC: Chamar no WhatsApp abre o wa.me, Informações da loja e Feito com Catalogou leva à home", async ({ browser }) => {
  const page = await paginaPC(browser);
  await page.goto(endereco("vestidos", revista().paginas.length));
  await aguardarMontada(page);
  const final = page.getByRole("region", { name: /^Página \d+ de \d+: Contato e informações/ });
  await expect(final.getByRole("heading", { level: 2, name: loja.nome })).toBeVisible();
  await expect(final.getByText("Ficou com dúvida sobre alguma peça? Fale direto com a loja.", { exact: true })).toBeVisible();
  const whatsapp = final.getByRole("link", { name: "Chamar no WhatsApp" });
  await expect(whatsapp).toHaveAttribute("href", "https://wa.me/5511988887777");
  await expect(whatsapp).toHaveAttribute("target", "_blank");
  await expect(final.getByRole("heading", { name: "Informações da loja" })).toBeVisible();
  await expect(final.getByText("Atendemos de segunda a sábado, no Brás.")).toBeVisible();
  await expect(final.getByRole("link", { name: "Feito com Catalogou" })).toHaveAttribute("href", "/");
  await expect(final.getByRole("link", { name: "Falar com a loja no WhatsApp" })).toHaveCount(0);
  await page.context().close();
});

test("página final no celular (390×844): a seta não cobre o texto e Feito com Catalogou é um link para a home", async ({ browser }) => {
  const page = await celularDeToque(browser);
  await page.goto(endereco("vestidos", revista().paginas.length));
  await aguardarMontada(page);
  const final = atual(page).locator('[aria-roledescription="página"]');
  await expect(final.getByRole("link", { name: "Feito com Catalogou" })).toHaveAttribute("href", "/");
  const seta = (await setaAnterior(page).boundingBox())!;
  const blocos = final.locator("h2, h3, p, a, button");
  const n = await blocos.count();
  expect(n).toBeGreaterThan(4);
  for (let i = 0; i < n; i++) {
    const c = await blocos.nth(i).boundingBox();
    if (!c) continue;
    const cruza = c.x < seta.x + seta.width && seta.x < c.x + c.width && c.y < seta.y + seta.height && seta.y < c.y + c.height;
    expect(cruza, `"${(await blocos.nth(i).innerText()).slice(0, 30)}" fica sob a seta`).toBe(false);
  }
  await page.context().close();
});

test("abas do PC trocam de revista sem mudar o histórico", async ({ browser }) => {
  const page = await paginaDesktop(browser);
  await semDica(page);
  await page.goto("/");
  await page.goto(endereco("vestidos", 3));
  await aguardarMontada(page);
  const abas = page.getByRole("navigation", { name: "Revistas" });
  await expect(abas.getByRole("button")).toHaveText(loja.revistas.map((r) => r.titulo));
  await expect(abas.getByRole("button", { name: "Vestidos", exact: true })).toHaveAttribute("aria-current", "page");

  // A aba da revista aberta não faz nada: continua na mesma página, sem voltar à capa.
  await abas.getByRole("button", { name: "Vestidos", exact: true }).click();
  await page.waitForTimeout(300); // tempo para uma troca indevida acontecer
  await expect(page).toHaveURL(new RegExp(`/${loja.slug}/vestidos\\?p=3$`));
  await expect(capa(page, "Vestidos")).not.toBeVisible();

  await abas.getByRole("button", { name: "Blusas", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/${loja.slug}/blusas$`));
  await expect(capa(page, "Blusas")).toBeVisible();
  await expect(abas.getByRole("button", { name: "Blusas", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(abas.getByRole("button", { name: "Vestidos", exact: true })).not.toHaveAttribute("aria-current", /.*/);

  // O voltar do navegador leva para onde a cliente estava antes da revista, não para a aba anterior.
  await page.goBack();
  await expect(page).toHaveURL("http://127.0.0.1:3000/");
  await page.context().close();
});

// --- Banca (revista.md 5): /<slug> com mais de uma revista ---
const banca = (page: Page) => page.getByRole("list", { name: "Revistas da loja" });
const modelos = (i: number) => loja.revistas[i].paginas.length - 2;
const capaDa = (page: Page, i: number) => banca(page).getByRole("link", { name: `Abrir revista ${loja.revistas[i].titulo}, ${modelos(i)} modelos`, exact: true });
const indiceDe = (slug: string) => loja.revistas.findIndex((r) => r.slug === slug);
const caminhoAtual = (page: Page) => new URL(page.url()).pathname;

async function aguardarBanca(page: Page) {
  await expect(banca(page)).toHaveAttribute("data-montada", "true"); // o atributo só existe depois de hidratar
}

test("Banca no celular (390×844): nome, frase, capas em duas colunas, contato e Feito com Catalogou", async ({ browser }) => {
  const page = await celularDeToque(browser);
  await page.goto(`/${loja.slug}`);
  await aguardarBanca(page);
  const n = loja.revistas.length;
  expect(n).toBeGreaterThanOrEqual(4);
  await expect(page.getByRole("heading", { level: 1, name: loja.nome })).toBeVisible();
  await expect(page.getByText(`${n} revistas. Toque numa capa para folhear.`, { exact: true })).toBeVisible();
  await expect(page.getByText(`${n} revistas. Clique numa capa para folhear.`, { exact: true })).toBeHidden();
  await expect(banca(page).getByRole("link")).toHaveCount(n);
  for (let i = 0; i < n; i++) await expect(capaDa(page, i)).toHaveAttribute("href", `/${loja.slug}/${loja.revistas[i].slug}`);
  const [a, b, c] = await Promise.all([0, 1, 2].map(async (i) => (await capaDa(page, i).boundingBox())!));
  expect(a.y).toBe(b.y);
  expect(b.x).toBeGreaterThan(a.x + a.width);
  expect(c.y).toBeGreaterThan(a.y + a.height);
  await expect(page.getByRole("button", { name: "Revistas", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Abrir sacola" })).toBeVisible();

  await expect(page.getByRole("heading", { level: 2, name: "Fale com a loja" })).toBeVisible();
  await expect(page.getByText(`Tire dúvidas sobre peças, tamanhos e envio direto com a ${loja.nome}.`, { exact: true })).toBeVisible();
  const whatsapp = page.getByRole("link", { name: "Chamar no WhatsApp" });
  await expect(whatsapp).toHaveAttribute("href", "https://wa.me/5511988887777");
  await expect(whatsapp).toHaveAttribute("target", "_blank");
  await expect(whatsapp).toHaveAttribute("rel", "noopener noreferrer");
  await expect(page.getByRole("link", { name: "Feito com Catalogou" })).toHaveAttribute("href", "/");
  await page.context().close();
});

test("Banca no PC (1440×900): as quatro primeiras capas na mesma linha, Clique numa capa e o contato à direita", async ({ browser }) => {
  const page = await paginaPC(browser);
  await page.goto(`/${loja.slug}`);
  await aguardarBanca(page);
  const n = loja.revistas.length;
  await expect(page.getByText(`${n} revistas. Clique numa capa para folhear.`, { exact: true })).toBeVisible();
  await expect(page.getByText(`${n} revistas. Toque numa capa para folhear.`, { exact: true })).toBeHidden();
  const caixas = await Promise.all([0, 1, 2, 3].map(async (i) => (await capaDa(page, i).boundingBox())!));
  for (const caixa of caixas) expect(caixa.y).toBe(caixas[0].y);
  if (n > 4) expect((await capaDa(page, 4).boundingBox())!.y).toBeGreaterThan(caixas[0].y + caixas[0].height);
  const contato = (await page.getByRole("heading", { level: 2, name: "Fale com a loja" }).boundingBox())!;
  expect(contato.x).toBeGreaterThan(caixas[3].x + caixas[3].width);
  await page.context().close();
});

test("Banca: só a primeira capa tem fetchpriority=high; as duas primeiras sem lazy, as outras com", async ({ browser }) => {
  const page = await celularDeToque(browser);
  await page.goto(`/${loja.slug}`);
  await aguardarBanca(page);
  await expect(page.locator('img[fetchpriority="high"]')).toHaveCount(1);
  await expect(capaDa(page, 0).locator('img[fetchpriority="high"]')).toHaveCount(1);
  for (let i = 0; i < loja.revistas.length; i++) {
    const foto = capaDa(page, i).locator("img");
    if (i < 2) await expect(foto).not.toHaveAttribute("loading", "lazy");
    else await expect(foto).toHaveAttribute("loading", "lazy");
  }
  await page.context().close();
});

test("Banca: tocar numa capa abre a revista; ‹ Revistas e o voltar do navegador voltam com essa capa focada e à vista", async ({ browser }) => {
  const page = await celularDeToque(browser);
  await page.goto(`/${loja.slug}`);
  await aguardarBanca(page);
  const i = indiceDe("calcas");
  expect(i).toBeGreaterThan(1); // fora da primeira linha
  await capaDa(page, i).tap();
  await expect(page).toHaveURL(new RegExp(`/${loja.slug}/calcas$`));
  await aguardarMontada(page);
  await expect(capa(page, "Calças")).toBeVisible();
  await page.getByRole("button", { name: "Próxima página" }).click(); // virar a página troca o endereço (?p=2) sem perder a marca da entrada
  await expect(page).toHaveURL(urlTermina(2));
  const historico = await page.evaluate(() => history.length);

  await page.getByRole("button", { name: "Revistas", exact: true }).click();
  await expect.poll(() => caminhoAtual(page)).toBe(`/${loja.slug}`);
  await aguardarBanca(page);
  await expect(capaDa(page, i)).toBeFocused();
  await expect(capaDa(page, i)).toBeInViewport();
  expect(await page.evaluate(() => history.length)).toBe(historico); // voltou pelo histórico, sem empilhar

  // O voltar do navegador faz o mesmo.
  await page.evaluate(() => window.scrollTo(0, 0));
  await capaDa(page, i).tap();
  await expect(page).toHaveURL(new RegExp(`/${loja.slug}/calcas$`));
  await aguardarMontada(page);
  await page.goBack();
  await expect.poll(() => caminhoAtual(page)).toBe(`/${loja.slug}`);
  await aguardarBanca(page);
  await expect(capaDa(page, i)).toBeFocused();
  await expect(capaDa(page, i)).toBeInViewport();
  await page.context().close();
});

test("‹ Revistas na revista aberta por link direto vai para /<slug> com ela focada", async ({ browser }) => {
  const page = await novaPagina(browser);
  await semDica(page);
  await page.goto(endereco("calcas", 3));
  await aguardarMontada(page);
  await page.getByRole("button", { name: "Revistas", exact: true }).click();
  await expect.poll(() => caminhoAtual(page)).toBe(`/${loja.slug}`);
  expect(new URL(page.url()).search).toBe("");
  await aguardarBanca(page);
  await expect(capaDa(page, indiceDe("calcas"))).toBeFocused();

  // A revista ficou no histórico: o voltar do navegador a devolve na mesma página.
  await page.goBack();
  await expect(page).toHaveURL(new RegExp(`/${loja.slug}/calcas\\?p=3$`));
  await expect(titulo(page, nomeNaPagina(3, "calcas"))).toBeVisible();
  await page.context().close();
});

test("‹ Revistas só volta pelo histórico na entrada aberta pela Banca", async ({ browser }) => {
  const page = await novaPagina(browser);
  await semDica(page);
  await page.goto(endereco("calcas"));
  await aguardarMontada(page);
  await page.getByRole("button", { name: "Revistas", exact: true }).click(); // empilha /<slug>
  await expect.poll(() => caminhoAtual(page)).toBe(`/${loja.slug}`);
  await aguardarBanca(page);
  await capaDa(page, 1).click(); // aberta pela Banca
  await aguardarMontada(page);
  await page.goBack();
  await expect.poll(() => caminhoAtual(page)).toBe(`/${loja.slug}`);
  await page.goBack();
  await expect.poll(() => caminhoAtual(page)).toBe(`/${loja.slug}/calcas`);
  await aguardarMontada(page);

  // Esta entrada é o link direto: "‹ Revistas" empilha a Banca em vez de sair da loja.
  await page.getByRole("button", { name: "Revistas", exact: true }).click();
  await expect.poll(() => caminhoAtual(page)).toBe(`/${loja.slug}`);
  await aguardarBanca(page);
  await expect(capaDa(page, indiceDe("calcas"))).toBeFocused();
  await page.context().close();
});

test("biblioteca vazia mostra o aviso e o WhatsApp, em papel", async ({ browser }) => {
  test.setTimeout(120_000);
  const id = novoId();
  const vazia = await semearLoja({ email: `e2e-${id}@example.test`, slug: `e2e-${id}`, nome: `Moda Vazia ${id}`, senha: SENHA, minima: true });
  try {
    await comBanco((c) => c.query("update public.produtos set status = 'rascunho' where loja_id = $1", [vazia.lojaId]));
    const page = await novaPagina(browser);
    const r = await page.goto(`/${vazia.slug}`);
    expect(r!.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1, name: vazia.nome })).toBeVisible();
    await expect(page.getByText("Ainda não há peças publicadas.", { exact: true })).toBeVisible();
    const whatsapp = page.getByRole("link", { name: "Chamar no WhatsApp" });
    await expect(whatsapp).toHaveAttribute("href", "https://wa.me/5511988887777");
    await expect(whatsapp).toHaveAttribute("target", "_blank");
    await expect(page.getByRole("link", { name: "Falar com a loja no WhatsApp" })).toHaveCount(0);
    await expect(page.getByRole("main")).toHaveCSS("background-color", "rgb(250, 248, 244)"); // --papel
    await expect(banca(page)).toHaveCount(0);
    await page.context().close();
  } finally {
    await removerLoja(vazia.email, vazia.senha);
  }
});

test("link antigo /<slug>?p=7 e revista inexistente caem em /<slug> sem ?p", async ({ browser }) => {
  const page = await novaPagina(browser);
  await semDica(page);
  const erros: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error") erros.push(m.text());
  });
  page.on("pageerror", (e) => erros.push(e.message));
  for (const antigo of [`/${loja.slug}?p=7`, `/${loja.slug}/revista-que-sumiu?p=3`]) {
    const r = await page.goto(antigo);
    expect(r!.status()).toBe(200);
    await aguardarBanca(page);
    await expect.poll(() => {
      const u = new URL(page.url());
      return u.pathname + u.search;
    }).toBe(`/${loja.slug}`);
    await expect(capaDa(page, 0)).toBeVisible(); // a Banca, nunca a página 7 de uma revista
  }
  expect(erros).toEqual([]);
  await page.context().close();
});

test("loja com uma revista só abre direto, sem ‹ Revistas nem cartão", async ({ browser }) => {
  test.setTimeout(120_000);
  const id = novoId();
  const minima = await semearLoja({ email: `e2e-${id}@example.test`, slug: `e2e-${id}`, nome: `Moda Mínima ${id}`, senha: SENHA, minima: true });
  try {
    const page = await novaPagina(browser);
    await semDica(page);
    await page.goto(`/${minima.slug}`);
    await aguardarMontada(page);
    await expect(capa(page)).toBeVisible();
    await expect(atual(page).getByText("1 modelo", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Revistas", exact: true })).toHaveCount(0);
    await page.getByRole("button", { name: "Abrir sumário" }).click();
    await expect(page.getByRole("dialog", { name: "Sumário" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Ver todas as revistas" })).toHaveCount(0);
    await page.keyboard.press("Escape");

    // ?p= continua valendo em /<slug>; a final não tem o cartão "Próxima revista".
    await page.goto(`/${minima.slug}?p=3`);
    await aguardarMontada(page);
    await expect(page).toHaveURL(urlTermina(3));
    await expect(page.getByText("Feito com Catalogou")).toBeVisible();
    await expect(page.getByRole("button", { name: cartaoProxima })).toHaveCount(0);
    await page.context().close();

    const pc = await paginaDesktop(browser);
    await semDica(pc);
    await pc.goto(`/${minima.slug}?p=3`);
    await aguardarMontada(pc);
    await expect(pc.getByText("Feito com Catalogou")).toBeVisible();
    await expect(pc.getByRole("navigation", { name: "Revistas" })).toHaveCount(0);
    await expect(pc.getByRole("button", { name: cartaoProxima })).toHaveCount(0);
    await expect(pc.getByRole("region", { name: "Próxima revista" })).toHaveCount(0);
    await expect(pc.getByRole("button", { name: "Revistas", exact: true })).toHaveCount(0);
    await pc.context().close();
  } finally {
    await removerLoja(minima.email, minima.senha);
  }
});

// Visor da foto inteira (revista.md 6, Fase 13). A versão principal (1200) é a URL da foto sem sufixo -800/-160.
const ehPrincipal = (url: string) => url.includes("/storage/v1/object/public/fotos/") && !/-(800|160)\.webp$/.test(new URL(url).pathname);
const visor = (page: Page) => page.getByRole("dialog", { name: "Foto inteira" });
const transformDaFoto = (page: Page) => visor(page).locator("img").evaluate((i) => (i as HTMLImageElement).style.transform);

// Toque sem isMobile e com densidade 3, como o teste das fotos de 800px (com isMobile a capa às vezes baixava a de 1200).
async function celularVisor(browser: Browser): Promise<Page> {
  const contexto = await browser.newContext({
    baseURL: "http://127.0.0.1:3000", viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: false,
  });
  await contexto.addInitScript(() => localStorage.setItem("revista-dica-vista", "1"));
  return contexto.newPage();
}

// Os dois toques vão pelo CDP com o horário de cada evento marcado: o visor compara o timeStamp dos eventos (janela de 300ms),
// então o segundo toque chega 60ms depois do primeiro mesmo numa máquina lenta, sem depender do relógio de parede.
async function toqueDuplo(page: Page, x: number, y: number) {
  const cdp = await page.context().newCDPSession(page);
  const t0 = Date.now() / 1000;
  const eventos: [string, number, { x: number; y: number }[]][] = [
    ["touchStart", 0, [{ x, y }]],
    ["touchEnd", 0.02, []],
    ["touchStart", 0.06, [{ x, y }]],
    ["touchEnd", 0.08, []],
  ];
  for (const [type, t, touchPoints] of eventos) await cdp.send("Input.dispatchTouchEvent", { type: type as "touchStart" | "touchEnd", touchPoints, timestamp: t0 + t });
  await cdp.detach();
}

test("visor (390×844): deslizar na foto vira, tocar na foto não abre, o ícone abre a foto inteira e só então pede a de 1200; toque duplo dá zoom e arrastar para baixo fecha", async ({ browser }) => {
  const page = await celularVisor(browser);
  const principais: string[] = [];
  page.on("request", (r) => {
    if (ehPrincipal(r.url())) principais.push(r.url());
  });
  await page.goto(loja.enderecoDoProduto("Vestido Aurora"));
  await aguardarMontada(page);
  const n = Number(new URL(page.url()).searchParams.get("p"));
  await page.waitForFunction(() => [...document.querySelectorAll("img")].filter((i) => i.currentSrc.includes("/fotos/")).every((i) => i.complete));
  const foto = atual(page).locator("[data-moldura] img");
  const caixa = (await foto.boundingBox())!;
  const centro = { x: caixa.x + caixa.width / 2, y: caixa.y + caixa.height / 2 };

  // Deslizar 80px que começa na foto: vira a página e não abre o visor.
  await arrastarComDedo(page, centro, { ...centro, x: centro.x - 80, paradoMs: 100 });
  await expect(page).toHaveURL(urlTermina(n + 1));
  await expect(visor(page)).toHaveCount(0);
  await page.keyboard.press("ArrowLeft");
  await expect(page).toHaveURL(urlTermina(n));
  await expect(titulo(page, "Vestido Aurora")).toBeVisible();
  expect(principais).toEqual([]);

  // Tocar na foto não abre o visor: só o ícone de expandir abre, com a cor e o preço; a versão principal só é pedida agora.
  await foto.tap();
  await page.waitForTimeout(300);
  await expect(visor(page)).toHaveCount(0);
  const ampliar = atual(page).getByRole("button", { name: "Ver a foto inteira" });
  await ampliar.tap();
  await expect(visor(page)).toBeVisible();
  await expect(visor(page)).toContainText(/Preto · R\$\s?129,90/);
  await expect.poll(() => principais.length).toBeGreaterThan(0);

  // Toque duplo amplia 2,5× onde tocou; outro toque duplo volta à foto inteira.
  await toqueDuplo(page, 195, 422);
  await expect.poll(() => transformDaFoto(page)).toContain("scale(2.5)");
  await page.waitForTimeout(400);
  await toqueDuplo(page, 195, 422);
  await expect.poll(() => transformDaFoto(page)).toContain("scale(1)");

  // Com zoom 1, arrastar 120px para baixo fecha.
  await page.waitForTimeout(400);
  await arrastarComDedo(page, { x: 195, y: 300 }, { x: 195, y: 420, paradoMs: 100 });
  await expect(visor(page)).toHaveCount(0);

  // Pelo clique no botão: Esc fecha e o foco volta ao botão.
  await ampliar.click();
  await expect(visor(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(visor(page)).toHaveCount(0);
  await expect(ampliar).toBeFocused();
  await page.context().close();
});

test("bolinhas de foto (390×844): numa cor com 2 fotos, tocar em Foto 2 de 2 troca a foto já baixada, e o visor abre nela e devolve a dele; cor com 1 foto não tem bolinhas", async ({ browser }) => {
  const page = await celularVisor(browser);
  const pedidas: string[] = [];
  page.on("request", (r) => {
    if (r.url().includes("/storage/v1/object/public/fotos/")) pedidas.push(r.url());
  });
  await page.goto(loja.enderecoDoProduto("Blusa Zero"));
  await aguardarMontada(page);
  const cores = atual(page).getByRole("radiogroup", { name: "Cor" }).getByRole("radio");
  const azul = atual(page).getByRole("radiogroup", { name: "Cor" }).getByRole("radio", { name: "Azul" });
  const bolinha = (n: number) => atual(page).getByRole("button", { name: `Foto ${n} de 2`, exact: true });
  const foto = atual(page).locator("[data-moldura] img");
  await cores.first().click();
  await expect(atual(page).getByRole("button", { name: /^Foto \d+ de \d+$/ })).toHaveCount(0);

  await azul.click();
  await expect(atual(page).getByRole("group", { name: "Fotos da cor" })).toBeVisible();
  await expect(bolinha(1)).toHaveAttribute("aria-pressed", "true");
  await expect(bolinha(2)).toHaveAttribute("aria-pressed", "false");
  // O anel de foco da bolinha fica inteiro dentro dela (a moldura corta o que passa da borda).
  await bolinha(1).focus();
  await page.keyboard.press("Tab"); // pelo teclado, para valer o :focus-visible
  await expect(bolinha(2)).toBeFocused();
  await expect(bolinha(2)).toHaveCSS("outline-offset", "-4px");
  const moldura = (await atual(page).locator("[data-moldura]").boundingBox())!;
  for (const n of [1, 2]) {
    const c = (await bolinha(n).boundingBox())!;
    expect(c.height).toBeGreaterThanOrEqual(44);
    expect(c.width).toBeGreaterThanOrEqual(44);
    expect(c.y + c.height).toBeLessThanOrEqual(moldura.y + moldura.height + 0.5); // na base da foto
    expect(c.y + c.height).toBeGreaterThanOrEqual(moldura.y + moldura.height - 4);
  }
  const src1 = await foto.getAttribute("src");
  // A outra foto da cor já foi baixada (depois do load, sem esperar o toque), no mesmo tamanho que a página usa.
  await page.waitForTimeout(1500);
  const antesDoToque = [...pedidas];
  await bolinha(2).tap();
  await expect(bolinha(2)).toHaveAttribute("aria-pressed", "true");
  await expect(bolinha(1)).toHaveAttribute("aria-pressed", "false");
  await expect(foto).not.toHaveAttribute("src", src1!);
  await expect(foto).toHaveAttribute("alt", /foto 2 de 2$/);
  await expect(visor(page)).toHaveCount(0);
  await expect.poll(() => foto.evaluate((i) => (i as HTMLImageElement).currentSrc)).not.toBe("");
  expect(antesDoToque).toContain(await foto.evaluate((i) => (i as HTMLImageElement).currentSrc));

  // O visor abre na foto que está à vista.
  const ampliar = atual(page).getByRole("button", { name: "Ver a foto inteira" });
  await expect(ampliar).not.toContainText("fotos");
  await ampliar.click();
  await expect(visor(page)).toBeVisible();
  await expect(visor(page).locator("img")).toHaveAttribute("alt", /foto 2 de 2$/);
  await page.keyboard.press("Escape");
  await expect(visor(page)).toHaveCount(0);

  // A foto escolhida no visor volta para a página: abre na 2ª, desliza para a 1ª, fecha, e a página mostra a 1ª.
  await ampliar.click();
  await expect(visor(page).locator("img")).toHaveAttribute("alt", /foto 2 de 2$/);
  await arrastarComDedo(page, { x: 180, y: 422 }, { x: 260, y: 422, paradoMs: 100 });
  await expect(visor(page).locator("img")).toHaveAttribute("alt", /foto 1 de 2$/);
  await page.keyboard.press("Escape");
  await expect(visor(page)).toHaveCount(0);
  await expect(bolinha(1)).toHaveAttribute("aria-pressed", "true");
  await expect(foto).toHaveAttribute("src", src1!);
  // E o contrário: deslizar para a 2ª no visor deixa a 2ª na página.
  await ampliar.click();
  await arrastarComDedo(page, { x: 260, y: 422 }, { x: 180, y: 422, paradoMs: 100 });
  await expect(visor(page).locator("img")).toHaveAttribute("alt", /foto 2 de 2$/);
  await page.keyboard.press("Escape");
  await expect(visor(page)).toHaveCount(0);
  await expect(bolinha(2)).toHaveAttribute("aria-pressed", "true");
  await expect(foto).toHaveAttribute("alt", /foto 2 de 2$/);
  await expect(foto).not.toHaveAttribute("src", src1!);

  // Trocar de cor volta à foto 1.
  await cores.first().click();
  await azul.click();
  await expect(bolinha(1)).toHaveAttribute("aria-pressed", "true");
  await expect(foto).toHaveAttribute("src", src1!);
  await page.context().close();
});

test("trocar de cor com as informações roladas para cima: um toque só faz elas descerem e a foto aparecer inteira (ajustes de 2026-12-02)", async ({ browser }) => {
  const contexto = await browser.newContext({ baseURL: "http://127.0.0.1:3000", viewport: { width: 390, height: 560 }, hasTouch: true, isMobile: true });
  await contexto.addInitScript(() => localStorage.setItem("revista-dica-vista", "1"));
  const page = await contexto.newPage();
  await page.goto(loja.enderecoDoProduto("Blusa Zero"));
  await aguardarMontada(page);
  const corpo = atual(page).locator("[data-corpo]");
  // Cada bolinha tem área de toque de 44×44px (MASTER 5.2), sem encostar na vizinha; a rolagem das informações não quica no fim.
  for (const r of await atual(page).getByRole("radiogroup", { name: "Cor" }).getByRole("radio").all()) {
    const bb = (await r.boundingBox())!;
    expect([bb.width, bb.height]).toEqual([44, 44]);
  }
  await expect(corpo).toHaveCSS("overscroll-behavior-y", "none");
  // Como no celular: rola com o dedo e toca uma vez só na cor. Logo depois de rolar, o navegador não gera o clique do primeiro
  // toque (ele só "para a rolagem"); a bolinha reage ao próprio toque.
  await arrastarComDedo(page, { x: 200, y: 500 }, { x: 198, y: 300 });
  await expect.poll(() => corpo.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
  const azul = atual(page).getByRole("radiogroup", { name: "Cor" }).getByRole("radio", { name: "Azul" });
  const caixa = (await azul.boundingBox())!;
  await page.touchscreen.tap(caixa.x + caixa.width / 2, caixa.y + caixa.height / 2);
  await expect(azul).toHaveAttribute("aria-checked", "true");
  await expect.poll(() => corpo.evaluate((el) => el.scrollTop)).toBe(0);
  await contexto.close();
});

// No toque, o navegador manda o fim do toque e, logo depois, o clique no mesmo ponto da tela. Se as bolinhas andassem quando o
// nome da cor muda de tamanho, o clique cairia na cor vizinha.
test("trocar de cor não tira as bolinhas do lugar, com nome curto ou comprido (390×844)", async ({ browser }) => {
  const page = await celularVisor(browser);
  await page.goto(loja.enderecoDoProduto("Blusa Zero"));
  await aguardarMontada(page);
  const grupo = atual(page).getByRole("radiogroup", { name: "Cor" });
  const nomeDaCor = grupo.locator("xpath=preceding-sibling::p/span");
  const posicoes = () => grupo.getByRole("radio").evaluateAll((l) => l.map((r) => r.getBoundingClientRect().x));
  const antes = await posicoes();
  await nomeDaCor.evaluate((s) => { s.textContent = "Verde Militar Escuro"; });
  expect(await posicoes()).toEqual(antes);
  await nomeDaCor.evaluate((s) => { s.textContent = "Nu"; });
  expect(await posicoes()).toEqual(antes);
  await page.context().close();
});

// Botão do pé com dois modos (ajuste de 2026-12-02): com a foto inteira e os tamanhos escondidos, "Ver opções" só
// desce as informações; com elas à vista, é o Adicionar. Logo depois do toque que desce, o Adicionar ignora toques por um instante.
async function celularBaixo(browser: Browser): Promise<Page> {
  const contexto = await browser.newContext({ baseURL: "http://127.0.0.1:3000", viewport: { width: 390, height: 560 }, hasTouch: true, isMobile: true });
  await contexto.addInitScript(() => localStorage.setItem("revista-dica-vista", "1"));
  return contexto.newPage();
}
const pecasNoCarrinho = (page: Page) =>
  page.evaluate((chave) => (JSON.parse(localStorage.getItem(chave) ?? "[]") as { quantidade: number }[]).reduce((t, i) => t + i.quantidade, 0), `carrinho:${loja.lojaId}`);

test("botão do pé (390×560): com a foto inteira é Ver opções e só desce; com as informações à vista vira Adicionar", async ({ browser }) => {
  const page = await celularBaixo(browser);
  await page.goto(loja.enderecoDoProduto("Vestido Aurora"));
  await aguardarMontada(page);
  const corpo = atual(page).locator("[data-corpo]");
  const ver = atual(page).getByRole("button", { name: /^Ver opções/ });
  await expect(ver).toBeVisible();
  await expect(ver).not.toHaveAttribute("aria-disabled", "true");
  await expect(ver).toContainText("R$");
  await ver.click();
  await expect.poll(() => corpo.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
  await expect(botaoAdicionar(atual(page))).toBeVisible();
  await expect(ver).toHaveCount(0);
  expect(await pecasNoCarrinho(page)).toBe(0);
  // Rolando de volta até a foto inteira (depois de a descida suave terminar), o botão volta a ser Ver opções.
  await page.waitForTimeout(800);
  await corpo.evaluate((el) => el.scrollTo({ top: 0 }));
  await expect(ver).toBeVisible();
  await page.context().close();
});

test("botão do pé (390×560): toque duplo em Ver opções com cor e tamanho já escolhidos não adiciona; um toque depois adiciona", async ({ browser }) => {
  const page = await celularBaixo(browser);
  await page.goto(loja.enderecoDoProduto("Vestido Aurora"));
  await aguardarMontada(page);
  const corpo = atual(page).locator("[data-corpo]");
  await mais(page, "M").click();
  await corpo.evaluate((el) => el.scrollTo({ top: 0 }));
  const ver = atual(page).getByRole("button", { name: /^Ver opções/ });
  await expect(ver).toBeVisible();
  await ver.dblclick();
  await page.waitForTimeout(300);
  expect(await pecasNoCarrinho(page)).toBe(0);
  await page.waitForTimeout(700);
  await botaoAdicionar(atual(page)).click();
  await expect.poll(() => pecasNoCarrinho(page)).toBe(1);
  await page.context().close();
});

test("botão do pé (390×560): dois toques de dedo em Ver opções não param a descida no meio nem adicionam", async ({ browser }) => {
  const page = await celularBaixo(browser);
  await page.goto(loja.enderecoDoProduto("Vestido Aurora"));
  await aguardarMontada(page);
  const corpo = atual(page).locator("[data-corpo]");
  await mais(page, "M").click();
  await corpo.evaluate((el) => el.scrollTo({ top: 0 }));
  const ver = atual(page).getByRole("button", { name: /^Ver opções/ });
  await expect(ver).toBeVisible();
  // O segundo toque (touchstart dentro das informações) interrompe a animação; a descida tem de continuar até o fim.
  const caixa = (await ver.boundingBox())!;
  await page.touchscreen.tap(caixa.x + caixa.width / 2, caixa.y + caixa.height / 2);
  await page.waitForTimeout(150);
  await page.touchscreen.tap(caixa.x + caixa.width / 2, caixa.y + caixa.height / 2);
  await expect
    .poll(() => corpo.evaluate((el) => Math.abs(el.scrollHeight - el.clientHeight - el.scrollTop)), { timeout: 3000 })
    .toBeLessThan(2);
  expect(await pecasNoCarrinho(page)).toBe(0);
  await page.context().close();
});

// Quantidade em cada tamanho (2026-12-04): a cliente monta tudo e adiciona uma vez só. Preto do Vestido Aurora: P 2, M 30, G volta em breve, GG 0.
test.describe("quantidade em cada tamanho (390×844)", () => {
  const linhaDoTamanho = (page: Page, t: string) => grupoTamanhos(atual(page)).locator(`[data-tamanho="${t}"]`);
  const vezes = async (l: Locator, n: number) => { for (let i = 0; i < n; i++) await l.click(); };
  // Todos os tamanhos à vista: abaixo do cabeçalho e acima da linha do Adicionar.
  const tamanhosAVista = async (page: Page) => {
    const g = (await grupoTamanhos(atual(page)).boundingBox())!;
    const corpo = (await atual(page).locator("[data-corpo]").boundingBox())!;
    const pe = (await atual(page).locator("[data-pe]").boundingBox())!;
    return g.y >= corpo.y && g.y + g.height <= pe.y;
  };
  const abrirVestido = async (browser: Browser) => {
    const page = await celularDeToque(browser);
    await page.goto(loja.enderecoDoProduto("Vestido Aurora"));
    await aguardarMontada(page);
    return page;
  };

  test("monta 2 P e 3 M, adiciona uma vez só e os tamanhos continuam à vista", async ({ browser }) => {
    const page = await abrirVestido(browser);
    await atual(page).getByRole("button", { name: /^Ver opções/ }).click();
    await page.waitForTimeout(800);
    await vezes(mais(page, "P"), 2);
    await vezes(mais(page, "M"), 3);
    await expect(quantos(page, "P")).toHaveText("2");
    await expect(quantos(page, "M")).toHaveText("3");
    await expect(atual(page).getByText(/^5 × R\$\s?129,90 = R\$\s?649,50$/)).toBeVisible();
    await atual(page).getByRole("button", { name: "Adicionar 5 peças", exact: true }).click();
    // A confirmação aparece acesa, e um toque duplo não chama de volta para os tamanhos.
    const feito = atual(page).getByRole("button", { name: "Adicionado ✓", exact: true });
    await expect(feito).toHaveAttribute("aria-disabled", "false", { timeout: 1000 });
    await expect(atual(page).getByText("Escolha a quantidade")).toHaveCount(0);
    await feito.click();
    await expect(grupoTamanhos(atual(page))).not.toHaveAttribute("data-chamar");
    await expect(barra(page)).toContainText("5 peças");
    await expect(quantos(page, "P")).toHaveText("0");
    await expect(quantos(page, "M")).toHaveText("0");
    await expect(atual(page).getByText("5 no carrinho", { exact: true })).toBeVisible();
    await expect.poll(() => tamanhosAVista(page)).toBe(true);
    await page.waitForTimeout(1600); // passado o "Adicionado ✓", segue assim: nada volta para "Ver opções"
    expect(await tamanhosAVista(page)).toBe(true);
    await expect(botaoAdicionar(atual(page))).toBeVisible();
    const itens = await page.evaluate((chave) => JSON.parse(localStorage.getItem(chave) ?? "[]") as { quantidade: number }[], `carrinho:${loja.lojaId}`);
    expect(itens.map((i) => i.quantidade)).toEqual([2, 3]);
    await page.context().close();
  });

  test("os tamanhos continuam à vista também na tela alta, em que eles já aparecem sob a foto", async ({ browser }) => {
    const page = await celularDeToque(browser);
    await page.goto(loja.enderecoDoProduto("Vestido Aurora"));
    await aguardarMontada(page);
    // A menor altura em que os tamanhos cabem inteiros sob a foto: a barra do carrinho, ao subir, os esconderia.
    for (let h = 844; h < 1100 && !(await tamanhosAVista(page)); h += 10) {
      await page.setViewportSize({ width: 390, height: h });
      await page.waitForTimeout(60);
    }
    expect(await tamanhosAVista(page)).toBe(true);
    await mais(page, "M").click();
    await atual(page).getByRole("button", { name: "Adicionar 1 peça", exact: true }).click();
    await expect(barra(page)).toContainText("1 peça");
    await expect.poll(() => tamanhosAVista(page)).toBe(true);
    await page.context().close();
  });

  test("o + para no máximo, contando o que já está no carrinho, e diz o motivo", async ({ browser }) => {
    const page = await abrirVestido(browser);
    await mais(page, "P").click();
    await botaoAdicionar(atual(page)).click();
    await expect(barra(page)).toContainText("1 peça");
    await mais(page, "P").click(); // a segunda e última
    await expect(quantos(page, "P")).toHaveText("1");
    await expect(mais(page, "P")).toHaveAttribute("aria-disabled", "true");
    await mais(page, "P").click({ force: true });
    await expect(quantos(page, "P")).toHaveText("1");
    await expect(atual(page).getByText("P: máximo disponível, contando o carrinho", { exact: true })).toBeVisible();
    await menos(page, "P").click();
    await expect(quantos(page, "P")).toHaveText("0");
    await expect(menos(page, "P")).toHaveAttribute("aria-disabled", "true");
    await page.context().close();
  });

  test("cada tamanho tem a sua linha, com o status; sem estoque não tem − e +; botões de 44px", async ({ browser }) => {
    const page = await abrirVestido(browser);
    await expect(linhaDoTamanho(page, "P").getByText("Últimas 2 unidades", { exact: true })).toBeAttached();
    await expect(linhaDoTamanho(page, "G").getByText("Volta em breve", { exact: true })).toBeAttached();
    await expect(linhaDoTamanho(page, "GG").getByText("Esgotado", { exact: true })).toBeAttached();
    await expect(linhaDoTamanho(page, "G").getByRole("button")).toHaveCount(0);
    await expect(linhaDoTamanho(page, "GG").getByRole("button")).toHaveCount(0);
    for (const b of [menos(page, "M"), mais(page, "M")]) {
      const c = (await b.boundingBox())!;
      expect(c.width).toBeGreaterThanOrEqual(44);
      expect(c.height).toBeGreaterThanOrEqual(44);
    }
    await page.context().close();
  });

  test("trocar de cor guarda o que já foi montado: a bolinha mostra quantas, e o Adicionar leva tudo", async ({ browser }) => {
    const page = await abrirVestido(browser);
    const cor = (nome: string) => atual(page).getByRole("radiogroup", { name: "Cor" }).getByRole("radio", { name: nome });
    await vezes(mais(page, "M"), 2);
    await cor("Rosa").click();
    await expect(quantos(page, "M")).toHaveText("0");
    await expect(cor("Preto")).toHaveAccessibleName("Preto, 2 peças escolhidas");
    await expect(cor("Preto")).toHaveText("2");
    await mais(page, "M").click();
    await atual(page).getByRole("button", { name: "Adicionar 3 peças", exact: true }).click();
    await expect(barra(page)).toContainText("3 peças");
    await expect(cor("Preto")).toHaveText("");
    await page.context().close();
  });
});

test("visor numa cor com 2 fotos: deslizar no visor mostra a 2ª (390×844)", async ({ browser }) => {
  const page = await celularVisor(browser);
  await page.goto(loja.enderecoDoProduto("Blusa Zero"));
  await aguardarMontada(page);
  await atual(page).getByRole("radiogroup", { name: "Cor" }).getByRole("radio", { name: "Azul" }).click();
  const ampliar = atual(page).getByRole("button", { name: "Ver a foto inteira" });
  await ampliar.click();
  await expect(visor(page)).toBeVisible();
  await expect(visor(page).locator("img")).toHaveAttribute("alt", /foto 1 de 2$/);
  await arrastarComDedo(page, { x: 260, y: 422 }, { x: 180, y: 422, paradoMs: 100 });
  await expect(visor(page).getByText("2 de 2", { exact: true })).toBeAttached();
  await expect(visor(page).locator("img")).toHaveAttribute("alt", /foto 2 de 2$/);
  await page.context().close();
});

test("visor com mouse (1440×900): abre direto na principal, sem pedir a de 800, e as setas Foto anterior e Próxima foto trocam a foto", async ({ browser }) => {
  const contexto = await browser.newContext({ baseURL: "http://127.0.0.1:3000", viewport: { width: 1440, height: 900 } });
  await contexto.addInitScript(() => localStorage.setItem("revista-dica-vista", "1"));
  const pc = await contexto.newPage();
  await pc.goto(loja.enderecoDoProduto("Blusa Zero"));
  await aguardarMontada(pc);
  const regiao = pc.getByRole("region", { name: /: Blusa Zero$/ });
  await regiao.getByRole("radiogroup", { name: "Cor" }).getByRole("radio", { name: "Azul" }).click();
  // A partir de 1024px a página já usa a principal: o visor abre direto nela, sem pedir a de 800.
  await pc.waitForFunction(() => [...document.querySelectorAll("img")].filter((i) => i.currentSrc.includes("/fotos/")).every((i) => i.complete));
  const pedidos800: string[] = [];
  pc.on("request", (r) => {
    if (/\/fotos\/.*-800\.webp$/.test(new URL(r.url()).pathname)) pedidos800.push(r.url());
  });
  await expect(regiao.getByRole("button", { name: "Foto 2 de 2", exact: true })).toBeVisible(); // bolinhas também no PC
  await regiao.getByRole("button", { name: "Ver a foto inteira" }).click();
  await expect(visor(pc)).toBeVisible();
  await expect(visor(pc).locator("img")).not.toHaveAttribute("src", /-800\.webp$/);
  const anterior = visor(pc).getByRole("button", { name: "Foto anterior" });
  const proxima = visor(pc).getByRole("button", { name: "Próxima foto" });
  await expect(anterior).toBeDisabled();
  await proxima.click();
  await expect(visor(pc).getByText("2 de 2", { exact: true })).toBeAttached();
  await expect(visor(pc).locator("img")).toHaveAttribute("alt", /foto 2 de 2$/);
  await expect(proxima).toBeDisabled();
  await anterior.click();
  await expect(visor(pc).getByText("1 de 2", { exact: true })).toBeAttached();
  await expect(visor(pc).locator("img")).toHaveAttribute("alt", /foto 1 de 2$/);
  expect(pedidos800).toEqual([]);
  await contexto.close();
});

test.describe("cliente com carrinho", () => {
  let cliente: Page;

  test.beforeAll(async ({ browser }) => {
    // Toque sem isMobile: com isMobile o teste das fotos de 800px falhava de forma intermitente, e a revista às vezes
    // baixava a foto de 1200 da capa (causa não isolada; hipótese: página aberta com 980px antes da meta viewport).
    cliente = await novaPagina(browser, { densidade: 3, movel: false });
  });
  test.afterAll(async () => {
    await cliente.context().close();
  });

  test("etiquetas por tamanho e limites: últimas 2 fica em 2; disponível para em 20", async () => {
    await cliente.goto(loja.enderecoDoProduto("Vestido Aurora"));
    await aguardarMontada(cliente);
    await expect(titulo(cliente, "Vestido Aurora")).toBeVisible();

    // Preto P tem 2 unidades.
    await expect(cliente.getByText("Últimas 2 unidades", { exact: true })).toBeVisible();
    await mais(cliente, "P").click();
    await botaoAdicionar(cliente).click();
    await expect(barra(cliente)).toContainText("1 peça");
    await expect(barra(cliente)).toContainText("Faltam 11 peças para o pedido mínimo de 12");
    await mais(cliente, "P").click();
    await botaoAdicionar(cliente).click();
    await expect(barra(cliente)).toContainText("2 peças");
    await expect(barra(cliente)).toContainText("Faltam 10 peças para o pedido mínimo de 12");
    await mais(cliente, "P").click({ force: true }); // a terceira não entra
    await expect(quantos(cliente, "P")).toHaveText("0");
    await expect(cliente.getByText("P: máximo disponível, contando o carrinho")).toBeVisible();
    await expect(barra(cliente)).toContainText("2 peças");

    // Preto G é "Volta em breve" e GG esgotado: etiquetas certas e sem adicionar.
    await expect(linhasDeTamanho(cliente).filter({ hasText: "Volta em breve" })).toHaveAttribute("data-tamanho", "G");
    await expect(linhasDeTamanho(cliente).filter({ hasText: "Esgotado" })).toHaveAttribute("data-tamanho", "GG");
    await expect(mais(cliente, "G")).toHaveCount(0);
    await expect(mais(cliente, "GG")).toHaveCount(0);
    await expect(cliente.getByRole("button", { name: /^Adicionar/ })).toBeDisabled();

    // Preto M tem 30: disponível, sem selo, e a quantidade para em 20.
    await expect(linhasDeTamanho(cliente).nth(1)).toHaveText("M0");
    for (let i = 0; i < 21; i++) await mais(cliente, "M").click({ force: i === 20 });
    await expect(quantos(cliente, "M")).toHaveText("20");
    await expect(cliente.getByText("M: máximo disponível", { exact: true })).toBeVisible();
    await botaoAdicionar(cliente).click();
    await expect(barra(cliente)).toContainText("22 peças"); // 2 do P + 20 do M
    await expect(barra(cliente)).not.toContainText("Faltam");
    await expect(mais(cliente, "M")).toHaveAttribute("aria-disabled", "true");
  });

  test("recarregar mantém o carrinho (localStorage por loja)", async () => {
    await cliente.reload();
    await aguardarMontada(cliente);
    await expect(barra(cliente)).toContainText("22 peças");
    const itens = await cliente.evaluate((chave) => JSON.parse(localStorage.getItem(chave) ?? "[]") as { quantidade: number }[], `carrinho:${loja.lojaId}`);
    expect(itens.map((i) => i.quantidade).sort((a, b) => a - b)).toEqual([2, 20]);
  });

  // Modo B (revista.md 6, Fase 13): a foto fica parada e as informações sobem por cima dela, só com rolagem nativa.
  const caixa = async (l: Locator) => (await l.boundingBox())!;
  const corpo = (page: Page) => atual(page).locator("[data-corpo]");
  const moldura = (page: Page) => atual(page).locator("[data-moldura]");

  test("modo B: foto inteira em 390×844 (80% em 360×640), Adicionar à vista e informações subindo sobre a foto parada", async () => {
    await cliente.setViewportSize({ width: 390, height: 844 });
    await cliente.goto(loja.enderecoDoProduto("Vestido Aurora"));
    await aguardarMontada(cliente);
    await expect(barra(cliente)).toBeVisible();
    await expect.poll(async () => { const m = await caixa(moldura(cliente)); return Math.abs(m.height - m.width * 1.25); }).toBeLessThanOrEqual(2);

    const adicionar = await caixa(atual(cliente).locator("[data-pe] button")); // com a foto inteira, "Ver opções"
    expect(adicionar.y).toBeGreaterThanOrEqual(0);
    expect(adicionar.y + adicionar.height).toBeLessThanOrEqual(844);

    const fotoAntes = await caixa(moldura(cliente));
    const infoAntes = await caixa(atual(cliente).locator("[data-info]"));
    // Rola até 200px (a descrição curta do Vestido Aurora pode dar menos que isso para rolar).
    const rolado = await corpo(cliente).evaluate((el) => { el.scrollTop = 200; return el.scrollTop; });
    expect(rolado).toBeGreaterThan(50);
    await expect.poll(async () => (await caixa(atual(cliente).locator("[data-info]"))).y).toBeCloseTo(infoAntes.y - rolado, 0);
    expect(Math.abs((await caixa(moldura(cliente))).y - fotoAntes.y)).toBeLessThanOrEqual(1);
    await expect(botaoAdicionar(atual(cliente))).toBeInViewport({ ratio: 1 });

    await cliente.setViewportSize({ width: 360, height: 640 });
    await cliente.goto(loja.enderecoDoProduto("Vestido Aurora"));
    await aguardarMontada(cliente);
    await expect.poll(async () => { const m = await caixa(moldura(cliente)); return m.height / (m.width * 1.25); }).toBeGreaterThanOrEqual(0.75);
    const m = await caixa(moldura(cliente));
    expect(m.height / (m.width * 1.25)).toBeLessThanOrEqual(0.85);
    await cliente.setViewportSize(MOBILE);
  });

  test("Adicionar apagado continua tocável: não adiciona, leva aos tamanhos, que piscam, e foca o + do primeiro com estoque", async () => {
    await cliente.setViewportSize({ width: 390, height: 844 });
    await cliente.goto(loja.enderecoDoProduto("Vestido Aurora"));
    await aguardarMontada(cliente);
    const pecas = await barra(cliente).textContent();
    // Com a foto inteira, o botão é "Ver opções"; rolando um pouco, ele vira o Adicionar.
    await corpo(cliente).evaluate((el) => { el.scrollTop = 20; });
    const botao = botaoAdicionar(atual(cliente));
    await expect(botao).toHaveAttribute("aria-disabled", "true");
    await expect(botao).not.toHaveAttribute("disabled");
    const grupo = grupoTamanhos(atual(cliente));
    await botao.click({ force: true }); // aria-disabled: o Playwright não clicaria sem force
    await expect(grupo).toHaveAttribute("data-chamar", "");
    await expect(grupo).not.toHaveAttribute("data-chamar", { timeout: 1500 });
    // Preto P (2 unidades) é o primeiro tamanho com estoque.
    await expect(mais(atual(cliente), "P")).toBeFocused();
    await expect(barra(cliente)).toHaveText(pecas!);
    await cliente.setViewportSize(MOBILE);
  });

  test("status do tamanho em pílula na linha dele (D1)", async () => {
    await cliente.goto(loja.enderecoDoProduto("Vestido Aurora"));
    await aguardarMontada(cliente);
    const selo = atual(cliente).getByText("Últimas 2 unidades", { exact: true });
    await expect(selo).toBeVisible();
    const rotulo = await caixa(linhasDeTamanho(atual(cliente)).first().getByText("P", { exact: true }));
    const s = await caixa(selo);
    expect(s.x).toBeGreaterThan(rotulo.x + rotulo.width);
    expect(Math.abs(s.y + s.height / 2 - (rotulo.y + rotulo.height / 2))).toBeLessThanOrEqual(2);
    expect(parseFloat(await selo.evaluate((el) => getComputedStyle(el).borderTopLeftRadius))).toBeGreaterThanOrEqual(999);
  });

  test("produto com nome de 80 caracteres, descrição de 1000 e 15 tamanhos em 360×640: Adicionar à vista e o último tamanho acima do esmaecido", async ({ browser }) => {
    test.setTimeout(120_000);
    const id = novoId();
    const longa = await semearLoja({ email: `e2e-${id}@example.test`, slug: `e2e-${id}`, nome: `Moda Longa ${id}`, senha: SENHA, minima: true });
    try {
      const nome = "Vestido longo de alfaiataria com fenda lateral, forro de cetim e cinto removível".padEnd(80, "s").slice(0, 80);
      const descricao = "Tecido encorpado com caimento fluido, costuras reforçadas e acabamento à mão. ".repeat(14).slice(0, 1000);
      const grade = ["PP", "P", "M", "G", "GG", "XG", "G1", "G2", "G3", "G4", "34", "36", "38", "40", "42"];
      expect([nome.length, descricao.length, grade.length]).toEqual([80, 1000, 15]);
      await comBanco(async (c) => {
        const produtoId = longa.produtos[0].id;
        await c.query("update public.produtos set nome = $1, descricao = $2, tamanhos = $3 where id = $4", [nome, descricao, grade, produtoId]);
        await c.query("update public.variantes v set estoque = 10 from public.cores c where c.id = v.cor_id and c.produto_id = $1", [produtoId]);
      });
      const page = await novaPagina(browser, { movel: false });
      await semDica(page);
      await page.setViewportSize({ width: 360, height: 640 });
      await page.goto(`/${longa.slug}?p=2`);
      await aguardarMontada(page);
      // "Ver opções" numa grade comprida: a cor fica no alto, com os primeiros tamanhos à vista (não vai direto ao fim).
      await atual(page).getByRole("button", { name: /^Ver opções/ }).click();
      await page.waitForTimeout(800);
      await expect(atual(page).getByRole("radiogroup", { name: "Cor" })).toBeInViewport({ ratio: 1 });
      await expect(mais(page, "PP")).toBeInViewport({ ratio: 1 });
      await mais(page, "PP").click();
      await botaoAdicionar(atual(page)).click();
      await expect(barra(page)).toContainText("1 peça");

      await expect(botaoAdicionar(atual(page))).toBeInViewport({ ratio: 1 });
      await corpo(page).evaluate((el) => { el.scrollTop = el.scrollHeight; });
      const linha = await caixa(botaoAdicionar(atual(page)).locator(".."));
      const ultimo = await caixa(linhasDeTamanho(atual(page)).last());
      expect(ultimo.y + ultimo.height).toBeLessThanOrEqual(linha.y - 20);
      await expect(botaoAdicionar(atual(page))).toBeInViewport({ ratio: 1 });
      await page.context().close();
    } finally {
      await removerLoja(longa.email, longa.senha);
    }
  });

  test("tamanho sem estoque mostra só o status na linha dele (sem sugerir outra cor)", async () => {
    await cliente.goto(loja.enderecoDoProduto("Vestido Aurora"));
    await aguardarMontada(cliente);
    // Preto G volta em breve (e a cor Rosa tem G); Preto GG esgotou.
    await expect(linhasDeTamanho(atual(cliente)).nth(2)).toHaveText("GVolta em breve");
    await expect(linhasDeTamanho(atual(cliente)).nth(3)).toHaveText("GGEsgotado");
    await expect(cliente.getByText(/mas a cor/)).toHaveCount(0);
  });

  test("cores e tamanhos aparecem inteiros acima do Adicionar", async ({ browser }) => {
    const carrinho = await cliente.evaluate((chave) => localStorage.getItem(chave), `carrinho:${loja.lojaId}`);
    const verificar = async (page: Page) => {
      await page.goto(loja.enderecoDoProduto("Vestido Aurora"));
      await aguardarMontada(page);
      if (page === cliente) await expect(barra(page)).toBeVisible(); // no PC o carrinho fica no cabeçalho
      const pagina = page.getByRole("region", { name: /: Vestido Aurora$/ }); // no PC, o produto vizinho divide o spread
      // Celular (modo B): as informações sobem por cima da foto; rolado até o fim, nada fica embaixo do Adicionar.
      await pagina.locator("[data-corpo]").evaluate((el) => { el.scrollTop = el.scrollHeight; });
      const info = (await titulo(page, "Vestido Aurora").locator("..").boundingBox())!;
      const ultimo = (await linhasDeTamanho(pagina).last().boundingBox())!;
      const adicionar = (await botaoAdicionar(pagina).boundingBox())!;
      const area = (await page.locator("main").boundingBox())!; // já descontada a barra do carrinho
      expect(ultimo.y).toBeGreaterThanOrEqual(info.y);
      expect(ultimo.y + ultimo.height).toBeLessThanOrEqual(info.y + info.height + 0.5);
      expect(info.y + info.height).toBeLessThanOrEqual(adicionar.y + 0.5);
      expect(adicionar.y + adicionar.height).toBeLessThanOrEqual(area.y + area.height + 0.5);
    };
    await verificar(cliente);
    const grande = await browser.newContext({ baseURL: "http://127.0.0.1:3000", viewport: { width: 1280, height: 800 } });
    await grande.addInitScript(([chave, valor]) => localStorage.setItem(chave, valor), [`carrinho:${loja.lojaId}`, carrinho!]);
    await verificar(await grande.newPage());
    await grande.close();
  });

  test("em tela baixa (360×640) o rodapé fica inteiro e a área de informações rola por dentro", async () => {
    await cliente.setViewportSize({ width: 360, height: 640 });
    await cliente.goto(loja.enderecoDoProduto("Vestido Aurora"));
    await aguardarMontada(cliente);
    await corpo(cliente).evaluate((el) => { el.scrollTop = el.scrollHeight; });
    const adicionar = (await botaoAdicionar(cliente).boundingBox())!;
    const revista = (await cliente.locator("main").boundingBox())!;
    const info = (await titulo(cliente, "Vestido Aurora").locator("..").boundingBox())!;
    expect(adicionar.y + adicionar.height).toBeLessThanOrEqual(revista.y + revista.height + 0.5);
    expect(info.y + info.height).toBeLessThanOrEqual(adicionar.y + 0.5);
    await cliente.setViewportSize(MOBILE);
  });

  test("a assistente não cobre os tamanhos depois de escolher um", async () => {
    await cliente.goto(loja.enderecoDoProduto("Vestido Aurora"));
    await aguardarMontada(cliente);
    await atual(cliente).getByRole("radio", { name: "Rosa" }).click(); // em Preto, o carrinho já tem o máximo
    await mais(cliente, "M").click();
    await expect(quantos(cliente, "M")).toHaveText("1");
    const chat = await cliente.getByRole("button", { name: "Conversar com a assistente" }).boundingBox();
    expect(chat).toBeTruthy();
    const botoes = atual(cliente).locator('[role="radio"], [role="group"][aria-label="Tamanho"] button');
    expect(await botoes.count()).toBeGreaterThan(4);
    for (const b of await botoes.all()) {
      const caixa = await b.boundingBox();
      const cruza = !!caixa && chat!.x < caixa.x + caixa.width && caixa.x < chat!.x + chat!.width && chat!.y < caixa.y + caixa.height && caixa.y < chat!.y + chat!.height;
      expect(cruza).toBe(false);
    }
  });

  test("no celular a página usa as fotos de 800px e o carrinho as miniaturas de 160px, nunca a de 1200", async () => {
    const pedidos: string[] = [];
    cliente.on("request", (r) => {
      if (r.url().includes("/storage/v1/object/public/fotos/")) pedidos.push(r.url());
    });
    await cliente.goto(loja.enderecoDoProduto("Vestido Aurora"));
    await aguardarMontada(cliente);
    await expect(titulo(cliente, "Vestido Aurora")).toBeVisible();
    await cliente.waitForFunction(() => [...document.querySelectorAll("img")].filter((i) => i.currentSrc.includes("/fotos/")).every((i) => i.complete));
    const fontes = await cliente.evaluate(() => [...document.querySelectorAll("img")].map((i) => i.currentSrc).filter((s) => s.includes("/fotos/")));
    expect(fontes.length).toBeGreaterThan(0);
    for (const f of fontes) expect(f).toMatch(/-800\.webp$/);

    // Carrinho: miniaturas -160 (carregadas de verdade).
    await barra(cliente).click();
    const folha = cliente.getByRole("dialog", { name: "Seu carrinho" });
    await expect(folha).toBeVisible();
    await expect(folha.locator("img")).toHaveCount(2);
    await cliente.waitForFunction(() => [...document.querySelectorAll("dialog img")].every((i) => (i as HTMLImageElement).complete && (i as HTMLImageElement).naturalWidth > 0));
    const miniaturas = await folha.locator("img").evaluateAll((imgs) => imgs.map((i) => (i as HTMLImageElement).currentSrc));
    for (const m of miniaturas) expect(m).toMatch(/-160\.webp$/);
    await folha.getByRole("button", { name: "Fechar carrinho" }).click();

    // Nenhuma imagem no formato da principal (sem sufixo) foi baixada.
    expect(pedidos.filter((u) => !/-(800|160)\.webp$/.test(new URL(u).pathname))).toEqual([]);
  });

  test("a lojista zera o estoque no painel: a revista mostra Esgotado na próxima carga e o carrinho marca o item", async ({ browser }) => {
    const urlRevista = loja.enderecoDoProduto("Blusa Zero");

    // Carga que enche o cache da revista e põe Blusa Zero Branco P (8 em estoque) no carrinho.
    await cliente.goto(urlRevista);
    await aguardarMontada(cliente);
    await mais(cliente, "P").click();
    await botaoAdicionar(cliente).click();
    await expect(barra(cliente)).toContainText("23 peças");

    // A lojista (outro navegador) zera o estoque pelo painel.
    const painel = await novaPagina(browser);
    await entrar(painel, loja.email, loja.senha);
    await expect(painel).toHaveURL(/\/painel/);
    await painel.goto(`/painel/produtos/${loja.produtos.find((p) => p.nome === "Blusa Zero")!.id}`);
    const campo = painel.getByLabel("Estoque Branco P", { exact: true });
    await expect(campo).toHaveValue("8");
    await campo.fill("0");
    await painel.getByRole("button", { name: "Salvar produto" }).click();
    await expect(painel.getByRole("status").filter({ hasText: "Estoque salvo." })).toBeVisible();
    await painel.context().close();
    const estoque = await comBanco((c) =>
      c.query<{ estoque: number }>("select v.estoque from public.variantes v join public.cores c on c.id = v.cor_id where c.produto_id = $1 and c.nome = 'Branco' and v.tamanho = 'P'", [
        loja.produtos.find((p) => p.nome === "Blusa Zero")!.id,
      ]));
    expect(estoque.rows[0].estoque).toBe(0);

    // Próxima carga (sem esperar os 5 minutos do cache): Esgotado e botão desabilitado com o motivo.
    await cliente.goto(urlRevista);
    await aguardarMontada(cliente);
    await expect(linhasDeTamanho(atual(cliente)).first()).toHaveText("PEsgotado");
    await expect(mais(cliente, "P")).toHaveCount(0);
    await corpo(cliente).evaluate((el) => { el.scrollTop = el.scrollHeight; }); // com a foto inteira, o botão é "Ver opções"
    await expect(cliente.getByRole("button", { name: /^Adicionar/ })).toBeDisabled();
    await expect(cliente.getByText("Escolha a quantidade", { exact: true })).toBeVisible();

    // O carrinho mantém a linha, marcada como esgotada, só com "Remover", e fora dos totais.
    await expect(barra(cliente)).toContainText("22 peças");
    await barra(cliente).click();
    const folha = cliente.getByRole("dialog", { name: "Seu carrinho" });
    const linha = folha.getByRole("listitem").filter({ hasText: "Blusa Zero" });
    await expect(linha).toContainText("Esgotado");
    await expect(linha.getByRole("button", { name: /^Aumentar/ })).toHaveCount(0);
    await linha.getByRole("button", { name: /^Remover/ }).click();
    await expect(folha.getByRole("listitem").filter({ hasText: "Blusa Zero" })).toHaveCount(0);
  });
});

test("loja suspensa responde 404 na hora e volta ao normal ao reaprovar", async ({ page }) => {
  try {
    await comBanco((c) => c.query("update public.lojas set status = 'suspensa' where id = $1", [loja.lojaId]));
    const r = await page.goto(`/${loja.slug}`);
    expect(r!.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1, name: "Loja não encontrada", exact: true })).toBeVisible();
  } finally {
    await comBanco((c) => c.query("update public.lojas set status = 'aprovada' where id = $1", [loja.lojaId]));
  }
  const novamente = await page.goto(`/${loja.slug}`);
  expect(novamente!.status()).toBe(200);
});

test("marca Catalogou: título da home, rodapé da revista, robots e ícones", async ({ page, browser, request }) => {
  await page.goto("/");
  await expect(page).toHaveTitle("Catalogou");

  const cliente = await novaPagina(browser);
  await cliente.goto(endereco("vestidos", revista().paginas.length));
  await aguardarMontada(cliente);
  await expect(cliente.getByText("Feito com Catalogou")).toBeVisible();
  await cliente.context().close();

  const robots = await request.get("/robots.txt");
  expect(robots.status()).toBe(200);
  expect(await robots.text()).toContain("Disallow: /painel");
  const icone = await request.get("/icon.svg");
  expect(icone.status()).toBe(200);
  expect(icone.headers()["content-type"]).toContain("image/svg+xml");
  expect(await icone.text()).not.toContain("<text");
  expect((await request.get("/favicon.ico")).status()).toBe(404); // o favicon é só o icon.svg; o proxy responde 404
  const apple = await request.get("/apple-icon");
  expect(apple.status()).toBe(200);
  expect(apple.headers()["content-type"]).toContain("image/png");
});
