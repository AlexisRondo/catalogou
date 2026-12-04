# Design system — Catalogou (MASTER)

Decidido com a usuária em 2026-11-17 (três rodadas de perguntas). Vale para todo o app. Se existir `pages/<pagina>.md`, ele tem prioridade naquela página. Hoje existe `pages/revista.md` (Banca com as revistas da loja, folhear, capa, página de produto).

Referência visual aprovada: catálogos do Flipsnack. Título serifado de alto contraste, fundo papel quente, foto grande, botão de compra arredondado com o preço dentro, sombra de dobra na lombada.

## 1. Direção

**Revista de moda com etiqueta de loja.** O tom é editorial: muito respiro, foto grande e título em Bodoni. A informação de compra (preço, tamanho, status) é firme e direta, em Jost. A ousadia fica em dois lugares só:

1. **A virada de página leve** (desde 2026-12-01, no lugar da virada 3D: a página gira um pouco na lombada e a nova entra deslizando; detalhes em `pages/revista.md` seção 3).
2. **A foto grande que fica parada enquanto as informações sobem por cima dela** (desde 2026-12-01, no lugar da etiqueta de roupa; detalhes em `pages/revista.md` seção 6).

Todo o resto é quieto: sem degradês decorativos, sem animação de entrada, sem cartões com sombra igual em tudo.

### Quem aparece
- Na revista, **a loja é a estrela**: logo, nome e cor de destaque da loja. A plataforma aparece só num "Feito com Catalogou" discreto no fim da revista.
- No painel, o logo e o papel são da plataforma, e os botões principais usam a cor de destaque da loja (decisão de 2026-12-03). No admin e nas telas de conta, tudo é da plataforma: tinta + caramelo.

### Personalização por loja
- **Logo** (opcional; sem logo, o nome da loja em Bodoni faz o papel).
- **Uma cor de destaque** escolhida entre as 8 da seção 2.3. Cor livre não é permitida, para não quebrar o contraste.
- Fonte, layout e cores de status são fixos.
- ⚠️ A tabela `lojas` ainda não tem colunas de logo nem de cor de destaque. Elas precisam ser criadas (migration + campo no painel) antes ou durante a Fase 5. O padrão é `caramelo`.

### Modo
Só **modo claro** no MVP. Os tokens são variáveis CSS semânticas, então um modo escuro pode entrar depois só trocando valores.

## 2. Cores

Todas as combinações de texto abaixo foram medidas e passam no WCAG AA (4,5:1 para texto, 3:1 para bordas de campos e ícones).

### 2.1 Base (fixas)

| Token | Hex | Uso | Contraste |
|---|---|---|---|
| `--papel` | `#FAF8F4` | fundo da página da revista, folhas | — |
| `--mesa` | `#ECE9E4` | fundo atrás da revista, fundo do painel | — |
| `--branco` | `#FFFFFF` | cartões do painel, campos, balões do chat | — |
| `--tinta` | `#1C1A17` | texto principal, ícones, preço | 16,4 no papel |
| `--tinta-2` | `#57524B` | texto secundário (descrição, legenda) | 7,3 no papel · 6,4 na mesa |
| `--tinta-3` | `#69635A` | texto terciário (página 5 de 32, dicas) | 5,6 no papel · 4,9 na mesa |
| `--linha` | `#D9D3CA` | divisórias finas (decorativas, nunca a única pista) | — |
| `--borda-campo` | `#8C857A` | borda de input, de botão de tamanho | 3,4 no papel |
| `--erro` | `#A12A1F` | texto e borda de erro | 6,9 no papel |
| `--foco` | `#1F5FBF` | anel de foco do teclado (2px + 2px de folga) | 5,7 no papel |

O preto é `#1C1A17` (tinta quente), nunca `#000`.

### 2.2 Status de estoque (fixas, iguais em todas as lojas)

| Status | Texto | Fundo da etiqueta | Contraste |
|---|---|---|---|
| Disponível | `#3F5E34` musgo | `#E6EDDD` | 6,1 |
| Últimas X unidades | `#94391D` terracota | `#F5E1D6` | 5,8 |
| Esgotado | `#5E594F` cinza | `#E4E0D9` | 5,3 |
| Volta em breve | `#1B5560` petróleo | `#D9E9EB` | 6,7 |

