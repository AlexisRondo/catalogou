// Porta de desempenho da vitrine (Fase 5, Q8; Fase 9): Lighthouse celular (Slow 4G simulado, padrão do Lighthouse) numa loja de
// 31 produtos, servida por `next start`, em duas telas: a Banca (/<slug>, rótulo "biblioteca") e a primeira revista (/<slug>/<revista>).
// 5 execuções por tela, mediana de cada métrica; sai com código 1 se qualquer tela tiver nota < 85, LCP > 2500 ms ou CLS > 0,05.
//
// Uso: npm run lighthouse [-- --slug <slug>] [-- --manter] [-- --execucoes N] [-- --url <base>]
//   sem --slug: semeia a loja de demonstração (e2e/semear-loja.ts) e a remove no fim (--manter deixa no banco).
//   com --slug: mede uma loja que já existe.
//   com --url <base> (exige --slug): mede o site no ar, ex. --url https://minhavitrinia.vercel.app --slug <slug>.
//     Não sobe servidor, não semeia nada nem usa o proxy; mesmos limites.
// Sem --url, o Supabase local precisa estar de pé. Se não houver servidor em 127.0.0.1:3000, faz o build e sobe `next start` (e o derruba no fim).
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { launch, Launcher } from "chrome-launcher";
import lighthouse from "lighthouse";
import { subirProxyH2 } from "./proxy-h2.mjs";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BASE = "http://127.0.0.1:3000";
const PORTA_H2 = 3443;
const BASE_H2 = `https://127.0.0.1:${PORTA_H2}`;
const PASTA_LHR = path.join(RAIZ, ".lighthouse");
mkdirSync(PASTA_LHR, { recursive: true });
const LIMITES = { nota: 85, lcpMs: 2500, cls: 0.05 };

const args = process.argv.slice(2);
const valor = (nome) => {
  const i = args.indexOf(nome);
  return i >= 0 ? args[i + 1] : undefined;
};
const execucoes = Number(valor("--execucoes") ?? 5);
const slugInformado = valor("--slug");
const manter = args.includes("--manter");
if (args.includes("--url")) {
  const bruto = valor("--url");
  if (!bruto || bruto.startsWith("--") || !bruto.startsWith("http")) {
    console.error("--url precisa de um endereço começando com http, ex.: --url https://minhavitrinia.vercel.app --slug <slug>.");
    process.exit(1);
  }
}
const urlNoAr = valor("--url")?.replace(/\/+$/, "");
if (urlNoAr && !slugInformado) {
  console.error("--url exige --slug (a loja que já está no ar).");
  process.exit(1);
}

const mediana = (xs) => {
  const o = [...xs].sort((a, b) => a - b);
  return o.length % 2 ? o[(o.length - 1) / 2] : (o[o.length / 2 - 1] + o[o.length / 2]) / 2;
};

async function servidorNoAr() {
  try {
    await fetch(BASE, { signal: AbortSignal.timeout(3000) });
    return true;
  } catch {
    return false;
  }
}

// Só derruba o que este script subiu. No Windows, `taskkill /T` leva a árvore de processos junto.
function pararServidor(filho) {
  if (!filho || filho.exitCode !== null) return;
  if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(filho.pid), "/T", "/F"], { stdio: "ignore" });
  else filho.kill("SIGTERM");
}

async function subirServidor() {
  console.log("Sem servidor em 127.0.0.1:3000: fazendo o build e subindo o `next start`...");
  const build = spawnSync(process.execPath, [path.join(RAIZ, "node_modules/next/dist/bin/next"), "build"], { cwd: RAIZ, stdio: "inherit" });
  if (build.status !== 0) throw new Error("Falha no build.");
  const filho = spawn(process.execPath, [path.join(RAIZ, "node_modules/next/dist/bin/next"), "start", "-H", "127.0.0.1", "-p", "3000"], { cwd: RAIZ, stdio: "ignore" });
  for (let i = 0; i < 120; i++) {
    if (await servidorNoAr()) return filho;
    if (filho.exitCode !== null) throw new Error("O `next start` encerrou sozinho.");
    await new Promise((ok) => setTimeout(ok, 500));
  }
  pararServidor(filho);
  throw new Error("O servidor não respondeu a tempo.");
}

// Chrome instalado (o Lighthouse é testado contra o Chrome estável); sem ele, usa o Chromium do Playwright.
async function caminhoDoChrome() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  try {
    if (Launcher.getFirstInstallation()) return undefined;
  } catch {}
  const { chromium } = await import("@playwright/test");
  return chromium.executablePath();
}

async function medirUmaVez(url, chromePath, arquivo, certificadoLocal) {
  // --ignore-certificate-errors só neste Chrome descartável, só quando o alvo é o proxy HTTP/2 com certificado autoassinado.
  const chrome = await launch({ chromePath, chromeFlags: ["--headless=new", "--no-sandbox", "--disable-gpu", ...(certificadoLocal ? ["--ignore-certificate-errors"] : [])] });
  try {
    const r = await lighthouse(url, { port: chrome.port, output: "json", logLevel: "error", onlyCategories: ["performance"] });
    const { lhr } = r;
    writeFileSync(arquivo, r.report); // .lighthouse/ (fora do git): permite conferir o diagnóstico depois
    const n = (id) => lhr.audits[id].numericValue;
    return {
      nota: Math.round(lhr.categories.performance.score * 100),
      lcpMs: n("largest-contentful-paint"),
      cls: n("cumulative-layout-shift"),
      tbtMs: n("total-blocking-time"),
      ttfbMs: n("server-response-time"),
      fcpMs: n("first-contentful-paint"),
    };
  } finally {
    try {
      await chrome.kill();
    } catch {} // no Windows o Chrome às vezes segura a pasta temporária; não é erro da medição
  }
}

