# Página: revista pública (`/<slug>` e `/<slug>/<revista>`)

Tem prioridade sobre o `MASTER.md` nesta página. Tokens e componentes seguem o MASTER.

Revisado em 2026-11-29 para a Fase 9. Muda a **estrutura**: uma revista por categoria, biblioteca em carrossel de pilhas, botão "‹ Revistas" e sumário em gaveta. **A identidade visual continua a do MASTER** (papel, Bodoni, Jost) e **a página de produto continua como está**, com dois consertos (seção 6).

**Revisado em 2026-12-01 para a Fase 13.** A revista ganhou visual novo, aprovado no protótipo `design-system/catalogo-loja/propostas/fase-13/revista-prototipo.html`. Quando este documento e o protótipo divergirem em detalhe visual (medidas, sombras, cores), vale o protótipo. Mudam as seções 2 (moldura), 3 (virada de página), 5 (Banca) e 6 (página de produto). O produto passa a se chamar **Catalogou**: onde está "Feito com Catálogo Loja", leia "Feito com Catalogou".

## 1. Estrutura e ordem

### 1.1 Revistas
- Uma revista por categoria, mais duas automáticas:
  - **Destaques**: vira "coleção", com título editável pela lojista (ex.: "Coleção Inverno"). Os produtos continuam sendo os marcados com a estrela de destaque.
  - **Novidades**: produtos publicados nos últimos 14 dias. Título fixo.
- Ordem: Destaques, Novidades e depois as categorias na ordem do painel.
- Revista vazia não aparece. Um produto aparece em todas as revistas em que se encaixa.
- Ordem dos produtos: Destaques e categorias na ordem atual; Novidades do mais novo para o mais antigo.

### 1.2 Dentro de uma revista
Capa → produtos → página final. Não existe mais página de abertura de seção, nem as páginas em branco que ela criava no PC.

- **Página final** (Fase 13: centralizada, como no protótipo): nome da loja em Bodoni 500 28px, "Ficou com dúvida sobre alguma peça? Fale direto com a loja.", o botão secundário "Chamar no WhatsApp", "Informações da loja" (se preenchido), o cartão **"Próxima revista"** (capa pequena, título e modelos da próxima; a última revista leva à primeira) e o link "Feito com Catalogou" para a home, em `--tinta-3` 13px. No PC: se a página final cair à esquerda, o cartão ocupa sozinho a página da direita, que ficaria em branco, no layout de capa da próxima (foto na altura toda junto da lombada e a legenda ao lado); se cair à direita, o cartão fica dentro da própria página final, como no celular. Assim os pares de páginas do folhear no PC continuam fechando.

### 1.3 Endereços
- `/<slug>` abre a Banca (seção 5). Loja com uma revista só abre direto nela.
- Cada revista tem endereço gerado do nome: `/<slug>/destaques`, `/<slug>/novidades`, `/<slug>/conjuntos-de-short`. Nome repetido ganha "-2".
- Endereço de revista que não existe mais cai na Banca. O link antigo `/<slug>?p=5` também cai na Banca.
- Produto aberto pela assistente vai para a revista da categoria dele, na página dele.

## 2. Moldura

**Fase 13 (2026-12-01), no celular e no tablet:** cada produto é **uma página única** na altura da tela, como no PC. A página de papel tem 3 folhas empilhadas de cada lado (só `box-shadow`) e uma lombada leve à esquerda, desenhada por cima da página inteira. Ela envolve foto, informações e Adicionar. As setas ficam sobre o meio da foto e somem quando as informações sobem (seção 6). (Ajustes de 2026-12-02: os pontos de página saíram; a página atual aparece como "N de T" no cabeçalho.) A etiqueta "5 de 32" sai. "Feito com Catalogou" aparece só na página final. No PC, o spread de duas páginas continua, e cada página tem foto e informações da peça lado a lado.