A cor nunca é a única pista: o texto do status sempre aparece escrito.

### 2.3 Cores de destaque da loja (a lojista escolhe uma)

| Nome | `--destaque` | `--sobre-destaque` (texto no botão) | Contraste |
|---|---|---|---|
| Caramelo (padrão) | `#C29A6B` | tinta `#1C1A17` | 6,7 |
| Terracota | `#A64B2A` | branco | 5,7 |
| Rosa queimado | `#A3536D` | branco | 5,2 |
| Vinho | `#6D1F35` | branco | 11,1 |
| Oliva | `#646B2C` | branco | 5,7 |
| Esmeralda | `#1D6A50` | branco | 6,5 |
| Marinho | `#1F2E57` | branco | 13,2 |
| Preto | `#1C1A17` | branco | 17,4 |

Regras:
- O destaque é **preenchimento**: botão principal, barra do carrinho, botão do chat, contador da sacola, bolinha da foto atual. **Nunca é cor de texto** sobre o papel (o caramelo não tem contraste para isso). Texto é sempre `--tinta`.
- Fundo suave do destaque, quando precisar (aviso "Adicionado"): `color-mix(in oklab, var(--destaque) 14%, var(--papel))`.
- A loja grava só o **nome** (`caramelo`, `vinho`…). O par de hex vem desta tabela, no código.

## 3. Tipografia

| Papel | Família | Pesos | Onde |
|---|---|---|---|
| Títulos | **Bodoni Moda** | 500 e 600 | nome da loja, título das revistas (capa e Banca), nome do produto, título de cada tela do painel |
| Todo o resto | **Jost** | 400, 500 e 600 | preço, tamanhos, botões, descrição, formulários, chat |

- Carregar com `next/font/google`, só o subset `latin`. A fonte fica hospedada no próprio site, com `display: swap` e fallbacks `Georgia, serif` e `system-ui, sans-serif`.
- Jost nunca abaixo do peso 400. A versão fina da referência some em tela pequena ao sol.
- Bodoni nunca abaixo de 20px: o traço fino quebra em tamanho pequeno.
- Números em Jost com `font-variant-numeric: tabular-nums` em preço, quantidade e total.

### Escala (celular → desktop ≥ 1024px)

| Token | Celular | Desktop | Família / peso | Uso |
|---|---|---|---|---|
| `--t-capa` | 44/1.0 | 72/1.0 | Bodoni 500 | título da revista na capa |
| `--t-produto` | 22/1.15 | 24/1.15 | Bodoni 600, caixa alta, `letter-spacing: .04em` | nome do produto |
| `--t-titulo` | 24/1.2 | 28/1.2 | Bodoni 600 | título de tela (carrinho, painel) |
| `--t-subtitulo` | 18/1.3 | 18/1.3 | Jost 600 | subtítulos, nome do item no carrinho |
| `--t-corpo` | 16/1.5 | 16/1.5 | Jost 400 | texto, campos (16px evita o zoom do iPhone) |
| `--t-preco` | 20/1.2 | 20/1.2 | Jost 600 | preço na página do produto |
| `--t-apoio` | 14/1.4 | 14/1.4 | Jost 400/500 | legendas, ajuda de campo, chat |
| `--t-etiqueta` | 12/1.2 | 12/1.2 | Jost 500 | selos de status (o menor texto do app) |

Linha de texto corrido com no máximo 65 caracteres (`max-width: 65ch`).

Caixa alta só no nome do produto, como na referência. Rótulos, botões e selos ficam em letra normal ("Adicionar", "Últimas 2 unidades").

## 4. Espaço, raio, sombra, movimento

**Espaço** (base 4px): `--e-1` 4 · `--e-2` 8 · `--e-3` 12 · `--e-4` 16 · `--e-5` 24 · `--e-6` 32 · `--e-7` 48 · `--e-8` 64.
- Margem lateral da página no celular: 20px. No desktop, dentro da página da revista: 32px.
- Alvo de toque mínimo de **44×44px**, mesmo quando o desenho é menor (bolinha de cor de 28px com área de 44px).

