import { expect, test, type Browser, type BrowserContextOptions } from "@playwright/test";
import {
  SEM_ROLAGEM, SENHA, abrirLinkDoEmail, cadastrarEConfirmar, codigoTotp, comBanco, criarLoja, emailUnico, entrar, lerAssuntosDoEmail, limpar, novoId, promoverAdmin,
} from "./apoio";

test.afterAll(limpar);

test("lojista cadastra, confirma o e-mail, cria a loja e ela só aparece depois que a admin (com TOTP) aprova", async ({ browser }) => {
  const id = novoId();
  const emailLojista = emailUnico();
  const slug = `e2e-${id}`;
  const nome = `Loja E2E ${id}`;

  // Lojista: cadastro, tentativa de entrar sem confirmar (Review Focus 3), confirmação, criação da loja.
  const lojista = await (await browser.newContext()).newPage();
  await lojista.goto("/cadastro");
  await lojista.getByLabel("E-mail").fill(emailLojista);
  await lojista.getByLabel("Senha").fill(SENHA);
  await lojista.getByRole("button", { name: "Criar conta" }).click();
  await expect(lojista.getByRole("status")).toContainText("Enviamos um link de confirmação");

  await entrar(lojista, emailLojista, SENHA);
  await expect(lojista.locator("p[role=alert]")).toContainText("Confirme seu e-mail antes de entrar.");
  await expect(lojista).toHaveURL(/\/entrar/);

  await abrirLinkDoEmail(lojista, emailLojista);
  await expect(lojista).toHaveURL(/\/painel$/);
  await criarLoja(lojista, nome, slug);

  // Visitante: loja pendente não aparece.
  const visitante = await (await browser.newContext()).newPage();
  await visitante.goto(`/${slug}`);
  await expect(visitante.getByRole("heading", { level: 1, name: "Loja não encontrada", exact: true })).toBeVisible();

  // Admin: promovida, cadastra o TOTP e aprova.
  const emailAdmin = emailUnico();
  const admin = await (await browser.newContext()).newPage();
  await cadastrarEConfirmar(admin, emailAdmin, SENHA);
  await promoverAdmin(emailAdmin);
  await admin.goto("/admin");
  await expect(admin).toHaveURL(/\/admin\/mfa/);
  await admin.getByRole("button", { name: "Configurar autenticador" }).click();
  const segredo = (await admin.locator("code").innerText()).trim();
  await admin.getByLabel("Código de 6 dígitos").fill(codigoTotp(segredo));
  await admin.getByRole("button", { name: "Verificar" }).click();
  await expect(admin).toHaveURL(/\/admin\?aba=pendentes$/);

  const item = admin.getByRole("listitem").filter({ hasText: nome });
  await expect(item).toBeVisible();
  await item.getByRole("button", { name: "Aprovar" }).click();
  await expect(item).toBeHidden();

  // Lojista: com a loja aprovada, /painel passa a levar aos pedidos.
  await lojista.goto("/painel");
  await expect(lojista).toHaveURL(/\/painel\/pedidos$/);

  // Visitante: agora vê a loja.
  await visitante.goto(`/${slug}`);
  await expect(visitante.getByRole("heading", { name: nome })).toBeVisible();
  await expect(visitante.getByRole("link", { name: "Chamar no WhatsApp" })).toBeVisible();
});

test("admin logada só com senha (aal1) é levada à verificação em duas etapas e não vê a lista", async ({ browser }) => {
  const email = emailUnico();
  const admin = await (await browser.newContext()).newPage();
  await cadastrarEConfirmar(admin, email, SENHA);
  await promoverAdmin(email);

  await admin.goto("/admin");
  await expect(admin).toHaveURL(/\/admin\/mfa/);
  await expect(admin.getByRole("heading", { name: "Verificação em duas etapas" })).toBeVisible();
  await expect(admin.getByText("Pendentes")).toHaveCount(0);
  await expect(admin.getByRole("heading", { name: "Lojas" })).toHaveCount(0);
});