- Fundo da tela: `--mesa`. Cabeçalho de 56px (MASTER 5.5) fora da página: "‹ Revistas" à esquerda, nome da loja no meio, sumário e sacola à direita.
- **Celular (< 768px)**: 1 página por vez, largura total menos 12px de cada lado. A altura vai do cabeçalho até embaixo (`100dvh − 56px`), menos 64px quando a barra do carrinho aparece. A página tem `--papel`, as folhas empilhadas (`folhas-cel`) e a lombada leve à esquerda (`.lombada`), como no bloco da Fase 13 acima e no MASTER 4 (Sombra).
- **Tablet (768–1023px)**: 1 página, até 560px de largura, centralizada.
- **Desktop (≥ 1024px)**: spread de 2 páginas lado a lado (Fase 13, valores do protótipo): cada página com até 640px de largura, deixando 92px de cada lado para as setas, e altura de pelo menos 1,2 × a largura ou 640px, o que for maior (era 1,12; assim quase todas as páginas têm a mesma altura, e a de baixo não aparece fora da de cima na virada), limitada pela área entre o cabeçalho e o rodapé. As laterais mostram só o fundo da mesa. Folhas empilhadas do lado de fora de cada página e a lombada no meio. A capa aparece sozinha à direita, como livro fechado. Em notebook (janela de até 760px de altura, com mouse; variante `baixa:`), a página do produto fica mais compacta: foto com 42% da página, − e + de 36px e título de 18px, para os tamanhos aparecerem sem rolar.
- **Rodapé da revista, só no PC** (72px, fora da página):
  - à esquerda, o grupo "‹ 5 de 32 ›", como hoje (setas de 44px com ícone `--tinta`; indicador em Jost 500 14px `--tinta-3`);
  - no meio, as abas com os títulos das revistas, com a atual destacada; se não couberem, rolam na horizontal;
  - o canto direito fica livre para o botão da assistente (MASTER 5.9).
- **Celular, sem rodapé** (decidido em 2026-11-27): a página vai até embaixo.
  - **Ajustes de 2026-12-02:** sem pontos de página (na base da foto, pareciam bolinhas de foto). A página atual aparece como "N de T" ("2 de 11") no cabeçalho, logo abaixo do nome da loja, em 12px `--tinta-2`, no mesmo lugar em todas as páginas (capa e final incluídas). É decorativo; quem anuncia a página ao leitor de tela é a região `aria-live`. No PC, o rodapé já mostra "2–3 de 11", e o cabeçalho não repete.
  - Setas à vista: círculos de papel de 34px, com área de 44px, sobre o meio da foto (na capa e na final, no meio da página). Somem na primeira e na última página e quando as informações sobem.
  - O botão da assistente flutua no canto inferior direito. Na página de produto, fica na linha do Adicionar, que encurta para ele caber. Na capa, só aparece depois que a dica de folhear some.
- Com itens no carrinho, a barra do carrinho (MASTER 5.6, barra de papel da Fase 13) ocupa uma faixa de 64px abaixo da página, em `--papel` com `border-top` `--linha`: o total à esquerda e o botão contornado "Ver carrinho" à direita.
- No desktop, as setas também aparecem grandes nas laterais do spread, fora das páginas.
- **Botão "‹ Revistas"** volta à Banca com a capa da revista atual à vista e com o foco. O voltar do celular faz o mesmo. Virar página não cria entrada no histórico, então o voltar nunca anda página por página.

## 3. Virada de página

**Ajustes de 2026-12-02 (teste no celular): virada de revista, substitui o primeiro item do bloco da Fase 13.** A virada leve era rápida, girava ao contrário e fazia movimentos diferentes na ida e na volta.
- **Celular e tablet (página única):** a página fica presa na lombada da esquerda (`transform-origin: 0 50%`, perspectiva de 1400px).
  - Avançar: a página atual fica por cima e gira de `rotateY(0)` a `rotateY(-90deg)`; a borda direita vem em direção à leitora e vai para a esquerda. A próxima fica parada por baixo, inteira (opacidade 1) desde o começo. A folha que gira não esmaece; só some quando chega de lado.
  - Voltar: o espelho. A anterior vem por cima de `rotateY(-90deg)` a `rotateY(0)`, e a atual fica parada por baixo.
  - **600ms** nos dois sentidos, com a curva simétrica `cubic-bezier(.45,.05,.35,1)`. Sem atraso de um lado só.
- **PC (spread):** avançar gira a página da direita na lombada central de 0 a -90° e, em seguida, a nova página da esquerda de 90° a 0; voltar é o espelho, com a da esquerda girando primeiro. As duas metades somam **800ms** nos dois sentidos, e o spread de baixo fica parado.
- Com `prefers-reduced-motion: reduce`: só esmaece, em 120ms, sem girar.
- Sem sombra sobre a página de baixo durante a virada (era opcional).