**Raio** (varia por hierarquia, não é um só para tudo):
- `--r-pilula` 999px: botões de ação, botão de tamanho, bolinha de cor, selo de status (5.1).
- `--r-etiqueta` 3px: etiquetas "Novidade" e "Destaque" no canto da foto.
- `--r-campo` 8px: inputs, cartões do chat.
- `--r-cartao` 14px: cartões das listas e telas do painel (2026-12-04).
- `--r-folha` 20px: só nos cantos de cima da folha que sobe de baixo.
- `0`: a página da revista (papel não tem canto arredondado).

**Sombra** (uma para cada papel, nunca a mesma em tudo):
- Página da revista (Fase 13, valores do protótipo `revista-prototipo.html`, em `globals.css`): folhas empilhadas só em `box-shadow` (`folhas-cel` no celular e no tablet, 3 de cada lado com a sombra da revista pousada na mesa; `folhas-esq`/`folhas-dir` no PC, só do lado de fora de cada página, com um `drop-shadow` no spread) e a lombada por cima da página (`.lombada`: leve à esquerda no celular; no PC, cada página desenha a sua metade da sombra do meio do spread). Os antigos `--s-pagina` e `--s-lombada` saíram na Fase 13.
- `--s-flutuante`: `0 6px 20px rgb(28 26 23 / .22)`. Botão do chat e barra do carrinho.
- `--s-folha`: `0 -8px 32px rgb(28 26 23 / .18)`. Folha que sobe de baixo, gaveta lateral.
- Cartões do painel não têm sombra, só borda `--linha`.

**Movimento**:
- Só em resposta a uma ação: virar página, abrir folha, adicionar ao carrinho. Nada se mexe sozinho.
- Durações: `--m-rapido` 150ms (pressão de botão, troca de cor), `--m-medio` 280ms (folha, gaveta, deslizar). A virada de página é a de revista de 2026-12-02, de 600ms numa página e 800ms no spread do PC (`pages/revista.md` seção 3); os tokens `--m-pagina` e `--m-folha-pc` da virada 3D saíram na Fase 13.
- Curva padrão: `cubic-bezier(.3,.7,.2,1)`.
- Só animar `transform` e `opacity`.
- `prefers-reduced-motion: reduce` vira troca instantânea ou fade de 120ms.

## 5. Componentes

Nomes em pt-BR, como no resto do código. Detalhes da Banca, da capa e da página de produto estão em `pages/revista.md`.

### 5.1 Selo de status (pílula)
- Desde 2026-12-01: pílula arredondada (`--r-pilula`), sem a ponta chanfrada nem o furo da antiga etiqueta de roupa.
- Padding de 4px/9px, `--t-etiqueta` (Jost 500 12/1.2), sem quebra de linha, cores da seção 2.2.
- Textos exatos: "Disponível", "Últimas 3 unidades" (com 1: "Última unidade"), "Esgotado", "Volta em breve".
- Na revista, o selo aparece ao lado de "Tamanho", com o status do tamanho escolhido. No carrinho e no chat, ao lado do item.

### 5.2 Seletor de cor
- Bolinhas de 28px com a cor da amostra, borda interna de 1px `rgb(28 26 23 / .15)` (para o branco e o creme aparecerem) e área de toque de 44px.
- Selecionada: anel de 2px `--tinta` com folga de 2px. O nome da cor aparece escrito ao lado do rótulo ("Cor: Preta").
- Cor com todos os tamanhos esgotados continua tocável, com um traço diagonal fino `--tinta-3` por cima.
- Trocar a cor troca as fotos (fade de 150ms) e atualiza o status dos tamanhos.

### 5.3 Seletor de tamanho
- Na página de produto da revista, desde 2026-12-04, vale a quantidade em cada tamanho (`pages/revista.md`, seção 6).
- Pílulas de no mínimo 44×44px, Jost 500 16px, borda 1px `--borda-campo`, fundo `--papel`.
- Selecionado: fundo `--tinta`, texto `--papel`.
- Esgotado ou Volta em breve: texto `--tinta-3` riscado, fundo `--mesa`, sem borda. Continua tocável, para mostrar o selo ("Volta em breve"), mas o botão Adicionar fica desabilitado.
- "Últimas X" ou "Última unidade": um ponto de 6px terracota no canto superior direito da pílula. O selo completo aparece ao selecionar.
- Grade com quebra de linha. Nada de rolagem horizontal.

