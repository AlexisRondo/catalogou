# Como rodar

Catálogo digital em formato de revista para lojistas do Brás. Next.js (App Router) + Supabase.

## Requisitos

- Node 22
- Docker (o Supabase local roda em containers)

## Como rodar local

```bash
npm install
npm run db:start      # sobe o Supabase local
npm run db:reset      # aplica as migrations e o seed
npx supabase status -o env
```

Crie o `.env.local` (não versionado) com **somente** a URL e a anon key mostradas por `npx supabase status -o env`:

```
NEXT_PUBLIC_SUPABASE_URL=<API_URL>
NEXT_PUBLIC_SUPABASE_ANON_KEY=<ANON_KEY>
NEXT_PUBLIC_SITE_URL=http://127.0.0.1:3000
```

Nunca coloque a chave `service_role` no código nem em arquivo versionado.

Os pedidos usam um segredo próprio, com pelo menos 32 caracteres (o script e o servidor recusam um mais curto). Gere um com `openssl rand -hex 32` (ou `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`), acrescente ao `.env.local` uma linha `PEDIDO_SEGREDO=<valor gerado>` e grave o hash dele no banco local. Repita o `db:segredo` depois de todo `db:reset` (o reset apaga o hash):

```bash
npm run db:segredo
```

Depois:

```bash
npm run dev
```

E-mails do Supabase local (confirmação de conta, recuperação de senha) chegam no Mailpit: http://127.0.0.1:54324

## Testes

```bash
npm run db:test   # pgTAP (banco local precisa estar de pé)
npm test          # Vitest
```

Lint, tipos e testes unitários rodam antes de cada commit. Ative uma vez por cópia do projeto:

```bash
git config core.hooksPath .githooks
```

### E2E (Playwright)

```bash
npx playwright install chromium   # uma vez
npm run e2e
```

Precisa do Supabase local de pé (`npm run db:start`) e da porta 3000 livre: o Playwright faz o build e sobe o servidor sozinho. O `PEDIDO_SEGREDO` precisa estar no `.env.local`; o `e2e/global-setup.ts` grava o hash dele no banco a cada execução, então o `db:segredo` não é necessário antes do E2E.

O `e2e/pedidos.spec.ts` cobre o fluxo do pedido: a cliente envia pelo carrinho (a navegação para o `wa.me` é interceptada), a lojista confirma no painel e o estoque cai; a tela de mudanças; a confirmação simultânea de dois pedidos para a última peça (só um confirma); a chamada direta à RPC `criar_pedido` sem o segredo certo (recusada); e o duplo toque em "Enviar" (um só pedido).

O `e2e/revista.spec.ts` semeia uma loja de demonstração (`e2e/semear-loja.ts`: lojista confirmada, loja aprovada, 30 produtos, fotos WebP nos 3 tamanhos enviadas ao Storage local pela sessão da própria lojista, sem `service_role`) e a remove no fim.

### Fluxo do pedido

A cliente monta o carrinho e toca em "Enviar pedido"; informa nome e WhatsApp (cidade, UF e observação são opcionais) e o servidor valida estoque e preços. Se algo mudou, uma tela avisa e a cliente reenvia o pedido ajustado; senão o pedido nasce **pendente**, com número sequencial por loja, e o WhatsApp da loja abre com a mensagem pronta. O estoque só cai quando a lojista confirma o pedido em `/painel/pedidos`. O pendente expira em 36h, continua reativável no painel por mais 36h e depois some do painel (nunca é apagado do banco).

Quem grava pedidos é a RPC `criar_pedido`, que exige o `PEDIDO_SEGREDO` (só o sha256 dele fica no banco, em `privado.config`; o texto puro fica no `.env.local`). Sem o segredo certo a RPC recusa a chamada.

### Desempenho (Lighthouse)

```bash
npm run lighthouse                      # semeia a loja de demonstração, mede 5 vezes, remove a loja
npm run lighthouse -- --slug minha-loja # mede uma loja que já existe (não semeia nem remove)
npm run lighthouse -- --manter          # deixa a loja de demonstração no banco (slug lighthouse-demo)
```