**Fase 13 (2026-12-01): virada leve, substitui 3.1 e 3.3.**
- ~~A página que sai gira um pouco na lombada e some, e a nova entra deslizando de leve, em cerca de 260ms.~~ Substituído pelo bloco de 2026-12-02 acima.
- **Não segue o dedo:** o deslizar é decidido no fim do gesto, com mais de 40px e mais andado para o lado que para cima ou para baixo (|dx| > |dy|). No celular, o toque decide nos primeiros 6px se é de virar ou de rolar, e nunca faz os dois (ajuste de 2026-12-02: o arco rolava e virava ao mesmo tempo). Começo com até 60° de inclinação (|dy| ≤ 1,7 × |dx|) é de virar: a revista segura a rolagem, e o fim do gesto decide pela regra acima; o polegar em arco cai aqui. Começo mais em pé é de rolar: rola e não vira. A animação pode ser interrompida por uma nova virada.
- Sem plano B por aparelho. A virada de 2026-12-02 continua barata: só `transform` (giro 3D de uma folha por vez) e `visibility` mudam, sem esmaecer nem repintar, com no máximo 3 páginas montadas. A medida de 0 a 1 quadro perdido (4G simulado, CPU 4× mais lenta) era da virada leve de 260ms e ainda não foi refeita para a de 600ms; conferir no iPhone dela.
- Com `prefers-reduced-motion: reduce`: fade de 120ms, sem girar.
- Continuam valendo 3.2 (gestos) e 3.4 (desempenho), mas sem o `?p=5` obrigatório, que fica para o plano decidir.

O texto abaixo é o da Fase 9, mantido como histórico.

### 3.1 Comportamento
- A página gira no eixo da lombada (`rotateY`), com `perspective: 2400px` no contêiner (quanto maior, menos a borda que vira "cresce" para fora da moldura).
  - Celular: a lombada é a borda esquerda, e a página atual gira para a esquerda revelando a próxima, que já está renderizada por baixo.
  - Desktop: a página da direita gira sobre a lombada central. A frente é a página atual da direita, o verso é a próxima página da esquerda (duas faces com `backface-visibility: hidden`).
- **Segue o dedo**: no arraste horizontal, o ângulo é proporcional ao deslocamento (`ângulo = −180° × dx / largura da página`). Ao soltar, a virada completa se o arraste passou de 35% da largura **ou** a velocidade passou de 0,5 px/ms. Senão, a página volta.
- Duração para completar: `--m-pagina` (450ms) numa página só, `--m-folha-pc` (800ms) nas duas páginas do PC, proporcional ao que falta, curva `cubic-bezier(.3,.7,.2,1)`.
- **Luz e sombra durante a virada**:
  - um degradê sobre a página que gira, com opacidade `sin(ângulo) × .25`;
  - uma sombra projetada sobre a página de baixo, com opacidade `sin(ângulo) × .2`.
  - Só `opacity` e `transform` mudam.
- Outros modos de virar: seta ‹ ›, toque nos 20% laterais da página e teclas ← →. Todos fazem a mesma animação completa.
- Voltar é o espelho: a página anterior gira de volta.

### 3.2 Gestos que não podem brigar
- **Arraste horizontal em qualquer lugar da página = virar página.** Nenhum elemento novo da revista pode usar arraste horizontal. Por isso as fotos da cor **não trocam por arraste** na página: quando a cor tem 2 ou mais fotos, as bolinhas de foto na base dela trocam a foto com um toque (seção 6), e no visor de tela cheia o arraste passa entre as fotos e a pinça dá zoom.
- Viram a página as setas, o deslizar, as teclas ← → e o sumário. Não há zona lateral de virar. Tocar na foto não faz nada: o visor abre só pelo ícone de expandir (ajustes de 2026-12-02).
- Tocar num botão da página (tela cheia, cores, tamanhos, "Ver mais", Adicionar, assistente) ou na barra do carrinho nunca vira a página.
- Arraste vertical rola o conteúdo da página, se ele não couber (telas baixas). Rolar ou virar é decidido no começo do gesto, e virar ou não, no fim (seção 3).
- Não existe deslizar entre revistas: a Banca (seção 5) mostra todas as capas de uma vez. Dentro da revista aberta, deslizar sempre vira a página.

