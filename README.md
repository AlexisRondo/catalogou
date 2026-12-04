# Catalogou

Catálogo digital em formato de revista para lojistas do Brás, em São Paulo. A cliente folheia a revista no celular ou conversa com uma assistente de IA, monta o carrinho e envia o pedido pelo WhatsApp. A lojista cuida de produtos, estoque e pedidos num painel.

**No ar:** [catalogou.app.br](https://catalogou.app.br) · **Uma loja:** [catalogou.app.br/rondo-wear](https://catalogou.app.br/rondo-wear)

![Revista aberta no computador, com duas peças lado a lado](docs/imagens/revista-computador.jpg)

| Revista no celular | Assistente | Pedido da cliente | Pedido no painel |
|---|---|---|---|
| ![Página de uma peça na revista, no celular](docs/imagens/revista-celular.png) | ![Conversa em que a assistente mostra duas peças](docs/imagens/assistente.png) | ![Tela que avisa que falta enviar o pedido no WhatsApp](docs/imagens/pedido-cliente.png) | ![Detalhe do pedido no painel da lojista](docs/imagens/pedido-lojista.png) |

*Telas de uma loja de demonstração, com fotos feitas por IA e a assistente em modo de teste.*

## O problema

No atacado de moda, muita venda acontece pelo WhatsApp: foto, pergunta de preço, pergunta de tamanho, pergunta de estoque. O Catalogou põe essas respostas na revista, e o pedido chega na conversa já montado, com código, cor, tamanho e quantidade.

## Regras do produto

- **O estoque só desconta quando a lojista confirma.** O pedido fica pendente por 36 horas e não prende peça de quem só estava olhando.
- **A quantidade exata aparece só de 1 a 4 peças.** A cliente sabe quando está acabando, e o estoque completo da loja não fica público.
- **Quem envia o pedido é a cliente.** A assistente ajuda a escolher e põe peças no carrinho, mas não tem como enviar o pedido.
- **Cada categoria é uma revista,** com capa própria, para a cliente folhear só o que procura.

O escopo completo está em [docs/escopo-mvp.md](docs/escopo-mvp.md).

## Arquitetura

```mermaid
flowchart LR
    A[Cliente] --> B[Revista, carrinho e assistente]
    B -- lê --> V[Dados públicos]
    B -- envia o pedido --> F[Confere preço e estoque]
    F --> W[WhatsApp com a mensagem pronta]
    F --> D[(Postgres)]
    V --> D
    L[Lojista] --> P[Painel com login]
    P -- confirma e desconta o estoque --> S[Acesso só à própria loja]
    S --> D
```

O sistema é multi-loja (*multi-tenant*): todas usam o mesmo banco, com os dados separados por loja.

As telas ficam em [src/app](src/app), as regras de negócio em [src/lib](src/lib) e as regras de acesso aos dados em [supabase/migrations](supabase/migrations). Três exemplos dessa separação:

- **A IA fica isolada.** Só [provedor.ts](src/lib/ia/provedor.ts) fala com o modelo. Trocar por outro modelo Claude muda só esse arquivo.
- **Cada regra mora num lugar só.** O cálculo de quantas peças cabem no carrinho está em [status.ts](src/lib/status.ts) e vale para a revista e para a assistente.
- **O que chega do navegador é conferido antes do uso.** Na assistente, isso acontece em [entrada.ts](src/lib/ia/entrada.ts).

## A assistente de IA

A cliente pergunta do jeito dela ("tem vestido preto no M?") e recebe peças que pode abrir na revista ou pôr no carrinho. O modelo é o Claude Haiku 5.5, com 8 ferramentas (*tool calling*). Ele escolhe a ferramenta, e quem executa é o servidor.

```mermaid
flowchart LR
    A[Cliente] --> B[Servidor: valida a mensagem e os limites de uso]
    B <--> M[Claude Haiku 5.5]
    B --> T[Ferramentas: conferem o que o modelo pediu]
    T --> V[(Dados públicos da loja)]
    B --> R[Resposta, cartões das peças e carrinho]
```

**Garantido pelo código:**

- O modelo não tem acesso direto ao banco. Ele consulta, pelas ferramentas, só os dados públicos da loja aberta.
- Nome, preço e foto dos cartões vêm do cadastro da loja, e não do texto da IA.
- Para pôr no carrinho, o código confere produto, cor, tamanho e estoque.
- Não existe ferramenta para enviar pedido, mudar preço ou alterar estoque. Essas decisões ficam com pessoas (*human-in-the-loop*).

**Depende do modelo:** o texto da resposta. As instruções pedem que ele use só o que veio das ferramentas e trate os textos da loja como dados, nunca como ordens. Isso reduz o risco de erro e de *prompt injection*, mas não o elimina.

**Testes de abuso:** em 4 de dezembro de 2026, a assistente resistiu aos 12 casos feitos com o modelo real. Eles incluem tentativas de extrair o prompt, de fazê-la enviar um pedido e de manipulá-la com uma ordem escondida no texto da loja. Cada caso foi executado uma vez e conferido por regras automáticas. Como a resposta do modelo pode variar, isso não é garantia. Os casos estão em [bateria.real.test.ts](src/lib/ia/bateria.real.test.ts).

**Controle de consumo:** há limite de mensagens por loja e por conexão (*rate limiting*), com bloqueio temporário depois de várias recusas. Numa única conversa de teste, 5 mensagens custaram cerca de US$ 0,002.

## Segurança dos dados

- **Entre lojas:** regras no próprio banco (*Row Level Security*) impedem uma lojista de ler ou alterar os dados privados de outra. As fotos seguem a mesma regra. O site não usa a chave que ignora essas regras (*service role*).
- **Visitantes:** leem só uma versão pública dos dados, sem o estoque completo.
- **Pedidos:** preço e estoque são conferidos de novo no servidor antes de gravar.
- **Administração:** exige senha e código de um aplicativo autenticador (*MFA*).

Testes no banco verificam essas regras. O projeto não passou por auditoria externa.

## Problemas que deram trabalho

**Evitar vender a mesma peça duas vezes.** Se a lojista confirmar ao mesmo tempo dois pedidos da última peça, só um pode passar. A confirmação trava o estoque dessas peças, confere e desconta numa única transação (controle de concorrência). Um teste faz as duas confirmações juntas.

**Pedido repetido quando o sinal cai.** A cliente pode tocar em "Enviar" duas vezes ou perder a resposta no caminho. Cada envio leva uma chave única, e o banco devolve o pedido que já existe em vez de criar outro (idempotência).

**A revista lia as peças de todas as lojas.** A primeira correção acelerou a revista, mas deixou o envio do pedido tão lento que o banco o cancelava. A solução foi ajustar as duas consultas juntas. Um teste com 200 lojas confere que só os dados da loja aberta são lidos.

**No iPhone, a cor só mudava no segundo toque.** Logo depois de rolar a página, o Safari usava o primeiro toque para parar o movimento e não avisava o site. Tirar o efeito de quique no fim da rolagem resolveu.

## Como foi feito

Desenvolvi o Catalogou usando o Claude Code para implementar o sistema. Defini os requisitos e as regras do negócio, questionei as soluções propostas, escolhi entre as alternativas, testei no celular e no computador e aprovei cada publicação.

As regras de trabalho da IA estão em [CLAUDE.md](CLAUDE.md). Três conjuntos de instruções (*skills*) do Claude Code guiaram as etapas:

- **grilling:** rodadas de perguntas para fechar as regras antes de escrever o código.
- **Superpowers:** planejamento, testes, investigação de erros e revisão por outros agentes de IA.
- **frontend-design:** propostas visuais para comparar e escolher.

**Pesquisa antes da decisão.** Nas dúvidas de uso, a IA buscou fontes e apresentou opções. Alguns exemplos:

| Decisão | O que a pesquisa mostrou |
|---|---|
| O botão da assistente diz "IA", em vez de usar só um ícone | Ícones pequenos e sem texto passam despercebidos, segundo o Nielsen Norman Group ([chat de loja](https://www.nngroup.com/articles/site-ai-chatbot/), [caso da Amazon](https://www.nngroup.com/articles/discoverability-ai-amazon/)) |
| No celular, o canto da página se levanta para ensinar a folhear | Uma dica curta, na hora certa, funciona melhor que uma sequência longa de instruções ([Nielsen Norman Group](https://www.nngroup.com/articles/mobile-instructional-overlay/)) |
| A lojista marca os tamanhos em botões | Reconhecer uma opção é mais fácil que lembrar e digitar ([Nielsen Norman Group](https://www.nngroup.com/articles/recognition-and-recall/)) |
| A correção do toque no iPhone foi na rolagem, e não no botão | O toque perdido é um comportamento conhecido do Safari ([WebKit](https://bugs.webkit.org/show_bug.cgi?id=191218)) |

**Testes.** O projeto tem mais de 400 testes unitários, 432 verificações de banco e 174 testes no navegador. Erros de código, tipos e testes unitários são conferidos antes de cada commit.

## Tecnologia

Next.js, TypeScript e Tailwind · Supabase (Postgres, Auth, Storage) · Claude Haiku 5.5 na assistente · Vercel · Vitest, pgTAP e Playwright

Para rodar no seu computador: [docs/como-rodar.md](docs/como-rodar.md).

## Limites de hoje

É um MVP, com uma loja no ar e cadastro fechado. Ainda não há pagamento pelo site nem dados de vendas para medir resultado.