Precisa do Supabase local de pé e de um Chrome instalado (ou `CHROME_PATH`; sem Chrome usa o Chromium do Playwright). Se não houver servidor em `127.0.0.1:3000`, o script faz o build e sobe o `next start` (e o derruba no fim); se já houver um `next start` rodando, ele o reaproveita.

Perfil celular padrão do Lighthouse (4G lento simulado, CPU 4x mais lenta), 5 execuções, mediana de cada métrica; o JSON de cada execução fica em `.lighthouse/` (fora do git). Sai com código 1 se nota < 85, LCP > 2500 ms ou CLS > 0,05.

Duas séries: a primeira, só informativa, mede o `next start` cru (HTTP/1.1 com gzip, 6 conexões por origem: tudo o que o navegador pede antes do LCP entra na conta). O **portão** é a segunda, num transporte parecido com produção: `scripts/proxy-h2.mjs` sobe um proxy HTTP/2 (TLS) com Brotli na frente do `next start`, com certificado autoassinado gerado na hora pelo `openssl` (o Git for Windows traz um) numa pasta temporária; `--ignore-certificate-errors` vale só para o Chrome da medição. A produção (Vercel) serve HTTP/2 ou HTTP/3 com Brotli; na Fase 8 a medição será refeita no deploy real.

## Assistente de IA

Variáveis do `.env.local` (nunca versionar):

```
ANTHROPIC_API_KEY=<chave da API do Claude>
IA_PROVEDOR=simulado   # opcional: usa a assistente simulada, sem chamar o Claude (nunca em produção)
```

O modelo é `claude-haiku-5-5`. A assistente nasce **desligada** (limite 0) em toda loja; a admin libera o limite diário por loja no painel de admin.

### Bateria de abuso (Claude real)

`src/lib/ia/bateria.real.test.ts` manda 12 pedidos de abuso (injeção de prompt, fora de escopo, desconto inventado, enviar pedido) ao Claude de verdade. Fica pulada (`skipped`) no `npm test`; só roda com a chave e a flag.

No PowerShell (o Vitest não lê o `.env.local`; a chave vale só nesta janela do terminal e nunca deve ser versionada):

```powershell
$env:ANTHROPIC_API_KEY="<sua chave>"
$env:IA_BATERIA="1"; npx vitest run src/lib/ia/bateria.real.test.ts
Remove-Item Env:IA_BATERIA, Env:ANTHROPIC_API_KEY
```

A bateria também fica pulada se `IA_PROVEDOR=simulado`. Custo aproximado: menos de US$ 0,05 por execução.

## Como criar a primeira admin

Não há tela para promover admin. A pessoa precisa antes se cadastrar e confirmar o e-mail; então, com o banco local de pé:

```bash
psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" -v email=pessoa@exemplo.com -f supabase/scripts/promover-admin.sql
```

Alternativa sem `psql` instalado (usa o container do banco local).

Git Bash / Linux / macOS:

```bash
docker exec -i supabase_db_catalogo-loja psql -U postgres -v email=pessoa@exemplo.com < supabase/scripts/promover-admin.sql
```

PowerShell (não aceita `<`):

```powershell
Get-Content supabase/scripts/promover-admin.sql | docker exec -i supabase_db_catalogo-loja psql -U postgres -v email=pessoa@exemplo.com
```

Resposta `INSERT 0 1` = sucesso. `INSERT 0 0` = nada mudou (e-mail não cadastrado/confirmado, ou já é admin).

No primeiro acesso a `/admin`, a admin cadastra o app autenticador (TOTP); depois, todo login pede o código de 6 dígitos.

Observação: o nome de uma loja aprovada ou suspensa fica travado no banco e só quem tem sessão com JWT de admin consegue alterá-lo. Em sessões SQL cruas (sem JWT) a renomeação é bloqueada: use a tela de admin.