### 3.3 Plano B leve (deslizar)
Usar o deslizar simples (`translateX`, `--m-medio`, a próxima página entra pelo lado) quando:
- `navigator.deviceMemory <= 2` **ou** `navigator.hardwareConcurrency <= 4`, este só quando o navegador informa `deviceMemory` (o Safari do iPhone não informa e reduz os núcleos por privacidade, então ali vale só a medida abaixo); ou
- a primeira virada medir mais de 3 quadros perdidos (vira deslizar até recarregar).

Com `prefers-reduced-motion: reduce`: troca instantânea com fade de 120ms, sem virar nem deslizar.

### 3.4 Desempenho
- Montar no DOM só a página atual e uma de cada lado (no desktop, os spreads vizinhos). As outras são marcadores vazios.
- `will-change: transform` só durante o arraste/animação; remover ao terminar.
- Sem biblioteca de flipbook: CSS transform + Pointer Events, num componente cliente isolado.
- A URL acompanha a página com `?p=5` no endereço da revista (`/<slug>/novidades?p=5`, via `history.replaceState`, sem recarregar), para a cliente compartilhar ou voltar ao mesmo ponto.


## 4. Capa da revista
- A foto escolhida pela lojista na tela "Revistas" do painel, entre as fotos dos produtos daquela revista. Padrão: a primeira foto do primeiro produto. Sangra a página toda (`object-fit: cover`). Um degradê `rgb(28 26 23 / .55) → transparent` vai da base até 45% da altura.
- No alto, o nome da loja em Bodoni 600 20px, cor `--papel`. Nunca o logo: um logo com fundo vira um bloco branco sobre a foto. O logo fica no cabeçalho.
- Na base, sobre o degradê, alinhado à esquerda: o título da revista em Bodoni 500 `--t-capa`, cor `--papel`, e abaixo "12 modelos" em Jost 400 16px.
- **Sem foto disponível** (nenhum produto da revista tem foto): fundo `--destaque`, com o título da revista em Bodoni 500 `--t-capa`, cor `--sobre-destaque`, centralizado verticalmente e alinhado à esquerda.
- Dica de folhear:
  - **Celular, em toda visita** (ajuste de 2026-12-02: a dica de uma vez só não servia para a cliente que volta semanas depois). Toda vez que a capa está à vista, o canto inferior direito dobra até 80px, **2 vezes, e para** (0,6s de espera e ciclos de 2,8s). Se a cliente continua na capa 5s depois sem virar, o canto dobra mais 2 vezes. Acima do título, a pílula (`--tinta` 75%, 14px) "Deslize para folhear" fica na capa. Nada bloqueia toques. Enquanto o canto dobra, o botão da assistente (no mesmo canto) espera. Não usa a tela escurecida do PC: ajuda que cobre a tela a cada visita vira algo que se fecha sem ler (NN/g, tutoriais e instruções sobrepostas), e a animação que aparece sempre fica curta.
  - **PC, só na primeira revista aberta** (localStorage, chave `revista-dica-vista`): o fundo escurece (`--tinta` 68%), a seta lateral direita ganha um círculo `--mesa` acima do fundo e uma seta de caneta branca (Caveat) aponta para ela, com "Clique na seta para folhear" e "ou arraste a página, ou use ← →". Qualquer clique ou tecla fecha; clicar na seta também vira a página.
  - **Movimento reduzido:** o canto fica levantado parado (56px) enquanto estaria dobrando, e a seta já aparece desenhada.

## 5. Banca (`/<slug>`)

Escolhida em 2026-12-01 (opção B de `design-system/catalogo-loja/propostas/fase-13/loja-publica.html`), no lugar do carrossel de pilhas. Todas as capas da loja lado a lado, como numa banca. Loja com uma revista só abre direto nela; loja sem nenhuma revista mostra o aviso de loja vazia.

```
┌──────────────────────────┐
│ [logo]                   │  logo (se houver), até 32px
│ Rondo Wear      [sacola] │  nome da loja grande e sacola
│ 4 revistas. Toque numa   │
│ capa para folhear.       │
│  ┌────────┐  ┌────────┐  │
│  │Novidad.│  │Conjunt.│  │  capas de papel com folhas:
│  │ foto   │  │ foto   │  │  título, foto 4:5 e "N modelos"
│  │2 model.│  │1 modelo│  │
│  └────────┘  └────────┘  │
│  ┌────────┐  ┌────────┐  │
│  …                       │
│ ──────────────────────── │  fio de prateleira
│ Fale com a loja          │
│ Tire dúvidas sobre…      │
│ [ Chamar no WhatsApp ]   │
│   Feito com Catalogou    │
└──────────────────────────┘
```

