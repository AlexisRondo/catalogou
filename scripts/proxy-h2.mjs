// Transporte parecido com produção para a medição (Vercel/CDN servem HTTP/2 ou HTTP/3 com Brotli; `next start` só fala HTTP/1.1 com gzip):
// proxy reverso HTTP/2 (TLS) na frente do `next start`, com Brotli nas respostas de texto. O certificado é autoassinado, gerado a cada
// execução com o openssl (Git for Windows traz um) numa pasta temporária que some no fim; nada disso vai para o repositório.
import { spawnSync } from "node:child_process";
import http from "node:http";
import http2 from "node:http2";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";

const TEXTO = /^(text\/|application\/(javascript|json|xml)|image\/svg)/;
const SALTO_A_SALTO = new Set(["connection", "keep-alive", "transfer-encoding", "upgrade", "proxy-connection", "host", "content-length", "accept-encoding"]);

function gerarCertificado(pasta) {
  const candidatos = ["openssl", "C:/Program Files/Git/usr/bin/openssl.exe"];
  for (const exe of candidatos) {
    const r = spawnSync(exe, ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1", "-subj", "/CN=127.0.0.1",
      "-addext", "subjectAltName=IP:127.0.0.1", "-keyout", path.join(pasta, "k.pem"), "-out", path.join(pasta, "c.pem")], { stdio: "ignore" });
    if (r.status === 0) return;
  }
  throw new Error("openssl não encontrado: instale o openssl (o Git for Windows traz um em usr/bin) para a medição HTTP/2.");
}

/** Sobe o proxy em https://127.0.0.1:<porta> → http://127.0.0.1:<alvo>. Devolve `fechar()`. */
export async function subirProxyH2({ porta, alvo }) {
  const pasta = mkdtempSync(path.join(os.tmpdir(), "lh-h2-"));
  gerarCertificado(pasta);
  const servidor = http2.createSecureServer({ key: readFileSync(path.join(pasta, "k.pem")), cert: readFileSync(path.join(pasta, "c.pem")), allowHTTP1: true });
  servidor.on("request", (req, res) => {
    const headers = Object.fromEntries(Object.entries(req.headers).filter(([k]) => !k.startsWith(":") && !SALTO_A_SALTO.has(k)));
    headers["accept-encoding"] = "identity"; // quem comprime é o proxy
    headers.host = `127.0.0.1:${alvo}`;
    const aceitaBr = /\bbr\b/.test(req.headers["accept-encoding"] ?? "");
    const saida = http.request({ host: "127.0.0.1", port: alvo, path: req.url, method: req.method, headers }, (up) => {
      const h = Object.fromEntries(Object.entries(up.headers).filter(([k]) => !SALTO_A_SALTO.has(k)));
      if (aceitaBr && TEXTO.test(String(up.headers["content-type"] ?? "")) && !up.headers["content-encoding"]) {
        h["content-encoding"] = "br";
        h.vary = "Accept-Encoding";
        res.writeHead(up.statusCode, h);
        const br = zlib.createBrotliCompress({ params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 6 } });
        br.pipe(res);
        up.on("data", (c) => {
          br.write(c);
          br.flush(); // mantém o streaming do HTML
        });
        up.on("end", () => br.end());
      } else {
        res.writeHead(up.statusCode, h);
        up.pipe(res);
      }
    });
    saida.on("error", () => {
      if (!res.headersSent) res.writeHead(502);
      res.end();
    });
    req.pipe(saida);
  });
  await new Promise((ok, falha) => servidor.listen(porta, "127.0.0.1", ok).on("error", falha));
  return {
    fechar: () => {
      servidor.close();
      servidor.closeAllConnections?.();
      rmSync(pasta, { recursive: true, force: true });
    },
  };
}
