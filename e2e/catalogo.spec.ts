import { expect, test, type Browser, type Page } from "@playwright/test";
import path from "node:path";
import { SEM_ROLAGEM, SENHA, cadastrarEConfirmar, comBanco, criarLoja, emailUnico, entrar, limpar, novoId } from "./apoio";
import { removerLoja, semearLoja, type LojaSemeada } from "./semear-loja";

test.afterAll(limpar);

type Variante = { tamanho: string; status: string; quantidade: number | null };

// Lê a view pública como anônimo (papel anon do Postgres), sem precisar da chave da API.
async function variantesPublicas(produtoId: string): Promise<Variante[]> {
  return comBanco(async (c) => {
    await c.query("begin");
    try {
      await c.query("set local role anon");
      const r = await c.query<Variante>(
        "select tamanho, status, quantidade from public.vitrine_variantes where produto_id = $1 order by ordem",
        [produtoId],
      );
      return r.rows;
    } finally {
      await c.query("rollback");
    }
  });
}

async function objetosDoProduto(prefixo: string) {
  return comBanco(async (c) =>
    (await c.query<{ name: string; mimetype: string; tamanho: string }>(
      "select name, metadata->>'mimetype' as mimetype, metadata->>'size' as tamanho from storage.objects where bucket_id = 'fotos' and name like $1",
      [`${prefixo}%`],
    )).rows);
}

// Gera, no navegador, uma imagem de pouco detalhe com o tamanho pedido (JPEG por padrão).
async function imagemSintetica(page: Page, largura: number, altura: number, tipo = "image/jpeg"): Promise<Buffer> {
  const base64 = await page.evaluate(async ({ largura, altura, tipo }) => {
    const canvas = document.createElement("canvas");
    canvas.width = largura;
    canvas.height = altura;
    const ctx = canvas.getContext("2d")!;
    const g = ctx.createLinearGradient(0, 0, largura, altura);
    g.addColorStop(0, "#202020");
    g.addColorStop(1, "#d08060");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, largura, altura);
    const blob: Blob = await new Promise((ok) => canvas.toBlob((b) => ok(b!), tipo, 0.9));
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let s = "";
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(s);
  }, { largura, altura, tipo });
  return Buffer.from(base64, "base64");
}

// Dimensões de um WebP lidas do cabeçalho (VP8, VP8L ou VP8X).
function dimensoesWebp(b: Buffer): { largura: number; altura: number } {
  const tipo = b.toString("ascii", 12, 16);
  if (tipo === "VP8 ") return { largura: b.readUInt16LE(26) & 0x3fff, altura: b.readUInt16LE(28) & 0x3fff };
  if (tipo === "VP8L") {
    const v = b.readUInt32LE(21);
    return { largura: (v & 0x3fff) + 1, altura: ((v >> 14) & 0x3fff) + 1 };
  }
  if (tipo === "VP8X") return { largura: b.readUIntLE(24, 3) + 1, altura: b.readUIntLE(27, 3) + 1 };
  throw new Error(`WebP desconhecido: ${tipo}`);
}

async function dimensoesNoStorage(nome: string) {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://127.0.0.1:54321";
  const r = await fetch(`${base}/storage/v1/object/public/fotos/${nome.split("/").map(encodeURIComponent).join("/")}`);
  return dimensoesWebp(Buffer.from(await r.arrayBuffer()));
}