- **Fundo**: `--papel`.
- **Topo**: o nome da loja é o `h1`, em Bodoni 500 40px (52px no PC), com a sacola à direita. Se a loja tem logo, ele aparece **acima** do nome, com até 32px de altura. Sem "‹ Revistas" e sem sumário, porque a cliente já está na Banca.
- **Frase**: "N revistas. Toque numa capa para folhear." no celular e "N revistas. Clique numa capa para folhear." com mouse ou tela larga (variante `pc:`), em `--tinta-2` 15px (16px no PC).
- **Grade**: 2 colunas no celular e 4 no PC; com mais revistas, a página rola. Cada capa é uma folha de papel com as folhas empilhadas dos lados e a lombada leve (valores do protótipo), com:
  - o título da revista em Bodoni 500 19px (22px no PC), centralizado;
  - a foto da capa em 4:5, recortada a partir do alto; sem foto, um quadro `--destaque` com o título;
  - "N modelos" (ou "1 modelo") em `--tinta-2` 13px.
- Cada capa é um link para `/<slug>/<revista>` com o nome "Abrir revista <título>, N modelos". Com JavaScript, abre sem recarregar a página (o histórico guarda a marca de "aberta pela Banca", seção 2).
- **Contato**: no celular, abaixo das capas, depois de um fio de prateleira (`--linha`); no PC, numa coluna de 340px à direita, com `border-left` `--linha`. Título "Fale com a loja" (Jost 600 16px), o texto "Tire dúvidas sobre peças, tamanhos e envio direto com a <loja>." e o botão secundário "Chamar no WhatsApp" (`wa.me`, em nova aba), largura total.
- **Pé**: o link "Feito com Catalogou" para a home, em `--tinta-3` 13px.
- **Voltar de uma revista** ("‹ Revistas" ou o voltar do navegador): a capa da revista que estava aberta fica no centro da tela e recebe o foco.
- **Loja vazia**: fundo `--papel`, o nome da loja, "Ainda não há peças publicadas." e o botão "Chamar no WhatsApp".
- **Prioridade das fotos**: só a primeira capa carrega com `fetchpriority="high"`; as duas primeiras (a primeira linha do celular) carregam sem `loading="lazy"`; as outras, com `loading="lazy"`. Só a versão de 800px. Lighthouse no celular: nota ≥ 85 e LCP ≤ 2,5 s.
- O botão da assistente na Banca fica para decidir quando ela estiver no ar.

## 6. Página de produto

**Fase 13 (2026-12-01): foto grande com as informações subindo por cima (modo B), no celular e no tablet.**

```
┌──────────────────────────┐
│ FOTO 4:5 inteira    [⤢]  │  ← botão do canto: foto em tela cheia
│        (fica parada)     │
│        ( • ○ ○ )         │  ← bolinhas de foto (2 fotos ou mais na cor)
├──────────────────────────┤
│          ───             │  alça: dica de arrastar para cima
│ NOME DO PRODUTO          │
│ Descrição…               │  ↑ ao arrastar, esta folha sobe por cima da foto
├──────────────────────────┤
│ [ Adicionar │ R$ 220 ][?]│  fixo no pé, com o botão da assistente
└──────────────────────────┘
```

