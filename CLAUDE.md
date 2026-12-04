# Catálogo Loja

Catálogo digital em formato de revista para lojistas do Brás. A cliente folheia a revista ou conversa com uma assistente de IA, monta o carrinho e envia o pedido pelo WhatsApp. A lojista gerencia produtos e estoque num painel com login.

## Stack
- Next.js (App Router) + TypeScript + Tailwind
- Supabase: banco Postgres, Auth, Storage, Row Level Security
- Carrinho no localStorage; estoque sempre validado no servidor

## Regras de negócio fixas
- Multi-loja: toda tabela de dados da loja tem loja_id e RLS por dono
- Status público por variante (cor + tamanho): "Disponível" (5 ou mais), "Últimas X unidades" (1 a 4, única faixa em que a quantidade exata aparece), "Esgotado" (0) ou "Volta em breve" (0 com marcação da lojista; desliga sozinha quando o estoque volta)
- O banco entrega status ao público por uma view; quantidade acima de 4 nunca sai na API pública
- Ao enviar o pedido: validar estoque no servidor, avisar o que mudou, criar pedido pendente com número sequencial por loja
- Estoque só é descontado quando a lojista confirma o pedido no painel
- Pedido pendente expira em 36h; fica visível e reativável no painel por mais 36h; depois some do painel, mas nunca é apagado do banco
- Lojista se cadastra sozinha, mas a loja só fica pública depois de aprovada pela admin; loja não aprovada ou suspensa responde "não encontrada"
- A assistente de IA só mostra produtos devolvidos pelas ferramentas; nunca inventa produto, cor ou foto

## Segurança
- Nunca colocar a chave service_role no código do front-end nem em arquivo versionado
- Segredos só em .env.local (que está no .gitignore)
- Toda tabela nova nasce com RLS ativada e políticas escritas

## Como trabalhar (princípios Karpathy, adaptados)

### 1. Pense antes de codar
Declare suas suposições antes de implementar. Se algo não estiver claro numa tarefa não trivial, pergunte em vez de adivinhar.

### 2. Simplicidade primeiro
Escreva o mínimo de código que resolve o problema pedido. Nada especulativo: sem funcionalidades a mais, sem configurações que ninguém pediu, sem abstração para código usado uma única vez.

**Exceção: abstrações necessárias.** Crie uma abstração quando ela se encaixar em pelo menos um destes casos:
- **Repetição real:** a mesma lógica já aparece em 3 lugares ou mais
- **Fronteira de segurança:** autenticação, autorização, RLS, código que só pode rodar no servidor
- **Serviço externo:** isolar Supabase, o provedor de IA ou o WhatsApp num ponto único de troca
- **Regra de negócio fixa** deste arquivo que exige a estrutura (ex.: multi-loja, cálculo de status do estoque)

Ao criar uma abstração, escreva em uma linha qual desses casos a justifica. Se nenhum se aplica, não crie. Na dúvida entre dois caminhos, apresente os dois e pergunte.

### 3. Mudanças cirúrgicas
Altere só o que a tarefa pede. Não refatore nem "melhore" código que não está relacionado. Se notar um problema em outro lugar, avise em vez de mexer.

### 4. Execução guiada por objetivo
Antes de começar, defina como vamos saber que a tarefa está pronta (critério verificável). Ao terminar, mostre que o critério foi atingido.

## Design
- Seguir design-system/catalogo-loja/MASTER.md (gerado na etapa 4). Se existir design-system/catalogo-loja/pages/<pagina>.md, ele tem prioridade para aquela página.
- Mobile primeiro: a maioria das clientes acessa pelo celular em 4G.