test("só a admin vê \"Administração\" em /painel/mais e entra nela passando pelo código do autenticador", async ({ browser }) => {
  // Lojista comum: não vê o link.
  const emailLojista = emailUnico();
  const lojista = await (await browser.newContext()).newPage();
  await cadastrarEConfirmar(lojista, emailLojista, SENHA);
  const idLojista = novoId();
  await criarLoja(lojista, `Loja E2E ${idLojista}`, `e2e-${idLojista}`);
  await lojista.goto("/painel/mais");
  await expect(lojista.getByRole("button", { name: "Sair" })).toBeVisible();
  await expect(lojista.getByRole("link", { name: "Administração" })).toHaveCount(0);

  // Admin (também dona de loja): vê o link, passa por /admin/mfa e chega a /admin.
  const emailAdmin = emailUnico();
  const admin = await (await browser.newContext()).newPage();
  await cadastrarEConfirmar(admin, emailAdmin, SENHA);
  const idAdmin = novoId();
  await criarLoja(admin, `Loja E2E ${idAdmin}`, `e2e-${idAdmin}`);
  await promoverAdmin(emailAdmin);
  await admin.goto("/painel/mais");
  await expect(admin.getByRole("link", { name: "Administração" }).locator("svg.lucide-chevron-right")).toHaveCount(1); // linha com seta
  await admin.getByRole("link", { name: "Administração" }).click();
  await expect(admin).toHaveURL(/\/admin\/mfa/);
  await admin.getByRole("button", { name: "Configurar autenticador" }).click();
  const segredo = (await admin.locator("code").innerText()).trim();
  await admin.getByLabel("Código de 6 dígitos").fill(codigoTotp(segredo));
  await admin.getByRole("button", { name: "Verificar" }).click();
  await expect(admin).toHaveURL(/\/admin\?aba=pendentes$/);

  // Com a verificação recente, /admin/mfa devolve à administração e nunca a outro site.
  await admin.goto("/admin/mfa?volta=//mau.com");
  await expect(admin).toHaveURL(/\/admin$/);
});

test("telas de conta no visual novo: logo, frases de apoio e rótulo Nova senha (celular)", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const pagina = await ctx.newPage();
  const logo = pagina.getByRole("link", { name: "Catalogou, página inicial" });

  await pagina.goto("/entrar");
  await expect(logo).toHaveAttribute("href", "/");
  await expect(pagina.getByRole("heading", { level: 1, name: "Entrar", exact: true })).toBeVisible();
  await expect(pagina.getByRole("link", { name: "Esqueci minha senha" })).toBeVisible();
  await expect(pagina.getByText("Não tem conta?")).toBeVisible();
  await expect(pagina.getByRole("link", { name: "Criar conta" })).toBeVisible();

  await pagina.goto("/entrar?erro=link-invalido");
  const aviso = pagina.getByText("Link inválido ou expirado.");
  await expect(aviso).toBeVisible();
  const caixaAviso = await aviso.boundingBox();
  const caixaCampo = await pagina.getByLabel("E-mail").boundingBox();
  expect(caixaAviso!.y).toBeLessThan(caixaCampo!.y);

  await pagina.goto("/cadastro");
  await expect(logo).toBeVisible();
  await expect(pagina.getByText("Depois de criar a conta, você cadastra sua loja. Ela vai ao ar depois de aprovada.")).toBeVisible();
  await expect(pagina.getByText("Já tem conta?")).toBeVisible();
  await expect(pagina.getByRole("link", { name: "Entrar" })).toBeVisible();

  await pagina.goto("/senha/recuperar");
  await expect(logo).toBeVisible();
  await expect(pagina.getByText("Digite o e-mail da sua conta. Vamos mandar um link para você criar uma senha nova.")).toBeVisible();
  await expect(pagina.getByRole("link", { name: "Voltar para entrar" })).toBeVisible();
  await pagina.getByLabel("E-mail").fill(emailUnico());
  await pagina.getByRole("button", { name: "Enviar link" }).click();
  await expect(pagina.getByRole("status")).toHaveText("Se o e-mail estiver cadastrado, enviamos um link.");

  // Nova senha, com sessão: rótulo e ajuda exatos.
  await cadastrarEConfirmar(pagina, emailUnico(), SENHA);
  await pagina.goto("/senha/redefinir");
  await expect(logo).toBeVisible();
  await expect(pagina.getByLabel("Nova senha")).toBeVisible();
  await expect(pagina.getByText("Mínimo de 8 caracteres, com letras e números. Precisa ser diferente da atual.")).toBeVisible();
});