- **Ao abrir a página**, a foto aparece no maior tamanho que deixe à vista a alça, o nome e o começo da descrição (166px acima do pé da página, contando a linha do Adicionar). A foto fica no máximo em 4:5, que é a foto inteira. No celular comum (390×844, com a barra do carrinho), aparece 100% da foto; no pequeno (360×640), 80%.
- **Ao arrastar para cima**, as informações (folha de papel com sombra leve no topo) sobem por cima da foto, que fica parada (`position: sticky`), e mostram cor e tamanhos. O arraste do dedo é a rolagem nativa do navegador; só as descidas automáticas (toque numa cor, "Ver opções" e Adicionar apagado) usam a animação própria de 600ms. Ao virar a página, a próxima abre de novo com a foto inteira.
- **O Adicionar e a assistente** ficam fixos no pé da página, com um esmaecido de 20px acima para o texto não aparecer cortado. A linha do motivo ("Escolha a quantidade") fica sempre reservada abaixo do Adicionar.
- **Quantidade em cada tamanho** (2026-12-04, no lugar das pílulas de escolher um tamanho por vez): a venda é no atacado, e a cliente monta tudo e adiciona uma vez só.

  ```
  Tamanho   5 no carrinho
  P    −  2  +   Últimas 2 unidades
  M    −  3  +
  G    Volta em breve
  [ Adicionar 5 peças ]
  5 × R$ 129,90 = R$ 649,50
  ```

  - Uma linha por tamanho, com − e + de 44px e o selo de status ao lado (embaixo do − n + na coluna estreita do PC). "Disponível" não leva selo. Tamanho sem estoque mostra só o selo, sem − e +.
  - O + para no máximo da variante, contando o que já está no carrinho. Tocar nele apagado diz o motivo embaixo do Adicionar.
  - Com peças montadas, o botão soma todas ("Adicionar 5 peças") e a conta do preço vai para a linha embaixo dele. Com tudo em zero, ele volta a "Adicionar" com o preço, apagado, e a linha diz "Escolha a quantidade" ("Escolha outra cor", se a cor não tem nenhum tamanho à venda).
  - **Trocar de cor não apaga nada**: o que foi montado em cada cor aparece num número no canto da bolinha, e o Adicionar leva todas as cores juntas.
  - Depois de adicionar, as quantidades voltam a zero e "N no carrinho" aparece ao lado de "Tamanho". A barra do carrinho sobe, e as informações sobem junto, para os tamanhos continuarem à vista.
  - "Ver na revista", na assistente, abre a peça com 1 no tamanho pedido.
- **Adicionar apagado** (nenhuma peça montada): continua tocável (`aria-disabled`, não `disabled`). O toque não adiciona nada: rola até os tamanhos (no celular, com a mesma animação de 600ms), que piscam com um contorno caramelo (700ms), e o foco vai para o + do primeiro tamanho com estoque.
- **Botão do pé com dois modos** (ajuste de 2026-12-02, celular): com a página no topo (foto inteira) e os tamanhos escondidos sob o pé, o botão diz "Ver opções", com o preço à direita (o texto "Ver cores e tamanhos" quebrava em 3 linhas ao lado do botão da assistente em 360px), e só sobe as informações até a cor e os tamanhos (numa grade comprida, a cor fica no alto da tela), sem piscar os tamanhos nem mudar o foco; ele nunca põe nada na sacola. Assim que a cliente rola (mais de 8px), ou se os tamanhos já aparecem sob a foto (telas altas), ele é o Adicionar, com as regras acima. A ação segue a posição da página no momento do toque. Depois do toque em "Ver opções", o Adicionar ignora toques por 700ms, para um toque duplo nunca adicionar; um segundo toque nesse tempo só faz a descida continuar até o fim. Ao terminar uma virada, o modo do botão é medido de novo. Para voltar à foto: rolar para cima ou tocar numa cor. Com o produto todo esgotado e no PC, nada muda.
- **Bolinhas de foto** (ajustes de 2026-12-02, celular e PC): na base da foto, só quando a cor escolhida tem 2 fotos ou mais. Uma por foto, cada uma um botão de 48×48px (ponto de 10px; a atual, 24×10px) com `aria-label="Foto N de T"` e `aria-pressed` na atual, que fica mais larga, em `--destaque`. Um toque troca a foto, com esmaecimento de 150ms (sem animação com movimento reduzido); as outras fotos da cor são pré-carregadas depois do `load`, só na página à vista. Trocar de cor (inclusive pela assistente) volta à foto 1. No celular, quando a cliente toca numa cor com as informações roladas por cima da foto, elas descem sozinhas (animação própria de 600ms com saída e chegada suaves, interrompida por um toque; instantânea com movimento reduzido) e a foto da cor nova aparece inteira; a troca feita pela assistente não mexe na rolagem. Um toque só basta: um toque feito enquanto a rolagem ainda se move só para a rolagem (no iPhone, o sistema nem entrega o toque à página). Por isso a rolagem das informações não quica no fim (`overscroll-behavior: none`) e, no Android, a bolinha escolhe no fim do próprio toque (dedo parado, até 10px). "Ver opções" usa a mesma animação de 600ms. Ao fechar o visor, a página fica na foto em que ele parou. Grupo `role="group"` "Fotos da cor"; anel de foco por dentro da bolinha. Deslizar na foto continua virando a página.
- **Foto em tela cheia**: abre só pelo botão do canto, que tem só o ícone de expandir (`aria-label` "Ver a foto inteira"), e na foto que está à vista. Tocar na foto não abre (ajustes de 2026-12-02). Fundo `--tinta`, foto inteira (`contain`), legenda com cor e preço. Pinça e toque duplo dão zoom (até 4×). Arrastar para baixo, X ou Esc fecham, e o foco volta para onde estava. A versão de 1200px só carrega ao abrir.
- O status da variante aparece em pílula arredondada na linha do tamanho, e "Cor: Marrom Café" fica em cima das bolinhas (ajuste de 2026-12-04). Na mesma linha, as bolinhas saíam do lugar quando o nome mudava de tamanho, e no Android o toque marcava a cor vizinha.
- A comparação com a página única anterior (foto encolhendo até 42%, só as informações rolando) está no protótipo com `?modo=a`.