### 5.4 Botões
| Tipo | Visual | Uso |
|---|---|---|
| Principal | pílula, fundo `--destaque`, texto `--sobre-destaque`, Jost 600 16px, altura 52px | Adicionar, Enviar pedido |
| Secundário | pílula, borda 1px `--tinta`, texto `--tinta`, altura 48px | Ver carrinho, Continuar escolhendo |
| Texto | só texto `--tinta` sublinhado | Desfazer, Ver mais, Remover |
| Positivo (painel) | pílula, fundo `--ok-fundo`, texto `--ok`, altura 48px | Publicar na revista |
| Perigo (painel) | pílula, borda e texto `--erro` | Suspender loja, Apagar categoria, Apagar produto, botão que confirma no diálogo |
| Perigo em texto (painel) | só texto `--erro` sublinhado | Cancelar pedido, Apagar cor |

- O botão Adicionar leva o preço dentro, como na referência: "Adicionar · R$ 39,90". O preço vai à direita, com uma divisória vertical fina.
- Desabilitado: opacidade .45, motivo escrito embaixo ("Escolha um tamanho", "Faltam 4 peças para o pedido mínimo de 12").
- Pressionado: `scale(.98)` por 150ms. Foco: anel `--foco`.
- Preço sempre no formato brasileiro, com `Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })`.

### 5.5 Cabeçalho da revista
- Altura de 56px, fundo `--mesa` (fora da página). À esquerda, o botão "‹ Revistas" (volta à Banca; some quando a loja tem uma revista só). No meio, o logo da loja (até 32px de altura) ou o nome em Bodoni 600 20px.
- À direita, o botão Sumário (ícone de lista) e a sacola com contador (círculo de 20px em `--destaque` / `--sobre-destaque`, que some com o carrinho vazio).

### 5.6 Barra do carrinho (fixa embaixo)
- Aparece com a primeira peça e sobe em 280ms.
- Ganha **espaço próprio entre a página e o rodapé**: a página encolhe 68px para abrir espaço, uma vez só. Assim a barra nunca cobre o botão Adicionar nem as setas. Margem lateral de 12px, pílula de 56px, fundo `--destaque`, `--s-flutuante`.
- Conteúdo: "3 peças · R$ 139,70" à esquerda e "Ver carrinho" à direita.
- Abaixo do pedido mínimo: a linha de apoio "Faltam 4 peças para o pedido mínimo" aparece dentro da barra, em 14px.
- Desktop: some, porque a gaveta abre pela sacola. Um aviso "Adicionado" de 3s aparece junto da sacola.
- **Na revista (Fase 13, protótipo `revista-prototipo.html`), vale a barra de papel:** faixa de 64px (mais a área segura do aparelho) entre a página e a borda da tela, em `--papel` com `border-top` `--linha` e uma sombra leve para cima. À esquerda, "1 peça · R$ 129,90" em Jost 500, com a linha "Faltam…" embaixo quando houver pedido mínimo. À direita, o botão contornado "Ver carrinho" (44px, borda `--tinta`, ícone de sacola). A faixa inteira abre o carrinho. A página continua encolhendo para a barra nunca cobrir nada.

### 5.7 Carrinho (folha / gaveta)
- Celular: folha que sobe de baixo até 92% da altura, com puxador, `--r-folha` e `--s-folha`. Fecha arrastando para baixo, pelo X ou tocando fora.
- Desktop: gaveta lateral à direita de 420px.
- O fundo atrás escurece com `rgb(28 26 23 / .4)`.
- Item: miniatura 64×80 (proporção 4:5), nome em Jost 600, "Preta · M", etiqueta de status, controle de quantidade (− 2 +, botões de 44px; o + para no disponível) e preço da linha.
- O resumo fica fixo no pé: total de peças, total em R$, aviso de pedido mínimo e botão Principal "Enviar pedido".
- Vazio: "Seu carrinho está vazio" + botão Secundário "Voltar para a revista".
- Envio: formulário na mesma folha (nome e WhatsApp obrigatórios, cidade/UF e observação opcionais). O botão diz "Enviar pelo WhatsApp".