test("telas de conta não rolam na horizontal em 360px", async ({ browser }) => {
  const pagina = await (await browser.newContext({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true })).newPage();
  async function conferir(rota: string, botao: string) {
    await pagina.goto(rota);
    await expect(pagina.getByRole("button", { name: botao, exact: true })).toBeVisible();
    expect(await pagina.evaluate(SEM_ROLAGEM), `${rota} rola na horizontal`).toBe(true);
  }
  await conferir("/entrar", "Entrar");
  await conferir("/cadastro", "Criar conta");
  await conferir("/senha/recuperar", "Enviar link");
  await cadastrarEConfirmar(pagina, emailUnico(), SENHA); // "Nova senha" só mostra o formulário com sessão
  await conferir("/senha/redefinir", "Salvar nova senha");
});

test("admin com autenticador redefine a senha: o Supabase pede o código antes e depois a troca funciona", async ({ browser }) => {
  const email = emailUnico();
  const NOVA = "NovaSenha5678e2e";

  // Admin cadastra o TOTP.
  const admin = await (await browser.newContext()).newPage();
  await cadastrarEConfirmar(admin, email, SENHA);
  await promoverAdmin(email);
  await admin.goto("/admin");
  await admin.getByRole("button", { name: "Configurar autenticador" }).click();
  const segredo = (await admin.locator("code").innerText()).trim();
  await admin.getByLabel("Código de 6 dígitos").fill(codigoTotp(segredo));
  await admin.getByRole("button", { name: "Verificar" }).click();
  await expect(admin).toHaveURL(/\/admin\?aba=pendentes$/);

  // Outro aparelho: "esqueci a senha" e link do e-mail (sessão só com senha).
  const outro = await (await browser.newContext()).newPage();
  await outro.goto("/senha/recuperar");
  await outro.getByLabel("E-mail").fill(email);
  await outro.getByRole("button", { name: "Enviar link" }).click();
  await expect(outro.getByRole("status")).toContainText("enviamos um link");
  await abrirLinkDoEmail(outro, email);
  await expect(outro).toHaveURL(/\/senha\/redefinir$/);
  const AVISO = "Código confirmado. Agora escolha a nova senha.";
  await expect(outro.getByText(AVISO)).toHaveCount(0);

  await outro.getByLabel("Nova senha").fill(NOVA);
  await outro.getByRole("button", { name: "Salvar nova senha" }).click();
  await expect(outro.locator("p[role=alert]")).toContainText(
    "Por segurança, confirme o código do autenticador antes de trocar a senha.",
  );
  const link = outro.getByRole("link", { name: /código do autenticador/i });
  await expect(link).toHaveAttribute("href", "/admin/mfa?volta=/senha/redefinir");
  await link.click();

  await expect(outro).toHaveURL(/\/admin\/mfa/);
  const codigo = codigoTotp(segredo);
  await outro.getByLabel("Código de 6 dígitos").fill(codigo);
  await outro.getByRole("button", { name: "Verificar" }).click();
  await expect(outro).toHaveURL(/\/senha\/redefinir$/);
  await expect(outro.getByRole("status")).toHaveText(AVISO);

  await outro.getByLabel("Nova senha").fill(NOVA);
  await outro.getByRole("button", { name: "Salvar nova senha" }).click();
  await expect(outro).toHaveURL(/\/painel/);
  expect(await lerAssuntosDoEmail(email, "Sua senha foi alterada — Catalogou")).toContain(
    "Sua senha foi alterada — Catalogou",
  );

  // Entrar com a senha nova funciona.
  const novo = await (await browser.newContext()).newPage();
  await entrar(novo, email, NOVA);
  await expect(novo).toHaveURL(/\/painel/);
});

