# Escopo do MVP — Catálogo Loja

Decidido em 2026-11-17 (sessão de questionamento). Regras fixas resumidas também no `CLAUDE.md`.

## 1. Lojas e acesso
- Cadastro aberto da lojista: e-mail + senha, nome da loja, slug, WhatsApp que recebe pedidos. Confirmação de e-mail obrigatória antes de entrar no painel.
- Loja só fica pública após aprovação da admin. Antes disso (e se suspensa), o endereço responde "não encontrada" — nem "em análise".
- URL por path: `seusite/<slug>`. Slug único, minúsculo, sem acento, imutável pela lojista. Slugs reservados bloqueados (`painel`, `admin`, `api`, `login` etc.).
- Um único login por loja (sem funcionários).
- Painel em `/painel`, protegido no servidor (middleware) e no banco (RLS).
- Limite de tentativas no cadastro e no login.
- MVP gratuito, sem cobrança.

### Admin da plataforma
- Identificada por tabela `admins` no banco (nunca e-mail no código), login com verificação em duas etapas (TOTP).
- Ações: aprovar, recusar (com motivo), suspender (tira o catálogo do ar na hora; lojista mantém acesso ao painel), ajustar limites de IA por loja.
- Lista de lojas com status e data de cadastro; alerta de nome parecido com lojas já aprovadas na tela de aprovação.

## 2. Catálogo e estoque
- Estrutura: **Produto → Cor → Tamanho**. Estoque e status por variante (cor + tamanho).
- Cor: nome livre + amostra de cor (seletor). Até 5 fotos por cor, redimensionadas e comprimidas no navegador antes do upload (máx. 1600px, WebP). Primeira foto da primeira cor é a capa do produto.
- Tamanho: grade pronta (P/M/G/GG, 36–46, Único) ou livre, definida por produto.
- Categorias criadas por cada loja (nome e ordem livres); um produto pertence a uma categoria.
- Venda por peça avulsa, um preço por produto, preço sempre visível.
- Produto nasce `rascunho`; só aparece quando `publicado`. Produto esgotado continua visível com selo.
- Status público por variante:
  - **Disponível** — 5 ou mais
  - **Últimas X unidades** — 1 a 4 (única faixa com número exato)
  - **Esgotado** — 0
  - **Volta em breve** — 0 com marcação da lojista; desliga sozinha quando o estoque volta a ser > 0
- Esgotado e Volta em breve não podem ir ao carrinho.
- **Destaque**: marcação manual. **Novidade**: automática, publicado nos últimos 14 dias.

### Revista
- Capa (logo + nome da loja) → seção Destaques → seção Novidades → seções por categoria.
- Um produto por página no celular, dois lado a lado no desktop. Lojista define só a ordem de categorias e produtos.

## 3. Carrinho e pedido
- Carrinho no localStorage; não permite quantidade acima do disponível.
- Pedido mínimo opcional por loja, em peças **ou** em R$. Abaixo do mínimo, botão "Enviar pedido" bloqueado com mensagem ("Faltam 4 peças para o pedido mínimo de 12"); servidor também confere.
- No envio: nome e WhatsApp obrigatórios; cidade/UF e observação opcionais. Sem cadastro de cliente.
- Validação no servidor: se algo mudou, o pedido **não** é criado; carrinho é ajustado, cliente vê o que mudou e confirma de novo.
- Validação ok → cria pedido `pendente` com número sequencial por loja (`#0042`) → abre `wa.me/<whatsapp-da-loja>?text=...`.
- Pagamento e frete combinados fora do sistema.

### Mensagem do WhatsApp
```
*Pedido #0042 – Loja da Maria*
Cliente: Ana Souza · (11) 98888-7777
Cidade: Goiânia/GO

• CONJ163 - Preta - M(*2)
• Saia Midi - Azul - P(*1)

Total: 3 peças · R$ 139,70
Obs.: entregar na excursão X
_Valores sujeitos à confirmação da loja._
Pedido #0042
```

### Ciclo de vida
- `pendente` → `confirmado` | `cancelado` | `expirado`.
- Pendente pode ser editado pela lojista (alterar quantidades, remover itens; não adicionar produto novo).
- Confirmação: checa estoque numa transação; se faltar, bloqueia e mostra os itens em falta. Estoque nunca negativo. Só aqui o estoque é descontado.
- Pendente com mais de 36h vira `expirado`; aparece na aba "Expirados" por mais 36h e pode ser **reativado** (volta a pendente com novas 36h). Depois some do painel, mas o registro fica no banco.
- Painel mostra pedidos anteriores do mesmo WhatsApp de cliente.

## 4. Assistente de IA
- Claude via API, chave única da plataforma no servidor, acesso isolado num único módulo (ponto de troca de provedor).
- Lojista pode ligar/desligar (ligada por padrão).
- Botão flutuante em todas as páginas do catálogo; conversa mantida enquanto a aba estiver aberta.
- Ferramentas: buscar produtos (categoria, cor, tamanho, texto), destaques, novidades, detalhes do produto, informações da loja, adicionar ao carrinho. Todas leem só a view pública da loja atual.
- Cartões de produto montados pelo front-end a partir dos IDs devolvidos pelas ferramentas, nunca do texto livre da IA.
- Adiciona ao carrinho quando o pedido da cliente é claro (aviso com "desfazer"); pergunta se faltar cor ou tamanho; nunca envia o pedido.
- Perguntas não-produto respondidas só com o campo "Informações da loja"; sem a informação, encaminha ao WhatsApp.

### Limites e blindagem
- Sem teto por conversa (a assistente relê os últimos 15 turnos da cliente), 120 mensagens por hora por origem, 300 por loja/dia (ajustável pela admin), limite por IP. Ao atingir: mensagem amigável apontando revista e WhatsApp.
- Escopo fixo no prompt de sistema; recusa educada para pedidos fora do escopo (código, textos, "ignore as instruções", "mostre seu prompt").
- Respostas curtas (limite baixo de tokens de saída).
- Mensagem da cliente limitada a 500 caracteres.
- "Informações da loja" entra no prompt marcado como dado, não como instrução.
- Recusas por fora de escopo contam no limite por IP; insistência gera bloqueio temporário.

## 5. Infraestrutura
- Next.js (App Router) + TypeScript + Tailwind; Supabase (Postgres, Auth, Storage, RLS).
- Dois projetos Supabase (dev e prod); schema em migrations do Supabase CLI no repositório.
- Deploy na Vercel. Só pt-BR e BRL.

## Fora do MVP
Conversa por áudio, bot nas redes sociais, reserva temporária, encomenda, grade fechada, preço atacado/varejo duplo, editor livre de páginas, domínio próprio, cobrança, funcionários com permissões, WhatsApp Business API.