O texto abaixo é o da Fase 9. Continua valendo no que não contradiz o bloco acima: Adicionar em cada página, "Adicionado" por 1,5s, produto todo esgotado e "Ver mais".

**Fica como está hoje** (decidido em 2026-11-29). Celular, de cima para baixo:

```
┌──────────────────────────┐
│                          │
│     FOTO 4:5 (≈60%)      │  ← botão do canto abre tela cheia
│                          │
│         • ○ ○            │  ← bolinhas: um toque troca a foto
├──────────────────────────┤
│ VESTIDO MIDI LINHO       │  Bodoni 600 caixa alta
│ Tecido leve, com forro…  │  Jost 16 --tinta-2, 2 linhas + "Ver mais"
│ Cor: Areia               │
│ ● ● ○ ●                  │
│ Tamanho      P M G GG    │  + etiqueta do tamanho escolhido
│ [ Adicionar │ R$ 89,90 ] │  botão preso ao pé da página
└──────────────────────────┘
```

- Selo "Novidade" (produto dos últimos 14 dias) e "Destaque": pequena etiqueta `--papel` com texto `--tinta` no canto superior esquerdo da foto. Não é etiqueta de status: sem cor de fundo de status, só o papel com borda `--linha`.
- Produto todo esgotado: a foto continua colorida (sem cinza), a etiqueta "Esgotado" fica em cima do botão e o botão fica desabilitado com o texto "Esgotado". Se houver marcação de Volta em breve, o texto é "Volta em breve".
- "Ver mais" expande a descrição dentro da página (rolagem vertical interna), sem abrir outra tela.
- Desktop (Fase 13): foto e informações lado a lado, com a foto do lado de fora (à esquerda na página esquerda, à direita na direita), em 50% da página (44% entre 1024 e 1279px). Informações com 36/32/28px de margem, descrição em 3 linhas (eram 4 até 2026-12-04; a linha a menos deixa os tamanhos caberem) e o Adicionar no pé.
- Ao adicionar: o botão vira "Adicionado ✓" por 1,5s, o contador da sacola pulsa uma vez (`scale` 1→1.2→1, 280ms) e a barra do carrinho aparece ou se atualiza.
- O botão Adicionar continua em cada página (não vira barra flutuante): fica preso ao produto da página, então nunca adiciona o produto errado.
- **Consertos da Fase 9** (sem mudar o visual):
  - Sai o aviso "Esse tamanho esgotou, mas a cor X ainda tem", que empurrava o Adicionar para cima.
  - Nada fica escondido embaixo do botão Adicionar nem do botão da assistente: o conteúdo rolável da página termina acima deles, então cores e tamanhos aparecem inteiros.

## 7. Visual da revista
- Mesma identidade do MASTER: papel, Bodoni Moda e Jost, cores de destaque da loja. Nenhuma fonte ou cor nova.
- **Sem enfeites que imitam revista impressa**: nada de selo de preço, etiqueta de preço de papel ou carimbo. O preço aparece em texto simples. Ficam, porque informam e não enfeitam: o selo de estoque em pílula (MASTER 5.1; até 2026-12-01 era em forma de etiqueta) e as etiquetas "Novidade" e "Destaque" no canto da foto (confirmado em 2026-11-28).