test("admin: link para o painel, endereço real da loja e volta à aba depois do código", async ({ browser, baseURL }) => {
  const host = new URL(baseURL!).host;
  const email = emailUnico();
  const id = novoId();
  const slug = `e2e-${id}`;
  const nome = `Loja E2E ${id}`;

  const admin = await (await browser.newContext()).newPage();
  await cadastrarEConfirmar(admin, email, SENHA);
  await criarLoja(admin, nome, slug);
  await promoverAdmin(email);
  await admin.goto("/admin");
  await admin.getByRole("button", { name: "Configurar autenticador" }).click();
  const segredo = (await admin.locator("code").innerText()).trim();
  await admin.getByLabel("Código de 6 dígitos").fill(codigoTotp(segredo));
  await admin.getByRole("button", { name: "Verificar" }).click();
  await expect(admin).toHaveURL(/\/admin\?aba=pendentes$/);

  await expect(admin.getByRole("link", { name: "Voltar ao painel" })).toHaveAttribute("href", "/painel");

  // Pendente: o endereço é só texto.
  const item = admin.getByRole("listitem").filter({ hasText: nome });
  await expect(item.getByText(`${host}/${slug}`)).toBeVisible();
  await expect(item.getByRole("link", { name: `${host}/${slug}` })).toHaveCount(0);
  await item.getByRole("button", { name: "Aprovar" }).click();
  await expect(item).toBeHidden();

  // Aprovada: o endereço é um link para a loja, em aba nova.
  await admin.getByRole("link", { name: "Aprovadas" }).click();
  const aprovada = admin.getByRole("listitem").filter({ hasText: nome });
  const link = aprovada.getByRole("link", { name: `${host}/${slug}` });
  await expect(link).toHaveAttribute("href", `/${slug}`);
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(admin.getByText("seusite/")).toHaveCount(0);

  // Outro aparelho (só senha): abre a aba Suspensas, passa pelo código e volta para ela.
  const outro = await (await browser.newContext()).newPage();
  await entrar(outro, email, SENHA);
  await expect(outro).toHaveURL(/\/painel/);
  await outro.goto("/admin?aba=suspensas");
  await expect(outro).toHaveURL(/\/admin\/mfa/);
  await outro.getByLabel("Código de 6 dígitos").fill(codigoTotp(segredo));
  await outro.getByRole("button", { name: "Verificar" }).click();
  await expect(outro).toHaveURL(/\/admin\?aba=suspensas$/);
});