### 5.8 Tela "o que mudou"
- Folha (celular) ou modal central de 480px (desktop) que substitui o formulário de envio.
- Título em Bodoni: "Algumas peças mudaram enquanto você escolhia".
- Lista dos itens afetados. Cada linha tem miniatura, "Blusa Laço · Preta · M" e a mudança escrita:
  - "Você pediu 3, restam 2. Ajustamos para 2."
  - "Esgotou. Removemos do carrinho." (com a etiqueta Esgotado)
  - "O preço mudou de R$ 39,90 para R$ 42,90."
- Novo total embaixo, botão Principal "Enviar pedido ajustado" e botão Texto "Voltar ao carrinho".
- Se o pedido ficar abaixo do mínimo depois do ajuste, o botão fica desabilitado com o motivo escrito.

### 5.9 Assistente: botão flutuante e conversa
- Botão (Fase 13, protótipo; D2): balão Lucide `MessageSquare` (32px, traço 1,25) com "IA" dentro (12px, 600), em `--destaque` com `--sobre-destaque`, sem brilho de IA (2026-12-04: o de papel sumia ao lado do Adicionar). No celular não há rodapé: círculo de 48px com `--s-flutuante`, flutuando sobre a página na linha do Adicionar, que encurta para ele caber (ver `pages/revista.md` seção 2). No PC, círculo de 52px no canto inferior direito, **na linha do rodapé da revista**, que deixa esse canto livre (setas e indicador ficam agrupados à esquerda). Fica abaixo da barra do carrinho, sem sobrepor nada. `aria-label="Conversar com a assistente de IA"`. Na primeira peça aberta na visita, a frase "Ficou com dúvida? Pergunte à IA" aparece acima do botão (no PC, ao lado) por 6s, em `--tinta`, sem receber toques.
- Conversa:
  - Celular: folha de 92%.
  - Desktop: painel lateral de 400px, que pode conviver com a revista.
  - Título "Assistente da <loja>".
- Balões:
  - cliente: à direita, fundo `--tinta`, texto `--papel`;
  - assistente: à esquerda, fundo `--branco`, borda `--linha`, texto `--tinta`;
  - raio de 16px, `--t-apoio` 15px.
- **Cartão de produto** (montado pelo front a partir dos IDs das ferramentas, nunca do texto da IA):
  - linha horizontal: foto 72×90, nome em Jost 600, preço, etiqueta de status;
  - dois botões: Secundário pequeno "Ver na revista" (folheia até a página) e Principal pequeno "Adicionar" (altura 40px);
  - fundo `--branco`, `--r-campo`, borda `--linha`;
  - vários cartões empilham na vertical.
- Aviso de ação: "Adicionado: Blusa Laço · Preta · M" com o botão Texto "Desfazer". Fica 6s, no fundo suave do destaque.
- Campo de mensagem fixo embaixo: 16px, contador a partir de 400 de 500 caracteres, botão enviar de 44px.
- Limite atingido: "Chegamos ao limite de conversa por hoje. Você pode continuar pela revista ou falar com a loja no WhatsApp." + botão WhatsApp.
- "Digitando": três pontos `--tinta-3` pulsando (a única animação contínua, só enquanto espera resposta).

### 5.10 Sumário da revista
- Gaveta que abre pela esquerda (ícone no cabeçalho), no celular e no PC, com os produtos da revista aberta: miniatura, nome, preço e selo "Esgotado" quando for o caso.
- No topo, "Ver todas as revistas" volta à Banca.
- O produto da página atual ganha uma barra de 3px em `--destaque` à esquerda.
- Tocar vira direto para a página do produto, sem animar página por página.