test("lojista cadastra um produto completo, a vitrine mostra os status certos só após a loja aprovada, e apagar limpa o Storage", async ({ browser }) => {
  const id = novoId();
  const email = emailUnico();
  const slug = `e2e-${id}`;
  const page = await (await browser.newContext()).newPage();

  await cadastrarEConfirmar(page, email, SENHA);
  await criarLoja(page, `Loja E2E ${id}`, slug);
  const lojaId = (await comBanco((c) => c.query<{ id: string }>("select id from public.lojas where slug = $1", [slug]))).rows[0].id;

  // Categoria.
  await page.goto("/painel/categorias");
  await expect(page.getByText("Nenhuma categoria ainda")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Suas categorias" })).toHaveCount(0);
  await page.getByLabel("Nova categoria").fill("Vestidos");
  await page.getByRole("button", { name: "Criar categoria", exact: true }).click();
  await expect(page.getByLabel("Nome da categoria Vestidos")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Suas categorias" })).toBeVisible();
  await expect(page.getByText("Cada categoria com peças vira uma revista, nesta ordem.")).toBeVisible();

  // Produto.
  await page.goto("/painel/produtos/novo");
  await expect(page.getByLabel("Nome", { exact: true })).toHaveAttribute("placeholder", "Ex.: Conjunto alfaiataria short com regata");
  await expect(page.getByText("A assistente usa o nome e a descrição para achar a peça. Diga o que ela é por inteiro.", { exact: false })).toBeVisible();
  await page.getByLabel("Nome", { exact: true }).fill("Vestido Midi");
  await page.getByLabel("Preço", { exact: true }).fill("129,90");
  await page.getByRole("button", { name: "Criar produto" }).click();
  await expect(page).toHaveURL(/\/painel\/produtos\/[0-9a-f-]{36}$/);
  const produtoId = page.url().split("/").pop()!;

  // Topo do rascunho: voltar, situação, nome como título, preço com a revista e os dados recolhidos.
  await expect(page.getByRole("link", { name: "Produtos", exact: true }).and(page.locator("main a"))).toHaveAttribute("href", "/painel/produtos");
  await expect(page.getByTestId("status-produto")).toHaveText("Rascunho");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Vestido Midi");
  await expect(page.getByText("R$ 129,90 na revista Vestidos")).toBeVisible();
  // Rascunho sem tamanho e sem cor (Review Focus 4) abre e diz o que falta.
  await expect(page.getByText("Cadastre os tamanhos e ao menos uma cor para controlar o estoque.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Adicionar cor" })).toBeVisible();
  await expect(page.getByText("Para publicar, falta escolher os tamanhos e adicionar uma cor com foto.")).toBeVisible();
  const dadosDaPeca = page.getByRole("button", { name: /^Dados da peça/ });
  await expect(dadosDaPeca).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByLabel("Descrição")).toBeHidden();
  await dadosDaPeca.click();
  await expect(dadosDaPeca).toHaveAttribute("aria-expanded", "true");

  // Dicas nos campos que a assistente lê (edição e loja).
  const edicao = page.locator("form").filter({ has: page.getByLabel("Descrição") }); // a tela "novo" fica oculta na página
  await expect(page.getByLabel("Descrição")).toHaveAttribute("placeholder", "Ex.: Conjunto de short e regata em alfaiataria, com bolsos e cós alto. Tecido leve, ideal para o calor.");
  await expect(page.getByText("Conte o tecido, o caimento e as peças que vêm junto. É daqui que a assistente tira as respostas sobre a peça.", { exact: false })).toContainText("0/1000");
  await expect(edicao.getByLabel("Nome", { exact: true })).toHaveAttribute("placeholder", "Ex.: Conjunto alfaiataria short com regata");
  await expect(edicao.getByText("A assistente usa o nome e a descrição para achar a peça. Diga o que ela é por inteiro.", { exact: false })).toBeVisible();
  await page.goto("/painel/loja");
  await expect(page.getByLabel("Informações da loja")).toHaveAttribute("placeholder", "Ex.: Atendemos de segunda a sábado, das 7h às 16h. Rua Tal, 123, box 45, Brás. Pix ou cartão. Enviamos por transportadora.");
  await expect(page.getByText("A assistente responde sobre horário, endereço, pagamento e entrega só com o que estiver aqui.", { exact: false })).toBeVisible();
  await page.goto(`/painel/produtos/${produtoId}`);

  // Grade P M G GG: "Mudar" abre os dados e põe o foco na grade (E7).
  await page.getByRole("button", { name: "Mudar tamanhos" }).click();
  await expect(page.getByRole("button", { name: "P ao GG" })).toBeFocused();
  await page.getByRole("button", { name: "P ao GG" }).click();
  await page.getByRole("button", { name: "Salvar produto" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Dados da peça salvos." })).toBeVisible();

  // Cor: a nova já abre o cartão dela.
  await page.getByRole("button", { name: "Adicionar cor" }).click();
  await page.getByRole("form", { name: "Nova cor" }).getByLabel("Nome da cor").fill("Preto");
  await page.getByRole("button", { name: "Salvar cor" }).click();
  await expect(page.getByRole("button", { name: /^Preto/ })).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByText("0 de 5")).toBeVisible();
  await page.getByRole("button", { name: "Mudar nome ou amostra" }).click();
  await expect(page.getByLabel("Nome da cor")).toHaveValue("Preto");
  await page.getByLabel("Nome da cor").fill("Preta");
  await page.getByRole("button", { name: "Salvar cor" }).click();
  await expect(page.getByRole("button", { name: /^Preta/ })).toBeVisible();
  await page.getByLabel("Nome da cor").fill("Preto");
  await page.getByRole("button", { name: "Salvar cor" }).click();
  await expect(page.getByRole("button", { name: /^Preto/ })).toBeVisible();

  // Publicar sem foto é recusado (a regra vem do banco).
  await page.getByRole("button", { name: "Publicar na revista" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Para publicar, cadastre pelo menos uma cor com foto e um tamanho." })).toBeVisible();

  // Foto inválida (Review Focus 4): mensagem em pt-BR e nada no bucket.
  const entrada = page.locator("input[type=file]");
  await entrada.setInputFiles(path.join(__dirname, "fixtures", "nao-imagem.heic"));
  await expect(page.getByRole("alert").filter({ hasText: "Esse formato de foto não é suportado. Envie em JPG ou PNG." })).toBeVisible();
  expect(await objetosDoProduto(`${lojaId}/${produtoId}/`)).toHaveLength(0);

  // Foto grande (4000x3000): abre "Ajustar foto"; o padrão "Recortar" sai comprimida e em 4:5.
  const grande = await imagemSintetica(page, 4000, 3000);
  expect(grande.length).toBeGreaterThan(50_000);
  await entrada.setInputFiles({ name: "foto-grande.jpg", mimeType: "image/jpeg", buffer: grande });
  await expect(page.getByRole("heading", { name: "Ajustar foto" })).toBeVisible();
  await expect(page.getByRole("radio", { name: "Recortar" })).toBeChecked();
  await page.getByRole("button", { name: "Usar foto" }).click();
  await expect(page.getByText("Foto adicionada.")).toBeVisible();
  const objetos = await objetosDoProduto(`${lojaId}/${produtoId}/`);
  // Três objetos por foto (1200, 800 e 160), todos WebP, cada um menor que o anterior.
  expect(objetos).toHaveLength(3);
  expect(objetos.every((o) => o.mimetype === "image/webp")).toBe(true);
  const tamanho = (sufixo: string) => Number(objetos.find((o) => o.name.endsWith(sufixo))!.tamanho);
  const principal = Number(objetos.find((o) => !/-(800|160)\.webp$/.test(o.name))!.tamanho);
  expect(principal).toBeLessThan(1_000_000);
  expect(principal).toBeLessThan(grande.length);
  expect(tamanho("-800.webp")).toBeLessThan(principal);
  expect(tamanho("-160.webp")).toBeLessThan(tamanho("-800.webp"));

  // Foto quadrada: "Foto inteira" vira 4:5 com o fundo preenchido (960x1200, 640x800, 128x160).
  const nomesAntes = new Set(objetos.map((o) => o.name));
  await entrada.setInputFiles({ name: "quadrada.png", mimeType: "image/png", buffer: await imagemSintetica(page, 1000, 1000, "image/png") });
  await expect(page.getByRole("heading", { name: "Ajustar foto" })).toBeVisible();
  await page.getByRole("radio", { name: "Foto inteira" }).check();
  await page.getByRole("button", { name: "Usar foto" }).click();
  await expect(page.getByText("Foto adicionada.")).toBeVisible();
  const novos = (await objetosDoProduto(`${lojaId}/${produtoId}/`)).filter((o) => !nomesAntes.has(o.name));
  expect(novos).toHaveLength(3);
  const dim = async (re: RegExp) => dimensoesNoStorage(novos.find((o) => re.test(o.name))!.name);
  expect(await dim(/^(?!.*-(800|160)\.webp$)/)).toEqual({ largura: 960, altura: 1200 });
  expect(await dim(/-800\.webp$/)).toEqual({ largura: 640, altura: 800 });
  expect(await dim(/-160\.webp$/)).toEqual({ largura: 128, altura: 160 });

  // Foto já em 4:5: vai direto, sem a tela "Ajustar foto" (e sem ampliar).
  const antes4x5 = new Set((await objetosDoProduto(`${lojaId}/${produtoId}/`)).map((o) => o.name));
  await entrada.setInputFiles({ name: "retrato.png", mimeType: "image/png", buffer: await imagemSintetica(page, 800, 1000, "image/png") });
  await expect(page.getByText("Foto adicionada.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Ajustar foto" })).toHaveCount(0);
  const diretos = (await objetosDoProduto(`${lojaId}/${produtoId}/`)).filter((o) => !antes4x5.has(o.name));
  expect(diretos).toHaveLength(3);
  expect(await dimensoesNoStorage(diretos.find((o) => !/-(800|160)\.webp$/.test(o.name))!.name)).toEqual({ largura: 800, altura: 1000 });

  // Cancelar pula a foto: nada novo no Storage.
  await entrada.setInputFiles({ name: "pular.jpg", mimeType: "image/jpeg", buffer: await imagemSintetica(page, 1000, 1000) });
  await page.getByRole("button", { name: "Cancelar" }).click();
  await expect(page.getByRole("heading", { name: "Ajustar foto" })).toHaveCount(0);
  expect(await objetosDoProduto(`${lojaId}/${produtoId}/`)).toHaveLength(9);

  // Estoque P=3, M=10, G=0 com "Volta em breve".
  await page.getByLabel("Estoque Preto P", { exact: true }).fill("3");
  await page.getByLabel("Estoque Preto M", { exact: true }).fill("10");
  await page.getByLabel("Estoque Preto G", { exact: true }).fill("0");
  await page.getByRole("switch", { name: "Volta em breve Preto G", exact: true }).check();
  await page.getByRole("button", { name: "Salvar produto" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Estoque salvo." })).toBeVisible();

  // Conflito (Q7): M mudou para 9 por fora; salvar P e M grava P, recusa M e diz qual cor e tamanho mudou.
  await comBanco((c) => c.query("update public.variantes set estoque = 9 where cor_id in (select id from public.cores where produto_id = $1) and tamanho = 'M'", [produtoId]));
  await page.getByLabel("Estoque Preto P", { exact: true }).fill("5");
  await page.getByLabel("Estoque Preto M", { exact: true }).fill("11");
  await page.getByRole("button", { name: "Salvar produto" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Preto · M: o estoque mudou para 9. Confira e salve de novo. Os outros foram salvos." })).toBeVisible();
  await expect(page.getByLabel("Estoque Preto M", { exact: true })).toHaveValue("9");
  await page.getByLabel("Estoque Preto P", { exact: true }).fill("3");
  await page.getByLabel("Estoque Preto M", { exact: true }).fill("10");
  await page.getByRole("button", { name: "Salvar produto" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Estoque salvo." })).toBeVisible();

  // Publicar.
  await page.getByRole("button", { name: "Publicar na revista" }).click();
  await expect(page.getByTestId("status-produto")).toHaveText("Publicado");
  await page.getByRole("button", { name: "Tirar da revista" }).click();
  await expect(page.getByTestId("status-produto")).toHaveText("Rascunho");
  await page.getByRole("button", { name: "Publicar na revista" }).click();
  await expect(page.getByTestId("status-produto")).toHaveText("Publicado");

  // Loja ainda pendente: o público não vê nada.
  expect(await variantesPublicas(produtoId)).toEqual([]);

  // Aprovada (o fluxo da admin já tem E2E próprio): aparecem os status, e só quantidade de 1 a 4.
  await comBanco((c) => c.query("update public.lojas set status = 'aprovada' where id = $1", [lojaId]));
  const por = Object.fromEntries((await variantesPublicas(produtoId)).map((x) => [x.tamanho, x]));
  expect(por.P).toMatchObject({ status: "ultimas", quantidade: 3 });
  expect(por.M).toMatchObject({ status: "disponivel", quantidade: null });
  expect(por.G).toMatchObject({ status: "volta_em_breve", quantidade: null });

  // Produtos com estoque resumido e "Para repor" (a aba Estoque saiu), no celular. Aqui: P=3, M=10, G=0 com volta, GG=0.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/painel/produtos");
  const abas = page.getByRole("navigation", { name: "Produtos" });
  await expect(abas.getByRole("link")).toHaveText(["Produtos", "Categorias"]);
  await expect(page.getByRole("list", { name: "Resumo" }).getByRole("listitem")).toHaveText(["1 produto", "1 tamanho acabando", "2 tamanhos esgotados"]);

  // Cada produto: foto, nome, preço e pílula; uma linha por cor com amostra, peças e selos.
  const produto = page.getByRole("listitem").filter({ has: page.getByRole("link", { name: /Vestido Midi/ }) }).filter({ hasText: "R$ 129,90" });
  await expect(produto.locator("img")).toHaveCount(1);
  await expect(produto).toContainText("Publicado");
  const linhaCor = produto.getByRole("listitem").filter({ hasText: "Preto" });
  await expect(linhaCor).toContainText("13 peças");
  for (const selo of ["1 acabando", "1 esgotado", "1 volta em breve"]) await expect(linhaCor).toContainText(selo);

  // Para repor: uma linha por tamanho de 1 a 4 peças (aqui só o P, com 3) e o resumo dos esgotados.
  const repor = page.getByRole("region", { name: "Para repor" });
  await expect(repor.getByRole("listitem").filter({ hasText: "Preto, P" })).toHaveCount(1);
  await expect(repor.getByRole("listitem").filter({ hasText: "Vestido Midi" })).toHaveCount(1);
  await expect(repor).toContainText('2 tamanhos esgotados, 1 marcado "Volta em breve"');
  await expect(repor.locator("img")).toHaveAttribute("src", /-160\.[a-z]+$/);

  // Pôr uma peça: 3 vira 4, aparecem "Era 3" e "Salvar"; salvar mostra "Salvo" e o banco reflete.
  const campo = page.getByLabel("Estoque Vestido Midi Preto P", { exact: true });
  await expect(campo).toHaveValue("3");
  await expect(repor.getByRole("button", { name: "Salvar", exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Pôr uma peça em Preto P" }).click();
  await expect(campo).toHaveValue("4");
  await expect(repor.getByText("Era 3")).toBeVisible();
  await repor.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(repor.getByRole("status").filter({ hasText: "Salvo" })).toBeVisible();
  const lerP = async () =>
    (await comBanco((c) =>
      c.query<{ estoque: number }>("select v.estoque from public.variantes v join public.cores c on c.id = v.cor_id where c.produto_id = $1 and v.tamanho = 'P'", [produtoId]))).rows[0].estoque;
  expect(await lerP()).toBe(4);
  // Espera o refresh do salvar assentar: uma linha sem edição pendente acompanha o valor novo do servidor, e o 9 abaixo seria lido por ele.
  await page.waitForLoadState("networkidle");

  // Estoque esperado (Q7, Review Focus 3): a tela viu 4, o banco mudou para 9 por outro lado (outra aba);
  // salvar recusa, não sobrescreve e o banco mantém 9. Depois de conferir, salvar de novo passa.
  await comBanco((c) => c.query("update public.variantes set estoque = 9 where cor_id in (select id from public.cores where produto_id = $1) and tamanho = 'P'", [produtoId]));
  await page.getByRole("button", { name: "Tirar uma peça de Preto P" }).click();
  await expect(campo).toHaveValue("3");
  await repor.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(repor.getByRole("alert").filter({ hasText: "O estoque mudou para 9. Confira e salve de novo." })).toBeVisible();
  await expect(repor.getByText("Era 9")).toBeVisible(); // "Era N" mostra o valor atual do servidor
  expect(await lerP()).toBe(9);
  await repor.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(repor.getByRole("status").filter({ hasText: "Salvo" })).toBeVisible();
  expect(await lerP()).toBe(3);

  // O "−" para em 0 (sem salvar).
  for (let i = 0; i < 3; i++) await page.getByRole("button", { name: "Tirar uma peça de Preto P" }).click();
  await expect(campo).toHaveValue("0");
  await expect(page.getByRole("button", { name: "Tirar uma peça de Preto P" })).toBeDisabled();

  // Valor fora de 1 a 4: a linha sai de "Para repor" depois do salvar, mas a confirmação continua visível no bloco.
  await campo.fill("12345");
  await expect(campo).toHaveValue("12345"); // cabe 5 dígitos
  await campo.fill("9");
  await repor.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Preto P: 9 peças. Salvo." })).toBeVisible();
  await expect(repor.getByRole("listitem").filter({ hasText: "Preto, P" })).toHaveCount(0);
  await expect(page.getByRole("status").filter({ hasText: "Preto P: 9 peças. Salvo." })).toBeVisible();
  expect(await lerP()).toBe(9);

  // Rascunho sem tamanhos e sem foto (Review Focus 4): a lista diz o que falta, e muda conforme ela completa.
  await page.goto("/painel/produtos/novo");
  await page.getByLabel("Nome", { exact: true }).fill("Calça Rascunho");
  await page.getByLabel("Preço", { exact: true }).fill("89,90");
  await page.getByRole("button", { name: "Criar produto" }).click();
  await expect(page).toHaveURL(/\/painel\/produtos\/[0-9a-f-]{36}$/);
  const rascunhoId = page.url().split("/").pop()!;
  await page.goto("/painel/produtos");
  const rascunho = page.getByRole("listitem").filter({ has: page.getByRole("link", { name: /Calça Rascunho/ }) });
  await expect(rascunho).toContainText("Rascunho");
  await expect(rascunho).toContainText("Para publicar, falta escolher os tamanhos e adicionar uma cor com foto.");
  await page.goto(`/painel/produtos/${rascunhoId}`);
  await page.getByRole("button", { name: "Mudar tamanhos" }).click();
  await page.getByRole("button", { name: "P ao GG" }).click();
  await page.getByRole("button", { name: "Salvar produto" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Dados da peça salvos." })).toBeVisible();
  await page.goto("/painel/produtos");
  await expect(rascunho).toContainText("Para publicar, falta adicionar uma cor com foto.");
  await expect(page.getByRole("list", { name: "Resumo" }).getByRole("listitem").first()).toHaveText("2 produtos");

  // Busca no navegador: "midi" deixa só o Vestido Midi.
  await page.getByLabel("Buscar produto").fill("midi");
  await expect(page.getByRole("link", { name: /Vestido Midi/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Calça Rascunho/ })).toHaveCount(0);
  await page.getByLabel("Buscar produto").fill("");
  await expect(page.getByRole("link", { name: /Calça Rascunho/ })).toBeVisible();

  // Mudar ordem: liga as setas; reordenar funciona como antes.
  const vestido = page.getByRole("link", { name: /Vestido Midi/ });
  const calca = page.getByRole("link", { name: /Calça Rascunho/ });
  const vestidoAcima = async () => (await vestido.boundingBox())!.y < (await calca.boundingBox())!.y;
  await expect(page.getByRole("button", { name: /^(Subir|Descer) / })).toHaveCount(0);
  const mudarOrdem = page.getByRole("button", { name: "Mudar ordem" });
  await expect(mudarOrdem).toHaveAttribute("aria-pressed", "false");
  await mudarOrdem.click();
  await expect(mudarOrdem).toHaveAttribute("aria-pressed", "true");
  // Com busca, a lista está incompleta: sem "Mudar ordem" nem setas, que trocariam o produto com um escondido.
  await page.getByLabel("Buscar produto").fill("midi");
  await expect(calca).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^(Subir|Descer) / })).toHaveCount(0);
  await expect(mudarOrdem).toHaveCount(0);
  await page.getByLabel("Buscar produto").fill("");
  await expect(mudarOrdem).toHaveAttribute("aria-pressed", "true");
  expect(await vestidoAcima()).toBe(true);
  await page.getByRole("button", { name: "Descer Vestido Midi" }).click();
  await expect.poll(vestidoAcima).toBe(false);
  await mudarOrdem.click();
  await expect(page.getByRole("button", { name: /^(Subir|Descer) / })).toHaveCount(0);

  // A aba Estoque saiu: o endereço antigo leva a Produtos.
  await page.goto("/painel/estoque");
  await expect(page).toHaveURL(/\/painel\/produtos$/);

  // Apagar o produto (Review Focus 5): nenhum arquivo órfão no bucket.
  await page.goto(`/painel/produtos/${produtoId}`);
  await page.getByRole("button", { name: "Apagar produto" }).click();
  await page.getByRole("button", { name: "Sim, apagar" }).click();
  await expect(page).toHaveURL(/\/painel\/produtos$/);
  expect(await objetosDoProduto(`${lojaId}/${produtoId}/`)).toHaveLength(0);
  expect(await variantesPublicas(produtoId)).toEqual([]);
});

test("código do modelo: salva em maiúsculas e recusa repetido", async ({ browser }) => {
  const id = novoId();
  const slug = `e2e-${id}`;
  const page = await (await browser.newContext()).newPage();

  await cadastrarEConfirmar(page, emailUnico(), SENHA);
  await criarLoja(page, `Loja E2E ${id}`, slug);
  const lojaId = (await comBanco((c) => c.query<{ id: string }>("select id from public.lojas where slug = $1", [slug]))).rows[0].id;
  await page.goto("/painel/categorias");
  await page.getByLabel("Nova categoria").fill("Conjuntos");
  await page.getByRole("button", { name: "Criar categoria", exact: true }).click();
  await expect(page.getByLabel("Nome da categoria Conjuntos")).toBeVisible();

  async function novoProduto(nome: string): Promise<string> {
    await page.goto("/painel/produtos/novo");
    await page.getByLabel("Nome", { exact: true }).fill(nome);
    await page.getByLabel("Preço", { exact: true }).fill("99,90");
    await page.getByRole("button", { name: "Criar produto" }).click();
    await expect(page).toHaveURL(/\/painel\/produtos\/[0-9a-f-]{36}$/);
    return page.url();
  }
  const campo = () => page.getByLabel("Código do modelo (opcional)");
  const salvar = () => page.getByRole("button", { name: "Salvar produto" }).click();
  const abrirDados = () => page.getByRole("button", { name: /^Dados da peça/ }).click();

  await novoProduto("Conjunto Um");
  await abrirDados();
  await campo().fill("conj163");
  await salvar();
  await expect(page.getByRole("status").filter({ hasText: "Dados da peça salvos." })).toBeVisible();
  await page.reload();
  await expect(campo()).toHaveValue("CONJ163");

  await novoProduto("Conjunto Dois");
  await abrirDados();
  await campo().fill("CONJ163");
  await salvar();
  await expect(page.getByRole("alert").filter({ hasText: "Já existe um produto com o código CONJ163." })).toBeVisible();

  // O código nunca sai na revista pública nem em views públicas.
  await comBanco((c) => c.query("update public.lojas set status = 'aprovada' where id = $1", [lojaId]));
  const visitante = await (await browser.newContext()).newPage();
  await visitante.goto(`/${slug}`);
  await expect(visitante.locator("body")).not.toContainText("CONJ163");
  const colunas = await comBanco((c) =>
    c.query("select 1 from information_schema.columns where table_schema = 'public' and table_name like 'vitrine\_%' and column_name = 'codigo'"));
  expect(colunas.rowCount).toBe(0);
});

test("Para repor mostra 5 tamanhos e abre a lista inteira sem perder o número digitado", async ({ browser }) => {
  test.setTimeout(180_000);
  const id = novoId();
  const loja = await semearLoja({ email: `e2e-${id}@example.test`, slug: `e2e-${id}`, nome: `Moda Repor ${id}`, senha: SENHA });
  try {
    const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
    await entrar(page, loja.email, loja.senha);
    await expect(page).toHaveURL(/\/painel/);
    await page.goto("/painel/produtos");
    const repor = page.getByRole("region", { name: "Para repor" });
    const campos = repor.getByRole("textbox");
    const ver = repor.getByRole("button", { name: /^Ver os \d+ tamanhos$/ });
    await expect(campos).toHaveCount(5);
    await expect(ver).toHaveAttribute("aria-expanded", "false");

    // Digita (sem salvar) numa linha visível; abrir a lista inteira mostra mais linhas e conserva o número.
    await campos.first().fill("3");
    await campos.first().fill("2");
    const primeiro = await campos.first().getAttribute("aria-label");
    await ver.click();
    const menos = repor.getByRole("button", { name: "Mostrar menos" });
    await expect(menos).toHaveAttribute("aria-expanded", "true");
    expect(await campos.count()).toBeGreaterThan(5);
    const sexto = campos.nth(5);
    await sexto.fill("4");
    const rotuloSexto = await sexto.getAttribute("aria-label");

    // Fechar e abrir de novo: nada digitado se perde, nas linhas visíveis nem nas que ficaram escondidas.
    await menos.click();
    await expect(campos).toHaveCount(5);
    await expect(repor.getByRole("button", { name: /^Ver os \d+ tamanhos$/ })).toHaveAttribute("aria-expanded", "false");
    await expect(page.getByLabel(primeiro!, { exact: true })).toHaveValue("2");
    await repor.getByRole("button", { name: /^Ver os \d+ tamanhos$/ }).click();
    await expect(page.getByLabel(rotuloSexto!, { exact: true })).toHaveValue("4");
    await expect(page.getByLabel(primeiro!, { exact: true })).toHaveValue("2");

    // Com a lista inteira aberta, nada rola na horizontal em 360px.
    await page.setViewportSize({ width: 360, height: 740 });
    expect(await page.evaluate(SEM_ROLAGEM)).toBe(true);
  } finally {
    await removerLoja(loja.email, loja.senha);
  }
});

test.describe("formulário do produto, um cartão por cor", () => {
  let loja: LojaSemeada;
  let id: string;
  const campo = (p: Page, cor: string, t: string) => p.getByLabel(`Estoque ${cor} ${t}`, { exact: true });
  const cartao = (p: Page, cor: string) => p.getByRole("button", { name: new RegExp(`^${cor}`) });
  const salvar = (p: Page) => p.getByRole("button", { name: "Salvar produto" }).click();
  const status = (p: Page, texto: string) => p.getByRole("status").filter({ hasText: texto });
  const alerta = (p: Page, texto: string) => p.getByRole("alert").filter({ hasText: texto });
  const noBanco = (cor: string, t: string) => comBanco(async (c) =>
    (await c.query<{ estoque: number }>("select v.estoque from public.variantes v join public.cores c on c.id = v.cor_id where c.produto_id = $1 and c.nome = $2 and v.tamanho = $3", [id, cor, t])).rows[0]?.estoque);
  const nomeNoBanco = () => comBanco(async (c) => (await c.query<{ nome: string }>("select nome from public.produtos where id = $1", [id])).rows[0].nome);

  // Vestido Aurora: Preto P=2, M=30, G=0 com volta, GG=0; Rosa P=8, M=8, G=3, GG=0.
  async function abrir(browser: Browser): Promise<Page> {
    const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
    await entrar(page, loja.email, loja.senha);
    await expect(page).toHaveURL(/\/painel/);
    await page.goto(`/painel/produtos/${id}`);
    await expect(campo(page, "Preto", "P")).toHaveValue("2");
    return page;
  }

  test.beforeEach(async () => {
    const n = novoId();
    loja = await semearLoja({ email: `e2e-${n}@example.test`, slug: `e2e-${n}`, nome: `Moda Cartão ${n}`, senha: SENHA, minima: true });
    id = loja.produtos.find((p) => p.nome === "Vestido Aurora")!.id;
  });
  test.afterEach(() => removerLoja(loja.email, loja.senha));

  test("um cartão aberto por vez, prévia do status e números de todos os cartões salvos juntos", async ({ browser }) => {
    const page = await abrir(browser);
    await expect(cartao(page, "Preto")).toHaveAttribute("aria-expanded", "true");
    await expect(cartao(page, "Rosa")).toHaveAttribute("aria-expanded", "false");
    await expect(cartao(page, "Rosa")).toContainText("19 peças, 1 acabando, 1 esgotado");
    await expect(campo(page, "Rosa", "M")).toBeHidden();
    await expect(page.getByText("32 peças nesta cor")).toBeVisible();
    await expect(page.getByText("Capa", { exact: true }).filter({ visible: true })).toHaveCount(1);

    // Prévia do que a cliente vê; o interruptor só existe com 0 peças.
    const linha = (t: string) => page.getByRole("listitem").filter({ has: campo(page, "Preto", t) }).last(); // a do tamanho, dentro da do cartão
    await expect(linha("P")).toContainText("Últimas 2 unidades");
    await expect(linha("M")).toContainText("Disponível");
    await expect(page.getByRole("switch", { name: "Volta em breve Preto G", exact: true })).toBeChecked();
    await expect(page.getByRole("switch", { name: "Volta em breve Preto P", exact: true })).toHaveCount(0);

    await salvar(page);
    await expect(status(page, "Nenhuma alteração para salvar.")).toBeVisible();

    // Review Focus 5: trocar de cartão conserva o digitado, e o salvar grava os de todos os cartões.
    await campo(page, "Preto", "P").fill("7");
    await expect(linha("P")).toContainText("Disponível");
    await cartao(page, "Rosa").click();
    await expect(cartao(page, "Rosa")).toHaveAttribute("aria-expanded", "true");
    await expect(cartao(page, "Preto")).toHaveAttribute("aria-expanded", "false");
    await expect(campo(page, "Preto", "P")).toBeHidden();
    await campo(page, "Rosa", "M").fill("3");
    await cartao(page, "Preto").click();
    await expect(campo(page, "Preto", "P")).toHaveValue("7");
    await salvar(page);
    await expect(status(page, "Estoque salvo.")).toBeVisible();
    await page.reload();
    await expect(campo(page, "Preto", "P")).toHaveValue("7");
    await cartao(page, "Rosa").click();
    await expect(campo(page, "Rosa", "M")).toHaveValue("3");

    // Mais e menos de volta ao valor do banco não é mudança, e o "Volta em breve" não se perde.
    await cartao(page, "Preto").click();
    await page.getByRole("button", { name: "Pôr uma peça em Preto G", exact: true }).click();
    await page.getByRole("button", { name: "Tirar uma peça de Preto G", exact: true }).click();
    await expect(page.getByRole("switch", { name: "Volta em breve Preto G", exact: true })).toBeChecked();
    await salvar(page);
    await expect(status(page, "Nenhuma alteração para salvar.")).toBeVisible();

    // A barra fica acima das abas de baixo e não cobre o fim da página.
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    const barra = (await page.getByRole("button", { name: "Salvar produto" }).boundingBox())!;
    const abas = (await page.getByRole("navigation", { name: "Painel" }).boundingBox())!;
    const apagar = (await page.getByRole("button", { name: "Apagar produto" }).boundingBox())!;
    expect(barra.y + barra.height).toBeLessThanOrEqual(abas.y);
    expect(apagar.y + apagar.height).toBeLessThanOrEqual(barra.y);
    await page.context().close();
  });

  test("dados e estoque salvam juntos; dados recusados não impedem o estoque nem são anunciados como salvos", async ({ browser }) => {
    const page = await abrir(browser);
    const nome = page.getByLabel("Nome", { exact: true });
    await page.getByRole("button", { name: /^Dados da peça/ }).click();
    await nome.fill("Vestido Aurora Longo");
    await campo(page, "Preto", "P").fill("7");
    await salvar(page);
    await expect(status(page, "Estoque salvo. Dados da peça salvos.")).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Vestido Aurora Longo");
    await expect(campo(page, "Preto", "P")).toHaveValue("7");
    expect([await nomeNoBanco(), await noBanco("Preto", "P")]).toEqual(["Vestido Aurora Longo", 7]);

    // Só os dados (E6): o estoque não entra na mensagem.
    await nome.fill("Vestido Aurora");
    await salvar(page);
    await expect(status(page, "Dados da peça salvos.")).toHaveText("Dados da peça salvos.");
    expect(await nomeNoBanco()).toBe("Vestido Aurora");

    // Nome recusado: o estoque salva, a recusa fica visível e o que falhou não é dito como salvo.
    await nome.fill("V");
    await campo(page, "Preto", "P").fill("9");
    await page.getByRole("button", { name: /^Dados da peça/ }).click(); // recolhidos: a recusa tem que aparecer mesmo assim
    await salvar(page);
    await expect(alerta(page, "Os dados da peça não foram salvos. O nome precisa ter de 2 a 80 caracteres.")).toBeVisible();
    await expect(status(page, "Estoque salvo.")).toHaveText("Estoque salvo.");
    await expect(nome).toBeVisible();
    await expect(nome).toHaveValue("V");
    expect([await nomeNoBanco(), await noBanco("Preto", "P")]).toEqual(["Vestido Aurora", 9]);

    // Corrigido, o próximo salvar grava os dados.
    await nome.fill("Vestido Aurora Curto");
    await nome.press("Enter");
    await expect(status(page, "Dados da peça salvos.")).toBeVisible();
    await expect(alerta(page, "não foram salvos")).toHaveCount(0);
    expect(await nomeNoBanco()).toBe("Vestido Aurora Curto");
    await page.context().close();
  });

  test("o formulário não rola na horizontal em 360px, com os dados e cada cor abertos", async ({ browser }) => {
    const page = await abrir(browser);
    await page.setViewportSize({ width: 360, height: 740 });
    await page.getByRole("button", { name: /^Dados da peça/ }).click();
    await expect(page.getByLabel("Nome", { exact: true })).toBeVisible();
    expect(await page.evaluate(SEM_ROLAGEM), "com Preto aberto").toBe(true);
    await cartao(page, "Rosa").click();
    await expect(campo(page, "Rosa", "P")).toBeVisible();
    expect(await page.evaluate(SEM_ROLAGEM), "com Rosa aberto").toBe(true);
    await page.context().close();
  });

  test("estoque recusado com os dados salvos: a recusa diz que é do estoque", async ({ browser }) => {
    const page = await abrir(browser);
    await page.getByRole("button", { name: /^Dados da peça/ }).click();
    await page.getByLabel("Nome", { exact: true }).fill("Vestido Aurora Longo");
    await campo(page, "Preto", "P").fill("7");
    await comBanco((c) => c.query("delete from public.variantes where tamanho = 'P' and cor_id in (select id from public.cores where produto_id = $1 and nome = 'Preto')", [id]));
    await salvar(page);
    await expect(status(page, "Dados da peça salvos.")).toHaveText("Dados da peça salvos.");
    await expect(alerta(page, "A grade mudou.")).toHaveText("O estoque não foi salvo. A grade mudou. Atualize a página.");
    await page.context().close();
  });

  test("nome ou amostra da cor sem salvar: Salvar produto avisa, abre o cartão e não perde o digitado", async ({ browser }) => {
    const page = await abrir(browser);
    const rosa = loja.produtos[0].cores.find((c) => c.nome === "Rosa")!.id;
    const campos = page.locator(`#nome-${rosa}`);
    const nome = campos.getByLabel("Nome da cor");
    const aviso = alerta(page, "Falta tocar em Salvar cor em Rosa.");
    const corNoBanco = () => comBanco(async (c) => (await c.query<{ nome: string; hex: string }>("select nome, hex from public.cores where id = $1", [rosa])).rows[0]);
    const original = await corNoBanco();

    // Só a cor mudou, e o cartão dela está fechado.
    await cartao(page, "Rosa").click();
    await page.locator(`[aria-controls="nome-${rosa}"]`).click();
    await nome.fill("Rosa Chá");
    await cartao(page, "Preto").click();
    await expect(nome).toBeHidden();
    await salvar(page);
    await expect(aviso).toBeVisible();
    await expect(status(page, "Nenhuma alteração")).toHaveCount(0);
    await expect(cartao(page, "Rosa")).toHaveAttribute("aria-expanded", "true");
    await expect(nome).toHaveValue("Rosa Chá");
    await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished))); // fim da abertura
    await expect(nome).toBeInViewport({ ratio: 1 });
    const salvarCor = campos.getByRole("button", { name: "Salvar cor" });
    const barra = page.getByRole("button", { name: "Salvar produto" }).locator("../..");
    await expect.poll(async () => {
      const [b, f] = [(await salvarCor.boundingBox())!, (await barra.boundingBox())!];
      return b.y + b.height <= f.y;
    }).toBe(true);
    expect(await corNoBanco()).toEqual(original);

    // O resto salva normalmente, junto com o aviso.
    await cartao(page, "Preto").click();
    await campo(page, "Preto", "P").fill("7");
    await salvar(page);
    await expect(status(page, "Estoque salvo.")).toHaveText("Estoque salvo.");
    await expect(aviso).toBeVisible();
    await expect(nome).toHaveValue("Rosa Chá");
    expect(await noBanco("Preto", "P")).toBe(7);

    // De volta ao valor original, deixa de valer.
    await nome.fill("Rosa");
    await expect(aviso).toHaveCount(0);
    await salvar(page);
    await expect(status(page, "Nenhuma alteração para salvar.")).toBeVisible();

    // A amostra também conta; "Salvar cor" grava e encerra o aviso.
    await campos.getByLabel("Amostra").fill("#112233");
    await salvar(page);
    await expect(aviso).toBeVisible();
    await salvarCor.click();
    await expect(status(page, "Cor salva.")).toBeVisible();
    await expect(aviso).toHaveCount(0);
    expect(await corNoBanco()).toEqual({ nome: "Rosa", hex: "#112233" });
    await salvar(page);
    await expect(status(page, "Nenhuma alteração para salvar.")).toBeVisible();
    await page.context().close();
  });

  test("tirar tamanho com estoque pede confirmação, e o estoque digitado junto não se perde", async ({ browser }) => {
    const page = await abrir(browser);
    await campo(page, "Preto", "P").fill("6");
    await campo(page, "Preto", "GG").fill("4"); // GG também vai sair: o aviso conta com as peças recém-digitadas
    await page.getByRole("button", { name: "Mudar tamanhos" }).click();
    const grade = page.getByRole("group", { name: "Tamanhos" });
    const tamanho = (t: string) => grade.getByRole("button", { name: t, exact: true });
    await tamanho("G").click();
    await tamanho("GG").click();
    await salvar(page);
    const aviso = alerta(page, "Os tamanhos G, GG sairão e o estoque deles será perdido.");
    await expect(aviso).toBeVisible();
    await expect(status(page, "Estoque salvo.")).toHaveText("Estoque salvo.");
    expect([await noBanco("Preto", "P"), await noBanco("Preto", "GG")]).toEqual([6, 4]);

    // Mudar a grade descarta o aviso; voltar a pedir a mesma coisa avisa de novo.
    await tamanho("G").click();
    await expect(aviso).toHaveCount(0);
    await tamanho("G").click();
    await salvar(page);
    await expect(aviso).toBeVisible();
    await page.getByRole("button", { name: "Confirmar", exact: true }).click();
    await expect(status(page, "Dados da peça salvos.")).toBeVisible();
    await expect(campo(page, "Preto", "GG")).toHaveCount(0);
    await expect(campo(page, "Preto", "P")).toHaveValue("6");
    expect(await noBanco("Preto", "GG")).toBeUndefined();
    await page.context().close();
  });

  test("Mudar tamanhos leva à grade, à vista e acima da barra; com os dados abertos a linha some, porque a grade já está ali", async ({ browser }) => {
    const page = await abrir(browser);
    const mudar = page.getByRole("button", { name: "Mudar tamanhos" });
    const grade = page.getByRole("group", { name: "Tamanhos" });
    const barra = page.getByRole("button", { name: "Salvar produto" }).locator("../..");
    async function conferirGrade() {
      await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished))); // fim da abertura
      await expect(grade).toBeInViewport({ ratio: 1 });
      await expect(page.getByRole("button", { name: "P ao GG" })).toBeFocused();
      const [g, b] = [(await grade.boundingBox())!, (await barra.boundingBox())!];
      expect(g.y + g.height).toBeLessThanOrEqual(b.y);
    }
    await mudar.click();
    await conferirGrade();
    await expect(mudar).toHaveCount(0);
    await page.context().close();
  });

  test("tamanhos por botão: marca, desmarca e adiciona com um toque, e a tela diz o que falta salvar", async ({ browser }) => {
    await comBanco((c) => c.query("update public.produtos set status = 'rascunho', tamanhos = '{}' where id = $1", [id]));
    const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage();
    await entrar(page, loja.email, loja.senha);
    await expect(page).toHaveURL(/\/painel/);
    await page.goto(`/painel/produtos/${id}`);
    await page.waitForLoadState("networkidle");
    const grade = page.getByRole("group", { name: "Tamanhos" });
    const tamanho = (t: string) => grade.getByRole("button", { name: t, exact: true });
    const falta = page.getByText("Falta salvar", { exact: true });
    const noBancoTamanhos = () => comBanco(async (c) => (await c.query<{ tamanhos: string[] }>("select tamanhos from public.produtos where id = $1", [id])).rows[0].tamanhos);
    const abrirDados = page.getByRole("button", { name: /^Dados da peça/ });

    await page.getByRole("button", { name: "Mudar tamanhos" }).tap();
    await expect(falta).toHaveCount(0);
    await page.getByRole("button", { name: "P ao GG" }).tap();
    await tamanho("GG").tap();
    await expect(tamanho("G")).toHaveAttribute("aria-pressed", "true");
    await expect(tamanho("GG")).toHaveAttribute("aria-pressed", "false");
    await expect(falta).toBeVisible();
    // Dados recolhidos: a linha mostra a escolha da tela, e não a última salva.
    await abrirDados.tap();
    await expect(page.getByText("P, M, G", { exact: true })).toBeVisible();
    await abrirDados.tap();

    await page.getByRole("button", { name: "Salvar produto" }).tap();
    await expect(status(page, "Dados da peça salvos.")).toBeVisible();
    await expect(falta).toHaveCount(0);
    expect(await noBancoTamanhos()).toEqual(["P", "M", "G"]);
    await page.reload();
    await page.waitForLoadState("networkidle");
    await abrirDados.tap();
    await expect(tamanho("GG")).toHaveAttribute("aria-pressed", "false"); // continua à mão para marcar depois
    await page.getByRole("button", { name: "Salvar produto" }).tap();
    await expect(status(page, "Nenhuma alteração para salvar.")).toBeVisible();

    // Outro tamanho: o Enter do teclado só adiciona, não salva o produto; o aviso antigo de salvo some.
    const outro = page.getByLabel("Outro tamanho");
    await outro.fill("pp");
    await outro.press("Enter");
    await expect(tamanho("PP")).toHaveAttribute("aria-pressed", "true");
    await expect(outro).toHaveValue("");
    await expect(outro).not.toBeFocused(); // o teclado fecha
    await expect(status(page, "Nenhuma alteração para salvar.")).toHaveCount(0);
    await expect(falta).toBeVisible();
    expect(await noBancoTamanhos()).toEqual(["P", "M", "G"]);

    // Digitado sem tocar em Adicionar: salvar leva junto, nada se perde.
    await outro.fill("XG");
    await page.getByRole("button", { name: "Salvar produto" }).tap();
    await expect(status(page, "Dados da peça salvos.")).toBeVisible();
    await expect.poll(noBancoTamanhos).toEqual(["PP", "P", "M", "G", "XG"]);
    await expect(tamanho("XG")).toHaveAttribute("aria-pressed", "true");
    await expect(outro).toHaveValue("");
    await expect(falta).toHaveCount(0);

    // Estoque digitado também conta como falta salvar.
    await campo(page, "Preto", "P").fill("9");
    await expect(falta).toBeVisible();
    await page.setViewportSize({ width: 360, height: 740 });
    expect(await page.evaluate(SEM_ROLAGEM)).toBe(true);
    await page.context().close();
  });

  test("duas abas no mesmo estoque: a segunda é recusada e não sobrescreve (Review Focus 3)", async ({ browser }) => {
    const page = await abrir(browser);
    const outra = await page.context().newPage();
    await outra.goto(`/painel/produtos/${id}`);
    await campo(outra, "Preto", "P").fill("9");
    await salvar(outra);
    await expect(status(outra, "Estoque salvo.")).toBeVisible();

    await campo(page, "Preto", "P").fill("4");
    await cartao(page, "Rosa").click();
    await campo(page, "Rosa", "P").fill("5");
    await salvar(page);
    await expect(alerta(page, "Preto · P: o estoque mudou para 9. Confira e salve de novo. Os outros foram salvos.")).toBeVisible();
    expect([await noBanco("Preto", "P"), await noBanco("Rosa", "P")]).toEqual([9, 5]);
    await cartao(page, "Preto").click();
    await expect(campo(page, "Preto", "P")).toHaveValue("9");
    await campo(page, "Preto", "P").fill("4");
    await salvar(page);
    await expect(status(page, "Estoque salvo.")).toBeVisible();
    expect(await noBanco("Preto", "P")).toBe(4);

    // Outra ação atualiza a página enquanto há número digitado: ele fica, e o salvar ainda recusa o que mudou por fora.
    await campo(page, "Preto", "P").fill("1");
    await comBanco((c) => c.query("update public.variantes set estoque = 8 where tamanho = 'P' and cor_id in (select id from public.cores where produto_id = $1 and nome = 'Preto')", [id]));
    await page.getByRole("button", { name: "Tirar da revista" }).click();
    await expect(page.getByTestId("status-produto")).toHaveText("Rascunho");
    await expect(campo(page, "Preto", "P")).toHaveValue("1");
    // Passar pelo número antigo (4) não troca o que ela digitou pelo do banco (8): "4" seguido de "0" viraria "80".
    await campo(page, "Preto", "P").fill("4");
    await expect(campo(page, "Preto", "P")).toHaveValue("4");
    await salvar(page);
    await expect(alerta(page, "Preto · P: o estoque mudou para 8. Confira e salve de novo.")).toBeVisible();
    expect(await noBanco("Preto", "P")).toBe(8);
    await page.context().close();
  });

  test("dois aparelhos nos dados da peça: salvar a descrição num não desfaz o preço e os tamanhos mudados no outro", async ({ browser }) => {
    const page = await abrir(browser);
    await page.getByRole("button", { name: /^Dados da peça/ }).click();
    const dadosDoBanco = () => comBanco(async (c) =>
      (await c.query<{ preco_centavos: number; tamanhos: string[]; descricao: string }>("select preco_centavos, tamanhos, descricao from public.produtos where id = $1", [id])).rows[0]);
    const { tamanhos } = await dadosDoBanco();
    await comBanco((c) => c.query("update public.produtos set preco_centavos = 34567, tamanhos = $2 where id = $1", [id, [...tamanhos, "XG"]]));

    await page.getByLabel("Descrição").fill("Descrição nova");
    await salvar(page);
    await expect(status(page, "Dados da peça salvos.")).toBeVisible();
    expect(await dadosDoBanco()).toEqual({ preco_centavos: 34567, tamanhos: [...tamanhos, "XG"], descricao: "Descrição nova" });
    // A tela passa a mostrar o que o outro aparelho salvou.
    await expect(page.getByLabel("Preço")).toHaveValue("345,67");
    await expect(page.getByLabel("Descrição")).toHaveValue("Descrição nova");
    await salvar(page);
    await expect(status(page, "Nenhuma alteração para salvar.")).toBeVisible();

    await comBanco((c) => c.query("update public.produtos set tamanhos = $2 where id = $1", [id, tamanhos]));
    await page.context().close();
  });

  test("Publicar com alterações sem salvar avisa e não publica", async ({ browser }) => {
    const page = await abrir(browser);
    await page.getByRole("button", { name: "Tirar da revista" }).click();
    await expect(page.getByTestId("status-produto")).toHaveText("Rascunho");
    const publicar = page.getByRole("button", { name: "Publicar na revista" });
    await campo(page, "Preto", "P").fill("9");
    await publicar.click();
    await expect(alerta(page, "Salve o produto antes de publicar.")).toBeVisible();
    await expect(page.getByTestId("status-produto")).toHaveText("Rascunho");
    await salvar(page);
    await expect(status(page, "Estoque salvo.")).toBeVisible();
    await publicar.click();
    await expect(page.getByTestId("status-produto")).toHaveText("Publicado");
    await page.context().close();
  });

  test("publicar e tirar da revista: aviso que some, situação que fica, e apagar separado no fim", async ({ browser }) => {
    const page = await abrir(browser);
    const naRevista = page.getByRole("region", { name: "Na revista" });
    await expect(naRevista).toContainText("Publicado");
    await page.getByRole("button", { name: "Tirar da revista" }).click();
    await expect(status(page, "Peça fora da revista.")).toBeInViewport();
    await expect(naRevista).toContainText("Rascunho");
    await expect(naRevista).toContainText("As clientes ainda não veem esta peça.");
    const publicar = page.getByRole("button", { name: "Publicar na revista" });
    await publicar.click();
    await expect(status(page, "Peça publicada na revista.")).toBeInViewport();
    await expect(status(page, "Peça publicada na revista.")).toHaveCount(0, { timeout: 8000 });
    await expect(naRevista).toContainText("Publicado");

    const tirar = (await page.getByRole("button", { name: "Tirar da revista" }).boundingBox())!;
    const apagar = (await page.getByRole("button", { name: "Apagar produto" }).boundingBox())!;
    expect(apagar.width).toBe(tirar.width);
    expect(apagar.y - (tirar.y + tirar.height)).toBeGreaterThanOrEqual(32);
    await page.context().close();
  });

  test("nova cor: abre vazia, cancela sem salvar, e Salvar produto avisa se ela ficou sem salvar", async ({ browser }) => {
    const page = await abrir(browser);
    const nova = page.getByRole("form", { name: "Nova cor" });
    const adicionar = page.getByRole("button", { name: "Adicionar outra cor" });
    await adicionar.click();
    await expect(nova.getByLabel("Nome da cor")).toBeFocused();
    await nova.getByLabel("Nome da cor").fill("Verde");
    await nova.getByLabel("Amostra").fill("#00aa00");
    await salvar(page);
    await expect(alerta(page, "Falta tocar em Salvar cor em Verde.")).toBeVisible();
    await nova.getByRole("button", { name: "Cancelar" }).click();
    await expect(nova).toHaveCount(0);
    await expect(adicionar).toBeFocused();
    await expect(page.getByRole("navigation", { name: "Painel" })).toBeVisible(); // as abas de baixo voltam quando o campo sai
    await expect(alerta(page, "Falta tocar em Salvar cor")).toHaveCount(0);

    await adicionar.click();
    await expect(nova.getByLabel("Nome da cor")).toHaveValue("");
    await expect(nova.getByLabel("Amostra")).toHaveValue("#000000");
    await nova.getByLabel("Nome da cor").fill("Azul");
    await nova.getByLabel("Amostra").fill("#0000aa");
    await nova.getByRole("button", { name: "Salvar cor" }).click();
    await expect(cartao(page, "Azul")).toHaveAttribute("aria-expanded", "true");
    await expect(cartao(page, "Verde")).toHaveCount(0);

    // A cor salva não deixa a amostra para a próxima.
    await adicionar.click();
    await expect(nova.getByLabel("Amostra")).toHaveValue("#000000");
    await page.context().close();
  });

  test("fotos da cor: uma linha embaixo de cada foto, e remover pede confirmação", async ({ browser }) => {
    const page = await abrir(browser);
    const foto = { name: "a.jpg", mimeType: "image/jpeg", buffer: await imagemSintetica(page, 1200, 1500) };
    const preto = page.locator("li").filter({ has: cartao(page, "Preto") });
    const fotos = preto.getByRole("listitem").filter({ has: page.getByRole("img") });
    const antes = await fotos.count();
    await page.locator("input[type=file]").first().setInputFiles([foto]);
    await expect(fotos).toHaveCount(antes + 1);
    const embaixo = await fotos.evaluateAll((l) => l.map((e) => e.getBoundingClientRect().height - e.querySelector("img")!.getBoundingClientRect().height));
    expect(Math.max(...embaixo)).toBeLessThanOrEqual(48); // duas linhas de toque passariam disso

    const remover = fotos.last().getByRole("button", { name: "Remover foto" });
    const toque = (await remover.boundingBox())!;
    expect(Math.min(toque.width, toque.height)).toBeGreaterThanOrEqual(44);
    await remover.click();
    await page.getByRole("dialog").getByRole("button", { name: "Cancelar" }).click();
    await expect(fotos).toHaveCount(antes + 1);
    await remover.click();
    await page.getByRole("button", { name: "Sim, remover" }).click();
    await expect(fotos).toHaveCount(antes);
    await page.context().close();
  });

  test("envio de fotos interrompido: diz quantas entraram, e resposta perdida não deixa foto quebrada", async ({ browser }) => {
    const page = await abrir(browser);
    const foto = { name: "a.jpg", mimeType: "image/jpeg", buffer: await imagemSintetica(page, 1200, 1500) };
    await cartao(page, "Rosa").click();
    await expect(cartao(page, "Rosa")).toHaveAttribute("aria-expanded", "true"); // a página já responde (hidratada)
    const entrada = page.locator("input[type=file]").nth(1); // Rosa
    // A segunda foto não chega ao Storage (3 arquivos por foto).
    let envios = 0;
    const storage = "**/storage/v1/object/fotos/**";
    await page.route(storage, (rota) => (rota.request().method() === "POST" && ++envios > 3 ? rota.abort() : rota.fallback()));
    await entrada.setInputFiles([foto, foto]);
    await expect(alerta(page, "Fotos adicionadas: 1 de 2.")).toBeVisible();
    await page.unroute(storage);

    // O servidor grava a foto, mas a resposta se perde: os arquivos dela ficam.
    let perdida = false;
    await page.route("**/*", async (rota) => {
      if (perdida || !rota.request().headers()["next-action"]) return rota.fallback();
      perdida = true;
      await rota.fetch();
      await rota.abort();
    });
    await entrada.setInputFiles([foto]);
    await expect(alerta(page, "A internet caiu no fim do envio. Atualize a página para ver se a foto entrou.")).toBeVisible();
    const semArquivo = await comBanco(async (c) =>
      (await c.query("select f.caminho from public.fotos f join public.cores c on c.id = f.cor_id where c.produto_id = $1 and not exists (select 1 from storage.objects o where o.name = f.caminho)", [id])).rows);
    expect(semArquivo).toEqual([]);
    await page.context().close();
  });

  test("apagar avisa sobre pedidos pendentes; se o banco recusar, as fotos continuam inteiras", async ({ browser }) => {
    const page = await abrir(browser);
    const arquivos = async () => (await objetosDoProduto(`${loja.lojaId}/${id}/`)).length;
    const antes = await arquivos();
    expect(antes).toBeGreaterThan(0);
    const aviso = "Se estiver em um pedido pendente, será preciso tirar do pedido antes de confirmar.";
    const tabelas = ["fotos", "cores", "produtos"];
    await comBanco(async (c) => {
      await c.query(`create or replace function privado.e2e_recusar_${id.slice(0, 8)}() returns trigger language plpgsql as $$ begin if old.loja_id = '${loja.lojaId}' then raise exception 'recusado'; end if; return old; end $$`);
      for (const t of tabelas) await c.query(`create trigger e2e_recusar_${id.slice(0, 8)} before delete on public.${t} for each row execute function privado.e2e_recusar_${id.slice(0, 8)}()`);
    });
    try {
      const erro = alerta(page, "Não foi possível concluir. Tente novamente.");
      await page.getByRole("button", { name: "Remover foto" }).first().click();
      await page.getByRole("button", { name: "Sim, remover" }).click();
      await expect(erro).toHaveCount(1);
      await page.getByRole("button", { name: "Apagar cor" }).click();
      await expect(page.getByRole("dialog")).toContainText(aviso);
      await page.getByRole("button", { name: "Sim, apagar cor" }).click();
      await expect(erro).toHaveCount(2);
      await page.getByRole("button", { name: "Apagar produto" }).click();
      await expect(page.getByRole("dialog")).toContainText(aviso);
      await page.getByRole("button", { name: "Sim, apagar" }).click();
      await expect(erro).toHaveCount(3);
      expect(await arquivos()).toBe(antes);
    } finally {
      await comBanco((c) => c.query(`drop function privado.e2e_recusar_${id.slice(0, 8)}() cascade`));
    }

    // Sem a recusa, apaga tudo, sem piscar erro antes de sair da tela.
    await page.reload();
    await page.waitForLoadState("networkidle");
    await page.evaluate(() => {
      const w = window as unknown as { erros: string[] };
      w.erros = [];
      new MutationObserver(() => {
        for (const e of document.querySelectorAll("[role=alert]")) if (e.textContent?.includes("Não foi possível")) w.erros.push(e.textContent);
      }).observe(document.body, { childList: true, subtree: true, characterData: true });
    });
    await page.getByRole("button", { name: "Apagar produto" }).click();
    await page.getByRole("button", { name: "Sim, apagar" }).click();
    await expect(page).toHaveURL(/\/painel\/produtos$/);
    expect(await page.evaluate(() => (window as unknown as { erros: string[] }).erros)).toEqual([]);
    expect(await arquivos()).toBe(0);
    await page.context().close();
  });

  test("Para repor fica travado enquanto salva: nenhum toque se perde", async ({ browser }) => {
    const page = await abrir(browser);
    await page.goto("/painel/produtos");
    const repor = page.getByRole("region", { name: "Para repor" });
    const mais = repor.getByRole("button", { name: /^Pôr/ }).first();
    await mais.click();
    let liberar = () => {};
    const espera = new Promise<void>((ok) => { liberar = ok; });
    await page.route("**/painel/produtos", async (rota) => {
      if (rota.request().method() === "POST") await espera;
      await rota.continue();
    });
    await repor.getByRole("button", { name: "Salvar" }).click();
    await expect(repor.getByRole("button", { name: "Salvando..." })).toBeVisible();
    await expect(mais).toBeDisabled();
    liberar();
    await expect(page.getByText(/Salvo\.$/)).toBeVisible();
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await page.context().close();
  });

  test("apagar a cor continua, e a página segue abrindo só com a que sobrou", async ({ browser }) => {
    const page = await abrir(browser);
    // Envio de foto numa cor que está com o cartão fechado (ela trocou de cartão no meio do lote): "Ajustar foto" aparece do mesmo jeito.
    await cartao(page, "Rosa").click();
    await cartao(page, "Preto").click();
    await expect(cartao(page, "Preto")).toHaveAttribute("aria-expanded", "true"); // a página já responde (hidratada)
    await expect(campo(page, "Rosa", "P")).toBeHidden(); // o cartão terminou de fechar
    await page.locator("input[type=file]").nth(1).setInputFiles({ name: "quadrada.jpg", mimeType: "image/jpeg", buffer: await imagemSintetica(page, 1000, 1000) });
    await expect(page.getByRole("heading", { name: "Ajustar foto" })).toBeVisible();
    await page.getByRole("button", { name: "Cancelar" }).click();

    await page.getByRole("button", { name: "Apagar cor" }).click();
    await page.getByRole("button", { name: "Sim, apagar cor" }).click();
    await expect(cartao(page, "Preto")).toHaveCount(0);
    await cartao(page, "Rosa").click();
    await page.getByRole("button", { name: "Remover foto" }).first().click();
    await page.getByRole("button", { name: "Sim, remover" }).click();
    await expect(status(page, "Produto voltou para rascunho porque ficou sem foto ou sem tamanho.")).toBeVisible();
    await expect(page.getByTestId("status-produto")).toHaveText("Rascunho");
    await page.reload(); // Review Focus 4: cor sem foto abre sem quebrar
    await expect(cartao(page, "Rosa")).toHaveAttribute("aria-expanded", "true");
    await expect(page.getByText("Para publicar, falta adicionar uma cor com foto.")).toBeVisible();
    await page.context().close();
  });
});