test("painel sem loja e com loja não aprovada no visual novo: Minha loja, situação, Revistas e Mais (celular)", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const pagina = await ctx.newPage();
  await cadastrarEConfirmar(pagina, emailUnico(), SENHA);

  // Sem loja: logo e Sair no alto, e a ajuda do endereço igual à da tela Loja.
  await expect(pagina.getByRole("heading", { name: "Minha loja" })).toBeVisible();
  await expect(pagina.getByRole("link", { name: "Catalogou, página inicial" })).toBeVisible();
  await expect(pagina.getByRole("button", { name: "Sair" })).toBeVisible();
  await expect(pagina.getByText("Use letras minúsculas, números e hífen. Dá para mudar até a loja ser aprovada; depois, não muda mais.")).toBeVisible();
  await expect(pagina.getByText("Depois de criado, não muda.")).toHaveCount(0);

  const id = novoId();
  await criarLoja(pagina, `Loja E2E ${id}`, `e2e-${id}`);
  const situacao = pagina.getByText("Em análise", { exact: true });
  await expect(situacao).toBeVisible();
  await expect(pagina.getByText("Avisaremos aqui quando sua loja for aprovada.")).toBeVisible();
  await expect(pagina.getByText("Em análise —")).toHaveCount(0);

  // Não aprovada: Revistas avisa dos links e do vazio; Mais troca "Ver minha revista" pela frase.
  await pagina.goto("/painel/revistas");
  await expect(pagina.getByText("Os links funcionam depois que a loja for aprovada.")).toBeVisible();
  await expect(pagina.getByText("Publique produtos para criar suas revistas.")).toBeVisible();
  await pagina.goto("/painel/mais");
  await expect(pagina.getByText("Sua revista fica no ar depois da aprovação")).toBeVisible();
  await expect(pagina.getByRole("link", { name: "Ver minha revista" })).toHaveCount(0);

  // Recusada (com motivo e reenvio) e suspensa.
  await comBanco((c) => c.query("update public.lojas set status = 'recusada', motivo_recusa = 'Fotos sem identificação' where slug = $1", [`e2e-${id}`]));
  await pagina.goto("/painel/loja");
  await expect(pagina.getByText("Recusada", { exact: true })).toBeVisible();
  await expect(pagina.getByText("Fotos sem identificação")).toBeVisible();
  await expect(pagina.getByRole("button", { name: "Reenviar para análise" })).toBeVisible();
  await comBanco((c) => c.query("update public.lojas set status = 'suspensa' where slug = $1", [`e2e-${id}`]));
  await pagina.goto("/painel/loja");
  await expect(pagina.getByText("Suspensa", { exact: true })).toBeVisible();
  await expect(pagina.getByText("Fale com o suporte.", { exact: true })).toBeVisible();
});

const CELULAR: BrowserContextOptions = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };
const COMPUTADOR: BrowserContextOptions = { viewport: { width: 1440, height: 900 } };
const CARAMELO = "rgb(194, 154, 107)";

// Pares de nomes bem parecidos entre si e distantes de "Loja E2E": um par por chamada, para uma chamada não casar com a loja da outra.
const PARES = [["Bela Moda Brás", "Bella Moda Brás"], ["Casa Aurora Modas", "Casa Aurora Moda"], ["Doce Linha Atacado", "Doce Linha Atacados"]];
let preparos = 0;

// Duas lojas parecidas: a de uma lojista (aprovada pelo banco) e a da admin (pendente). A admin já passou pelo código.
async function prepararAdmin(browser: Browser, opcoes: BrowserContextOptions) {
  const [nomeA, nomeB] = PARES[preparos++ % PARES.length];
  const idA = novoId();
  const lojista = await (await browser.newContext()).newPage();
  await cadastrarEConfirmar(lojista, emailUnico(), SENHA);
  const slugA = nomeA.toLowerCase().normalize("NFD").replace(/[^a-z ]/g, "").replace(/ +/g, "-") + `-${idA}`;
  await criarLoja(lojista, nomeA, slugA);
  await comBanco((c) => c.query("update public.lojas set status = 'aprovada' where slug = $1", [slugA]));

  const email = emailUnico();
  const idB = novoId();
  const admin = await (await browser.newContext(opcoes)).newPage();
  await cadastrarEConfirmar(admin, email, SENHA);
  const slugB = nomeB.toLowerCase().normalize("NFD").replace(/[^a-z ]/g, "").replace(/ +/g, "-") + `-${idB}`;
  await criarLoja(admin, nomeB, slugB);
  await promoverAdmin(email);
  await admin.goto("/admin");
  await admin.getByRole("button", { name: "Configurar autenticador" }).click();
  const segredo = (await admin.locator("code").innerText()).trim();
  await admin.getByLabel("Código de 6 dígitos").fill(codigoTotp(segredo));
  await admin.getByRole("button", { name: "Verificar" }).click();
  await expect(admin).toHaveURL(/\/admin\?aba=pendentes$/);
  return { admin, nomeA, nomeB, slugA, slugB };
}