### 5.11 Formulários (cadastro, login, painel, admin, envio do pedido)
- Rótulo acima do campo (Jost 500 14px `--tinta`), nunca só placeholder.
- Campo com altura de 48px, fundo `--branco`, borda 1px `--borda-campo`, `--r-campo`, texto 16px. Foco: borda `--tinta` + anel `--foco`.
- Ajuda abaixo em 14px `--tinta-2`. Erro abaixo em 14px `--erro`, com ícone, e borda `--erro`.
- A mensagem de erro diz o que fazer: "Use só letras minúsculas, números e hífen".
- Campo obrigatório sem asterisco solto: os opcionais levam "(opcional)" no rótulo.
- Formulário em uma coluna, até 480px de largura. Botão de enviar no fim, largura total no celular.
- Campos específicos:
  - WhatsApp: `inputmode="tel"` com máscara "(11) 98888-7777";
  - preço: `inputmode="decimal"` com "R$" fixo à esquerda;
  - estoque: `inputmode="numeric"`.

### 5.12 Painel e admin
- Fundo `--papel` (também nas abas de baixo), conteúdo em cartões `--branco` (borda `--linha`, `--r-cartao`, sem sombra): números do resumo, Para repor, cada produto, a lista de pedidos, os blocos da Loja e o menu Mais (atualizado em 2026-12-04). Ícone em `--menu` antes do texto nos números, atalhos e botões de ação. O resumo só mostra números reais da loja.
- Título da tela em Bodoni 600 (`--t-titulo`), o resto em Jost. Cor de ação: no painel, a **cor de destaque da loja** (2.3); no admin, sempre **caramelo** (`#C29A6B` com texto `--tinta`).
- Celular:
  - cabeçalho de 56px em `--menu`, com onda embaixo: logo Catalogou em negativo à esquerda, nome da loja à direita;
  - navegação inferior fixa com até 4 itens (Pedidos, Produtos, Loja, Mais), ícone + rótulo, item ativo com o ícone preenchido e a barra em `--menu`;
  - listas em linhas com toque de 56px (não tabelas).
- `--menu` (`CORES_MENU`, em `src/lib/cores.ts`) é a cor da loja, escurecida quando preciso para o branco ter 7:1 em cima. Muda junto com a cor de destaque.
- Desktop: barra lateral de 240px em `--menu`, com curva `--areia` (`#EAD7BC`) no pé (logo no alto, "Loja" sobre o nome, os 4 itens o ativo em `--areia`, e, no pé, o link "Ver minha revista" só com a loja aprovada) e tabelas simples com cabeçalho em Jost 500 14px `--tinta-2` e divisórias `--linha`.
- Status de pedido em pílula, com as mesmas cores e textos da 5.1 (atualizado em 2026-12-03):
  - Pendente: âmbar `#7A5300` sobre `#F6EBCF`;
  - Confirmado: musgo;
  - Cancelado: cinza;
  - Expirado: cinza com texto "Expirado · reativar até 18/11 14h".
- Apagar fica longe da ação positiva: no fim da tela, depois de um fio.
- Aviso que some (5 s, no alto da tela, fundo `--tinta`): só para confirmar publicar e tirar da revista, com a situação sempre visível na pílula. Erro nunca some sozinho.
- Sem animação além da abertura de folhas e menus.
- Estado vazio sempre com a próxima ação: "Nenhum produto ainda" + "Cadastrar produto".

### 5.13 Ícones
- Lucide (traço de 1,5px, tamanho de 24px; 20px dentro de botões), importando só os ícones usados.
- Ícone sozinho sempre com `aria-label`.

## 6. Mobile primeiro e desempenho (4G)

**Pontos de quebra**: base 0–767 (celular, 1 página) · `md` 768–1023 (tablet, 1 página grande e centralizada) · `lg` ≥ 1024 (2 páginas lado a lado).
- Desenhar e testar primeiro com 360×740.
- Usar `100dvh` (não `100vh`) e `env(safe-area-inset-*)`.

**Orçamento de desempenho** (medido no Lighthouse, perfil celular, 4G lento):
| Item | Limite |
|---|---|
| Fontes | 2 famílias, ≤ 80 KB woff2 no total, subset latin. Se Bodoni Moda variável estourar, usar só o peso 500 estático |
| Foto na revista (celular) | servida em ~800px de largura, WebP, ≤ 120 KB cada |
| Foto na revista (desktop) | ~1200px, ≤ 200 KB |
| Miniatura (carrinho, chat) | 160px, ≤ 15 KB |
| Páginas carregadas | a atual + 1 de cada lado. O resto é `loading="lazy"` |
| JS da revista | ≤ 120 KB comprimido na primeira carga. O chat e o carrinho carregam só quando abertos |
| LCP (capa visível) | ≤ 2,5 s |
| CLS | ≤ 0,05: toda foto com `width`/`height` ou `aspect-ratio` reservados |

