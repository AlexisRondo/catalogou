import { expect, type Page } from "@playwright/test";
import { Secret, TOTP } from "otpauth";
import { Client } from "pg";

const MAILPIT = "http://127.0.0.1:54324/api/v1";
const DB_URL = "postgresql://postgres:postgres@127.0.0.1:54322/postgres"; // só o banco local

export const SENHA = "Senha1234e2e";

// Identificador único desta execução: e-mails e slugs nunca colidem entre rodadas.
const RODADA = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
let contador = 0;

export function novoId(): string {
  contador += 1;
  return `${RODADA}-${contador}`;
}

export function emailUnico(): string {
  return `e2e-${novoId()}@example.test`;
}

export async function comBanco<T>(fn: (c: Client) => Promise<T>): Promise<T> {
  const c = new Client({ connectionString: DB_URL });
  await c.connect();
  try {
    return await fn(c);
  } finally {
    await c.end();
  }
}

export async function lerLinkDoEmail(email: string): Promise<string> {
  for (let i = 0; i < 40; i++) {
    const busca = await fetch(`${MAILPIT}/search?query=${encodeURIComponent(`to:${email}`)}`);
    const { messages } = (await busca.json()) as { messages: { ID: string }[] };
    if (messages.length > 0) {
      const msg = (await (await fetch(`${MAILPIT}/message/${messages[0].ID}`)).json()) as { Text: string };
      const link = msg.Text.match(/https?:\/\/[^\s)]+/)?.[0];
      if (link) return link;
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Nenhum e-mail com link para ${email}`);
}

/** O link só vale depois do botão: antivírus e prévia de e-mail abrem o endereço, mas não tocam em "Continuar". */
export async function abrirLinkDoEmail(page: Page, email: string): Promise<void> {
  const link = await lerLinkDoEmail(email);
  expect((await fetch(link)).status).toBe(200);
  await page.goto(link);
  await page.getByRole("button", { name: "Continuar" }).click();
}

/** Assuntos dos e-mails recebidos por um endereço (mais novo primeiro), esperando até aparecer algum. */
export async function lerAssuntosDoEmail(email: string, esperado: string): Promise<string[]> {
  let assuntos: string[] = [];
  for (let i = 0; i < 40; i++) {
    const busca = await fetch(`${MAILPIT}/search?query=${encodeURIComponent(`to:${email}`)}`);
    const { messages } = (await busca.json()) as { messages: { Subject: string }[] };
    assuntos = messages.map((m) => m.Subject);
    if (assuntos.includes(esperado)) return assuntos;
    await new Promise((r) => setTimeout(r, 250));
  }
  return assuntos;
}

export async function promoverAdmin(email: string): Promise<void> {
  await comBanco((c) => c.query("insert into public.admins (user_id) select id from auth.users where email = $1", [email]));
}

/** Remove as lojas e os usuários criados por esta execução (o banco recusa apagar conta que tem loja). */
export async function limpar(): Promise<void> {
  const emails = [`e2e-${RODADA}-%@example.test`];
  await comBanco(async (c) => {
    await c.query("delete from public.lojas where dono_id in (select id from auth.users where email like $1)", emails);
    await c.query("delete from auth.users where email like $1", emails);
  });
}

/** Para `page.evaluate`: verdadeiro se a página não rola na horizontal. */
export const SEM_ROLAGEM = () => document.documentElement.scrollWidth <= document.documentElement.clientWidth;

export function codigoTotp(segredo: string): string {
  return new TOTP({ secret: Secret.fromBase32(segredo), digits: 6, period: 30 }).generate();
}

export async function cadastrarEConfirmar(page: Page, email: string, senha: string): Promise<void> {
  await page.goto("/cadastro");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha").fill(senha);
  await page.getByRole("button", { name: "Criar conta" }).click();
  await expect(page.getByRole("status")).toContainText("Enviamos um link de confirmação");
  await abrirLinkDoEmail(page, email);
  await expect(page).toHaveURL(/\/painel$/);
}

export async function entrar(page: Page, email: string, senha: string): Promise<void> {
  await page.goto("/entrar");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha").fill(senha);
  await page.getByRole("button", { name: "Entrar" }).click();
}

export async function criarLoja(page: Page, nome: string, slug: string): Promise<void> {
  await expect(page.getByRole("heading", { name: "Minha loja" })).toBeVisible();
  await page.getByLabel("Nome da loja").fill(nome);
  await page.getByLabel("Endereço da loja").fill(slug);
  await page.getByLabel("WhatsApp").fill("(11) 98888-7777");
  await page.getByRole("button", { name: "Criar loja" }).click();
  // Loja recém-criada está pendente: /painel leva à tela da loja, com a situação.
  await expect(page).toHaveURL(/\/painel\/loja$/);
  await expect(page.getByText("Em análise")).toBeVisible();
}