test("administração no computador: barra com logo, Voltar ao painel e Sair, sem barra lateral, e dados da loja na mesma linha (1440)", async ({ browser }) => {
  const { admin, nomeB, slugB } = await prepararAdmin(browser, COMPUTADOR);
  const barra = admin.getByRole("banner");
  await expect(barra.getByRole("link", { name: "Catalogou, página inicial" })).toHaveAttribute("href", "/");
  await expect(barra.getByText("Administração", { exact: true })).toBeVisible();
  await expect(barra.getByRole("link", { name: "Voltar ao painel" })).toHaveAttribute("href", "/painel");
  await expect(barra.getByRole("button", { name: "Sair" })).toBeVisible();
  await expect(admin.getByRole("link", { name: "‹ Painel" })).toHaveCount(0);
  await expect(admin.locator("nav[data-painel]")).toHaveCount(0);
  await expect(admin.getByRole("heading", { level: 1, name: "Lojas", exact: true })).toBeVisible();

  // Loja, WhatsApp e data na mesma linha de cima, em colunas.
  const item = admin.getByRole("listitem").filter({ hasText: slugB });
  const [nome, zap, data] = await Promise.all([
    item.getByText(nomeB, { exact: true }).boundingBox(),
    item.getByText("(11) 98888-7777").boundingBox(),
    item.getByText(/^\d{2}\/\d{2}\/\d{4}$/).boundingBox(),
  ]);
  expect(Math.abs(zap!.y - nome!.y)).toBeLessThan(8);
  expect(Math.abs(data!.y - nome!.y)).toBeLessThan(8);
  expect(zap!.x).toBeGreaterThan(nome!.x + 200);
  expect(data!.x).toBeGreaterThan(zap!.x + 100);

  // Só "Aprovar" é caramelo.
  const fundo = (rotulo: string) => item.getByRole("button", { name: rotulo, exact: true }).evaluate((e) => getComputedStyle(e).backgroundColor);
  expect(await fundo("Aprovar")).toBe(CARAMELO);
  expect(await fundo("Recusar")).not.toBe(CARAMELO);
  expect(await fundo("Renomear")).not.toBe(CARAMELO);
  expect(await fundo("Salvar limite")).not.toBe(CARAMELO);
});

test("administração no celular: barra compacta, linha do WhatsApp, nome parecido e perguntas antes de recusar e suspender (390)", async ({ browser }) => {
  const { admin, nomeA, slugA, slugB } = await prepararAdmin(browser, CELULAR);
  const barra = admin.getByRole("banner");
  await expect(barra.getByRole("link", { name: "Catalogou, página inicial" })).toBeVisible();
  await expect(barra.getByRole("link", { name: "Voltar ao painel" })).toHaveAttribute("href", "/painel");
  await expect(barra.getByRole("button", { name: "Sair" })).toBeVisible();
  await expect(admin.locator("nav[data-painel]")).toHaveCount(0);

  const item = admin.getByRole("listitem").filter({ hasText: slugB });
  // WhatsApp e data numa linha só.
  const linha = item.getByText(/^\(11\) 98888-7777.*Criada em \d{2}\/\d{2}\/\d{4}$/);
  await expect(linha).toBeVisible();
  expect((await linha.boundingBox())!.height).toBeLessThan(24);
  await expect(item.getByRole("note")).toHaveText(`Nome parecido com ${nomeA}`);
  await expect(admin.getByText("Parecida com")).toHaveCount(0);

  // Recusar: campo do motivo, pergunta antes, e o motivo continua se a pessoa desistir.
  await item.getByRole("button", { name: "Recusar", exact: true }).click();
  const motivo = item.getByLabel("Motivo da recusa");
  await motivo.fill("Fotos sem identificação");
  await item.getByRole("button", { name: "Confirmar recusa" }).click();
  const dialogo = admin.getByRole("dialog");
  await expect(dialogo).toContainText("A lojista verá o motivo da recusa.");
  await dialogo.getByRole("button", { name: "Cancelar" }).click();
  await expect(dialogo).toBeHidden();
  await expect(motivo).toHaveValue("Fotos sem identificação");
  const situacao = () => comBanco(async (c) => (await c.query("select status, motivo_recusa from public.lojas where slug = $1", [slugB])).rows[0]);
  expect(await situacao()).toMatchObject({ status: "pendente", motivo_recusa: null });
  await item.getByRole("button", { name: "Confirmar recusa" }).click();
  await admin.getByRole("dialog").getByRole("button", { name: "Recusar loja" }).click();
  await expect(item).toBeHidden();
  expect(await situacao()).toMatchObject({ status: "recusada", motivo_recusa: "Fotos sem identificação" });

  // Suspender pergunta, como hoje.
  await admin.getByRole("link", { name: "Aprovadas" }).click();
  const aprovada = admin.getByRole("listitem").filter({ hasText: slugA });
  await aprovada.getByRole("button", { name: "Suspender" }).click();
  await expect(admin.getByRole("dialog")).toContainText("A loja deixa de aparecer para as clientes até ser reativada.");
  await admin.getByRole("dialog").getByRole("button", { name: "Cancelar" }).click();
  await expect(aprovada).toBeVisible();

  // Aba sem lojas: as suspensas que outros testes deixaram (só lojas e2e-) passam para recusadas.
  await comBanco((c) => c.query("update public.lojas set status = 'recusada' where status = 'suspensa' and slug like 'e2e-%'"));
  await admin.goto("/admin?aba=suspensas");
  await expect(admin.getByText("Nenhuma loja aqui.")).toBeVisible();

  // Nada rola na horizontal, nem em 360px.
  await admin.setViewportSize({ width: 360, height: 740 });
  await admin.goto("/admin?aba=aprovadas");
  await expect(admin.getByRole("listitem").filter({ hasText: slugA })).toBeVisible(); // a lista já carregou
  expect(await admin.evaluate(SEM_ROLAGEM)).toBe(true);
});