- Fotos com proporção fixa de **4:5** (retrato de moda), `object-fit: cover`.
- No envio, o painel abre a tela **"Ajustar foto"** antes de reduzir a imagem, com duas opções: **Recortar** (a lojista arrasta uma moldura 4:5 e escolhe o que aparece) e **Foto inteira** (a foto toda cabe no 4:5 e as sobras são preenchidas com a mesma foto desfocada, gravada no arquivo). A foto já chega pronta em 4:5, então a revista não muda. As miniaturas do painel também aparecem em 4:5.
- Enquanto carrega, o espaço fica com a cor `--mesa` e um placeholder borrado de 16px (se a Fase 3 gerar) ou cor lisa.
- Na Banca, só a primeira capa tem `fetchpriority="high"`; as duas primeiras carregam sem `loading="lazy"` e as outras com. Dentro da revista, a capa da revista aberta. Nenhuma outra tem `fetchpriority="high"`.

## 7. Acessibilidade
- Contraste conforme as tabelas da seção 2. Qualquer cor nova precisa ser medida antes de entrar.
- Foco visível em tudo (`:focus-visible`, anel `--foco`). A revista funciona com o teclado: ← → viram a página, Esc fecha folhas.
- Folhas e gavetas prendem o foco enquanto abertas e devolvem o foco ao botão que as abriu.
- Revista: cada página é um `<section aria-roledescription="página" aria-label="Página 5 de 32: Blusa Laço">`, e a troca é anunciada numa região `aria-live="polite"`.
- Status nunca só por cor. O texto alternativo de cada foto é "Blusa Laço, cor Preta, foto 1 de 3".
- Zoom do navegador liberado (sem `maximum-scale`).

## 8. Tom dos textos
- **Cordial e direto, tratando por "você"**, sem gírias, sem "amiga", sem ponto de exclamação em excesso.
- Verbo de ação nos botões, e a mesma ação mantém o mesmo nome no fluxo inteiro: "Adicionar" → aviso "Adicionado"; "Publicar" → "Publicado". Só diga que aconteceu depois que aconteceu: o pedido criado ainda "Falta enviar no WhatsApp".
- Erro explica o que houve e o que fazer, sem pedir desculpas: "Esse tamanho esgotou. Escolha outro tamanho".
- Números em formato brasileiro: R$ 1.234,90 · 18/11 às 14h · (11) 98888-7777.
- Exemplos-chave:
  - "Escolha o tamanho"
  - "Faltam 4 peças para o pedido mínimo de 12"
  - "Últimas 2 unidades"
  - "Algumas peças mudaram enquanto você escolhia"
  - "Seu carrinho está vazio"

## 9. Tokens no código (Tailwind 4)

Os tokens viram variáveis em `src/app/globals.css` via `@theme`. Exemplo do formato esperado (a Fase 5 implementa):

```css
@theme {
  --color-papel: #FAF8F4;
  --color-mesa: #ECE9E4;
  --color-tinta: #1C1A17;
  --color-tinta-2: #57524B;
  --color-tinta-3: #69635A;
  --color-linha: #D9D3CA;
  --color-borda-campo: #8C857A;
  --color-erro: #A12A1F;
  --color-foco: #1F5FBF;
  --font-titulo: var(--font-bodoni), Georgia, serif;
  --font-texto: var(--font-jost), system-ui, sans-serif;
  --radius-etiqueta: 3px;
  --radius-campo: 8px;
  --radius-folha: 20px;
}
/* cor da loja: definida no layout da revista, a partir do nome salvo na loja */
[data-destaque="vinho"] { --destaque: #6D1F35; --sobre-destaque: #FFFFFF; }
```

Demonstração visual dos tokens e componentes: `design-system/catalogo-loja/demo.html` (abrir no navegador).