const f = (x, d = 0) => x.toFixed(d);
const linha = (rotulo, m) =>
  `${rotulo.padEnd(8)} nota ${String(m.nota).padStart(3)} | LCP ${f(m.lcpMs).padStart(5)} ms | CLS ${f(m.cls, 3)} | TBT ${f(m.tbtMs).padStart(4)} ms | TTFB ${f(m.ttfbMs).padStart(4)} ms | FCP ${f(m.fcpMs).padStart(5)} ms`;

let servidor = null;
let proxy = null;
let semeada = null;
let removerLoja = null;
let codigo = 0;
try {
  if (urlNoAr) console.log(`Medindo o site no ar: ${urlNoAr}`);
  else if (!(await servidorNoAr())) servidor = await subirServidor();
  else console.log("Usando o servidor que já está em 127.0.0.1:3000 (precisa ser `next start`, não `next dev`).");

  let slug = slugInformado;
  if (!slug) {
    console.log("Semeando a loja de demonstração (31 produtos, fotos nos 3 tamanhos)...");
    const modulo = await import(new URL("../e2e/semear-loja.ts", import.meta.url).href);
    removerLoja = modulo.removerLoja;
    semeada = await modulo.semearLoja({ email: "e2e-lighthouse@example.test", slug: "lighthouse-demo", nome: "Moda Brás Demo" });
    slug = semeada.slug;
  }
  // Aquece o cache da loja ("use cache"): a medição é da loja em regime, não da primeira renderização a frio.
  const biblioteca = `${urlNoAr ?? BASE}/${slug}`;
  const quente = await fetch(biblioteca);
  if (quente.status !== 200) throw new Error(`${biblioteca} respondeu ${quente.status}; a loja existe e está aprovada?`);
  const html = await quente.text();
  // A primeira revista: da semente, ou do payload da página (cada revista sai como {"slug":…,"tipo":…}; a loja não tem "tipo").
  const primeira = semeada?.revistas[0]?.slug ?? html.match(/\\?"slug\\?":\\?"([a-z0-9-]+)\\?",\\?"tipo\\?"/)?.[1];
  if (!primeira) throw new Error(`Não achei nenhuma revista em ${biblioteca}.`);
  const telas = [
    { rotulo: "biblioteca", caminho: `/${slug}` },
    { rotulo: "revista", caminho: `/${slug}/${primeira}` },
  ];
  await (await fetch(`${urlNoAr ?? BASE}${telas[1].caminho}`)).arrayBuffer();

  const chromePath = await caminhoDoChrome();
  async function serie(rotulo, alvo, prefixo, certificadoLocal) {
    console.log(`
${rotulo}`);
    const resultados = [];
    for (let i = 1; i <= execucoes; i++) {
      const m = await medirUmaVez(alvo, chromePath, path.join(PASTA_LHR, `${prefixo}-${i}.json`), certificadoLocal);
      resultados.push(m);
      console.log(linha(`Run ${i}`, m));
    }
    const mediano = Object.fromEntries(Object.keys(resultados[0]).map((k) => [k, mediana(resultados.map((r) => r[k]))]));
    console.log(linha("MEDIANA", mediano));
    return mediano;
  }

  const medidas = [];
  if (urlNoAr) {
    for (const t of telas) medidas.push([t, await serie(`PORTÃO - site no ar, ${t.rotulo} (${t.caminho}):`, `${urlNoAr}${t.caminho}`, `producao-${t.rotulo}`, false)]);
  } else {
    // Informativo: `next start` cru (HTTP/1.1 + gzip, 6 conexões). O portão é a medição abaixo, no transporte parecido com produção.
    for (const t of telas) await serie(`Informativo - next start cru (HTTP/1.1, gzip), ${t.rotulo} (${t.caminho}):`, `${BASE}${t.caminho}`, `cru-${t.rotulo}`, false);

    proxy = await subirProxyH2({ porta: PORTA_H2, alvo: 3000 });
    for (const t of telas) medidas.push([t, await serie(`PORTÃO - proxy HTTP/2 + Brotli na frente do next start, ${t.rotulo} (${t.caminho}):`, `${BASE_H2}${t.caminho}`, `run-${t.rotulo}`, true)]);
  }

  const falhas = [];
  for (const [t, med] of medidas) {
    if (med.nota < LIMITES.nota) falhas.push(`${t.rotulo}: nota ${med.nota} < ${LIMITES.nota}`);
    if (med.lcpMs > LIMITES.lcpMs) falhas.push(`${t.rotulo}: LCP ${f(med.lcpMs)} ms > ${LIMITES.lcpMs} ms`);
    if (med.cls > LIMITES.cls) falhas.push(`${t.rotulo}: CLS ${f(med.cls, 3)} > ${LIMITES.cls}`);
  }
  if (falhas.length) {
    console.error(`REPROVADO: ${falhas.join("; ")}`);
    codigo = 1;
  } else {
    console.log(`APROVADO nas duas telas: nota >= ${LIMITES.nota}, LCP <= ${LIMITES.lcpMs} ms, CLS <= ${LIMITES.cls}.`);
  }
} catch (e) {
  console.error(e);
  codigo = 1;
} finally {
  if (semeada && removerLoja && !manter) {
    try {
      await removerLoja(semeada.email, semeada.senha);
    } catch (e) {
      console.error("Não consegui remover a loja de demonstração:", e);
    }
  }
  proxy?.fechar();
  pararServidor(servidor);
}
process.exit(codigo);