test("verificação em duas etapas no visual novo: primeira vez, depois o código, com o erro no campo (390)", async ({ browser }) => {
  const email = emailUnico();
  const admin = await (await browser.newContext(CELULAR)).newPage();
  await cadastrarEConfirmar(admin, email, SENHA);
  await promoverAdmin(email);
  await admin.goto("/admin");
  await expect(admin.getByRole("link", { name: "Catalogou, página inicial" })).toBeVisible();
  await expect(admin.getByRole("heading", { level: 1, name: "Verificação em duas etapas" })).toBeVisible();
  await expect(admin.getByText("Para administrar as lojas, proteja sua conta com um app autenticador (Google Authenticator, Authy, etc.).")).toBeVisible();
  await expect(admin.getByRole("img", { name: "QR code para o app autenticador" })).toHaveCount(0);
  await admin.getByRole("button", { name: "Configurar autenticador" }).click();
  await expect(admin.getByRole("img", { name: "QR code para o app autenticador" })).toBeVisible();
  await expect(admin.locator("code")).toBeVisible();

  const campo = admin.getByLabel("Código de 6 dígitos");
  await campo.fill("000000");
  const verificar = admin.getByRole("button", { name: "Verificar" });
  expect(await verificar.evaluate((e) => getComputedStyle(e).backgroundColor)).toBe(CARAMELO);
  await verificar.click();
  await expect(admin.locator("p[role=alert]")).toHaveText("Código incorreto ou expirado. Tente de novo.");
  await expect(campo).toHaveAttribute("aria-invalid", "true");
  expect(await admin.evaluate(SEM_ROLAGEM)).toBe(true);
});

test("administração: se o banco falhar na conferência de admin, pede para tentar de novo, e não diz que a página não existe", async ({ browser }) => {
  const pagina = await (await browser.newContext()).newPage();
  await cadastrarEConfirmar(pagina, emailUnico(), SENHA);
  const permissao = (sql: string) => comBanco((c) => c.query(`${sql} execute on function public.minha_conta_e_admin() ${sql === "grant" ? "to" : "from"} authenticated`));
  await permissao("revoke");
  try {
    await pagina.goto("/admin");
    await expect(pagina.getByRole("button", { name: "Tentar de novo" })).toBeVisible();
  } finally {
    await permissao("grant");
  }
  await pagina.goto("/admin");
  await expect(pagina.getByText("Página não encontrada")).toBeVisible();
});
