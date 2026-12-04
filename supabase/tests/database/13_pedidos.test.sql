begin;
create extension if not exists pgtap with schema extensions;
select plan(35);

-- Lojas: A e B aprovadas, P pendente, S suspensa.
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000001301', 'p13a@teste.com'),
  ('00000000-0000-0000-0000-000000001302', 'p13b@teste.com'),
  ('00000000-0000-0000-0000-000000001303', 'p13p@teste.com'),
  ('00000000-0000-0000-0000-000000001304', 'p13s@teste.com');
insert into public.lojas (id, dono_id, nome, slug, whatsapp, status) values
  ('10000000-0000-0000-0000-000000001301', '00000000-0000-0000-0000-000000001301', 'Loja Treze A', 'loja-13a', '5511988887777', 'aprovada'),
  ('10000000-0000-0000-0000-000000001302', '00000000-0000-0000-0000-000000001302', 'Loja Treze B', 'loja-13b', '5511977776666', 'aprovada'),
  ('10000000-0000-0000-0000-000000001303', '00000000-0000-0000-0000-000000001303', 'Loja Treze P', 'loja-13p', '5511966665555', 'pendente'),
  ('10000000-0000-0000-0000-000000001304', '00000000-0000-0000-0000-000000001304', 'Loja Treze S', 'loja-13s', '5511955554444', 'suspensa');
insert into public.categorias (id, loja_id, nome) values
  ('20000000-0000-0000-0000-000000001301', '10000000-0000-0000-0000-000000001301', 'Blusas'),
  ('20000000-0000-0000-0000-000000001302', '10000000-0000-0000-0000-000000001302', 'Saias');
-- A: produto publicado (3990) e um rascunho; B: produto publicado (5000).
insert into public.produtos (id, loja_id, categoria_id, nome, preco_centavos) values
  ('30000000-0000-0000-0000-000000001301', '10000000-0000-0000-0000-000000001301', '20000000-0000-0000-0000-000000001301', 'Blusa Laço', 3990),
  ('30000000-0000-0000-0000-000000001311', '10000000-0000-0000-0000-000000001301', '20000000-0000-0000-0000-000000001301', 'Blusa Rascunho', 3990),
  ('30000000-0000-0000-0000-000000001302', '10000000-0000-0000-0000-000000001302', '20000000-0000-0000-0000-000000001302', 'Saia Midi', 5000);
insert into public.cores (id, loja_id, produto_id, nome, hex) values
  ('40000000-0000-0000-0000-000000001301', '10000000-0000-0000-0000-000000001301', '30000000-0000-0000-0000-000000001301', 'Preta', '#000000'),
  ('40000000-0000-0000-0000-000000001311', '10000000-0000-0000-0000-000000001301', '30000000-0000-0000-0000-000000001311', 'Branca', '#ffffff'),
  ('40000000-0000-0000-0000-000000001302', '10000000-0000-0000-0000-000000001302', '30000000-0000-0000-0000-000000001302', 'Azul', '#0000ff');
insert into public.fotos (loja_id, cor_id, caminho, ordem) values
  ('10000000-0000-0000-0000-000000001301', '40000000-0000-0000-0000-000000001301', '10000000-0000-0000-0000-000000001301/30000000-0000-0000-0000-000000001301/40000000-0000-0000-0000-000000001301/60000000-0000-0000-0000-000000001301.webp', 0),
  ('10000000-0000-0000-0000-000000001301', '40000000-0000-0000-0000-000000001311', '10000000-0000-0000-0000-000000001301/30000000-0000-0000-0000-000000001311/40000000-0000-0000-0000-000000001311/60000000-0000-0000-0000-000000001311.webp', 0),
  ('10000000-0000-0000-0000-000000001302', '40000000-0000-0000-0000-000000001302', '10000000-0000-0000-0000-000000001302/30000000-0000-0000-0000-000000001302/40000000-0000-0000-0000-000000001302/60000000-0000-0000-0000-000000001302.webp', 0);
-- Variantes de A: estoque 10 (P), 3 (M), 0 (G), 0 + volta em breve (GG); rascunho com 10; B com 10.
insert into public.variantes (id, loja_id, cor_id, tamanho, estoque, volta_em_breve) values
  ('50000000-0000-0000-0000-000000001310', '10000000-0000-0000-0000-000000001301', '40000000-0000-0000-0000-000000001301', 'P', 10, false),
  ('50000000-0000-0000-0000-000000001303', '10000000-0000-0000-0000-000000001301', '40000000-0000-0000-0000-000000001301', 'M', 3, false),
  ('50000000-0000-0000-0000-000000001300', '10000000-0000-0000-0000-000000001301', '40000000-0000-0000-0000-000000001301', 'G', 0, false),
  ('50000000-0000-0000-0000-000000001309', '10000000-0000-0000-0000-000000001301', '40000000-0000-0000-0000-000000001301', 'GG', 0, true),
  ('50000000-0000-0000-0000-000000001311', '10000000-0000-0000-0000-000000001301', '40000000-0000-0000-0000-000000001311', 'P', 10, false),
  ('50000000-0000-0000-0000-000000001320', '10000000-0000-0000-0000-000000001302', '40000000-0000-0000-0000-000000001302', 'P', 10, false);
update public.produtos set status = 'publicado'
 where id in ('30000000-0000-0000-0000-000000001301', '30000000-0000-0000-0000-000000001302');

-- Segredo de teste (só o hash fica no banco).
insert into privado.config (nome, valor)
values ('pedido_segredo_sha256', encode(extensions.digest('segredo-teste', 'sha256'), 'hex'))
on conflict (nome) do update set valor = excluded.valor;

-- Respostas guardadas para as asserções; as chamadas rodam como anon.
create temp table r (nome text primary key, resp jsonb);
grant all on r to anon, authenticated;

create function pg_temp.pedir(p_loja uuid, p_chave uuid, p_origem text, p_whats text, p_itens jsonb)
returns jsonb language sql as $$
  select public.criar_pedido('segredo-teste', p_loja, p_chave, p_origem,
    jsonb_build_object('nome', 'Ana Souza', 'whatsapp', p_whats, 'cidade', 'Goiânia', 'uf', 'GO', 'observacao', null),
    p_itens);
$$;

-- Itens prontos
create function pg_temp.item(p_variante text, p_qtd integer, p_preco integer) returns jsonb
language sql as $$
  select jsonb_build_array(jsonb_build_object('variante_id', p_variante, 'quantidade', p_qtd, 'preco_centavos', p_preco));
$$;
grant execute on function pg_temp.pedir(uuid, uuid, text, text, jsonb), pg_temp.item(text, integer, integer) to anon, authenticated;

set local role anon;

-- 1. Segredo
select throws_ok(
  $$select public.criar_pedido('errado', '10000000-0000-0000-0000-000000001301', gen_random_uuid(), 'o1',
      '{"nome":"Ana Souza","whatsapp":"5511988887777"}', pg_temp.item('50000000-0000-0000-0000-000000001310', 1, 3990))$$,
  '42501', 'nao_autorizado', 'segredo errado é recusado');
select throws_ok(
  $$select public.criar_pedido(null, '10000000-0000-0000-0000-000000001301', gen_random_uuid(), 'o1',
      '{"nome":"Ana Souza","whatsapp":"5511988887777"}', pg_temp.item('50000000-0000-0000-0000-000000001310', 1, 3990))$$,
  '42501', 'nao_autorizado', 'segredo nulo é recusado');
reset role;
select is((select count(*)::int from public.pedidos), 0, 'sem segredo nenhum pedido nasce');
set local role anon;

-- 2. Pedidos válidos e numeração por loja
insert into r values ('p1', pg_temp.pedir('10000000-0000-0000-0000-000000001301', 'a0000000-0000-0000-0000-000000000001', 'o1', '5511988887777',
  pg_temp.item('50000000-0000-0000-0000-000000001310', 2, 3990)));
select is((select resp - 'id' from r where nome = 'p1'),
  '{"ok":true,"numero":1,"loja_nome":"Loja Treze A","loja_whatsapp":"5511988887777",
    "cliente":{"nome":"Ana Souza","whatsapp":"5511988887777","cidade":"Goiânia","uf":"GO","observacao":null},
    "itens":[{"produto_nome":"Blusa Laço","produto_codigo":null,"cor_nome":"Preta","tamanho":"P","quantidade":2,"preco_centavos":3990}]}'::jsonb,
  'pedido válido devolve ok com número 1, loja e itens');
insert into r values ('p2', pg_temp.pedir('10000000-0000-0000-0000-000000001301', gen_random_uuid(), 'o1', '5511988887777',
  pg_temp.item('50000000-0000-0000-0000-000000001310', 1, 3990)));
select is((select (resp->>'numero')::int from r where nome = 'p2'), 2, 'segundo pedido da loja recebe o número 2');
insert into r values ('p3', pg_temp.pedir('10000000-0000-0000-0000-000000001302', gen_random_uuid(), 'o1', '5511988887777',
  pg_temp.item('50000000-0000-0000-0000-000000001320', 1, 5000)));
select is((select (resp->>'numero')::int from r where nome = 'p3'), 1, 'outra loja começa no número 1');

-- 3. Idempotência
insert into r values ('p1bis', pg_temp.pedir('10000000-0000-0000-0000-000000001301', 'a0000000-0000-0000-0000-000000000001', 'o1', '5511988887777',
  pg_temp.item('50000000-0000-0000-0000-000000001310', 2, 3990)));
select is((select resp from r where nome = 'p1bis'), (select resp from r where nome = 'p1'),
  'mesma chave devolve o mesmo pedido (id e número)');
select is(
  public.criar_pedido('segredo-teste', '10000000-0000-0000-0000-000000001301', 'a0000000-0000-0000-0000-000000000001', 'o1',
    '{"nome":"Outra Pessoa","whatsapp":"5511911112222","cidade":"Recife","uf":"PE","observacao":"x"}',
    pg_temp.item('50000000-0000-0000-0000-000000001310', 2, 3990))->'cliente',
  (select resp->'cliente' from r where nome = 'p1'),
  'mesma chave com outros dados devolve a cliente gravada no pedido');
reset role;
select is((select count(*)::int from public.pedidos where chave = 'a0000000-0000-0000-0000-000000000001'), 1, 'mesma chave cria um só pedido');
set local role anon;

-- 4. "Disponível" aceita até 20 sem revelar o estoque
insert into r values ('q20', pg_temp.pedir('10000000-0000-0000-0000-000000001301', gen_random_uuid(), 'o1', '5511988887777',
  pg_temp.item('50000000-0000-0000-0000-000000001310', 20, 3990)));
select is((select resp - 'id' from r where nome = 'q20'),
  '{"ok":true,"numero":3,"loja_nome":"Loja Treze A","loja_whatsapp":"5511988887777",
    "cliente":{"nome":"Ana Souza","whatsapp":"5511988887777","cidade":"Goiânia","uf":"GO","observacao":null},
    "itens":[{"produto_nome":"Blusa Laço","produto_codigo":null,"cor_nome":"Preta","tamanho":"P","quantidade":20,"preco_centavos":3990}]}'::jsonb,
  '20 na variante de estoque 10 (Disponível) cria o pedido');

-- 5. Mudanças
insert into r values ('ultimas', pg_temp.pedir('10000000-0000-0000-0000-000000001301', gen_random_uuid(), 'o1', '5511988887777',
  pg_temp.item('50000000-0000-0000-0000-000000001303', 4, 3990)));
select is((select resp from r where nome = 'ultimas'),
  '{"ok":false,"motivo":"mudancas","mudancas":[{"variante_id":"50000000-0000-0000-0000-000000001303","tipo":"quantidade","quantidade":3}]}'::jsonb,
  '4 em "Últimas 3" devolve a quantidade pública');
insert into r values ('indisp', pg_temp.pedir('10000000-0000-0000-0000-000000001301', gen_random_uuid(), 'o1', '5511988887777',
  '[{"variante_id":"50000000-0000-0000-0000-000000001300","quantidade":1,"preco_centavos":3990},
    {"variante_id":"50000000-0000-0000-0000-000000001309","quantidade":1,"preco_centavos":3990},
    {"variante_id":"50000000-0000-0000-0000-000000001311","quantidade":1,"preco_centavos":3990},
    {"variante_id":"50000000-0000-0000-0000-000000001320","quantidade":1,"preco_centavos":5000}]'));
select is((select resp from r where nome = 'indisp'),
  '{"ok":false,"motivo":"mudancas","mudancas":[
    {"variante_id":"50000000-0000-0000-0000-000000001300","tipo":"indisponivel"},
    {"variante_id":"50000000-0000-0000-0000-000000001309","tipo":"indisponivel"},
    {"variante_id":"50000000-0000-0000-0000-000000001311","tipo":"indisponivel"},
    {"variante_id":"50000000-0000-0000-0000-000000001320","tipo":"indisponivel"}]}'::jsonb,
  'esgotado, volta em breve, rascunho e variante de outra loja ficam indisponíveis');
insert into r values ('preco', pg_temp.pedir('10000000-0000-0000-0000-000000001301', gen_random_uuid(), 'o1', '5511988887777',
  pg_temp.item('50000000-0000-0000-0000-000000001310', 1, 3500)));
select is((select resp from r where nome = 'preco'),
  '{"ok":false,"motivo":"mudancas","mudancas":[{"variante_id":"50000000-0000-0000-0000-000000001310","tipo":"preco","preco_centavos":3990}]}'::jsonb,
  'preço visto diferente devolve o preço atual');
select is((select count(*)::int from r where nome in ('q20', 'preco') and jsonb_path_exists(resp, '$.** ? (@ == 10)')), 0,
  'nenhuma resposta sobre a variante "Disponível" contém o estoque 10');
reset role;
select is((select count(*)::int from public.pedidos), 4, 'mudanças não criam pedido');
set local role anon;

-- 6. Inválidos
insert into r values ('l61', pg_temp.pedir('10000000-0000-0000-0000-000000001301', gen_random_uuid(), 'o1', '5511988887777',
  (select jsonb_agg(jsonb_build_object('variante_id', gen_random_uuid(), 'quantidade', 1, 'preco_centavos', 3990)) from generate_series(1, 61))));
select is((select resp from r where nome = 'l61'), '{"ok":false,"motivo":"invalido"}'::jsonb, '61 linhas é inválido');
insert into r values ('repetida', pg_temp.pedir('10000000-0000-0000-0000-000000001301', gen_random_uuid(), 'o1', '5511988887777',
  pg_temp.item('50000000-0000-0000-0000-000000001310', 1, 3990) || pg_temp.item('50000000-0000-0000-0000-000000001310', 1, 3990)));
select is((select resp from r where nome = 'repetida'), '{"ok":false,"motivo":"invalido"}'::jsonb, 'variante repetida é inválida');
insert into r values ('q21', pg_temp.pedir('10000000-0000-0000-0000-000000001301', gen_random_uuid(), 'o1', '5511988887777',
  pg_temp.item('50000000-0000-0000-0000-000000001310', 21, 3990)));
select is((select resp from r where nome = 'q21'), '{"ok":false,"motivo":"invalido"}'::jsonb, 'quantidade 21 é inválida');
insert into r values ('preco_texto', pg_temp.pedir('10000000-0000-0000-0000-000000001301', gen_random_uuid(), 'o1', '5511988887777',
  '[{"variante_id":"50000000-0000-0000-0000-000000001310","quantidade":1,"preco_centavos":"abc"}]'));
select is((select resp from r where nome = 'preco_texto'), '{"ok":false,"motivo":"invalido"}'::jsonb, 'preço que não é inteiro é inválido');
insert into r values ('whats', pg_temp.pedir('10000000-0000-0000-0000-000000001301', gen_random_uuid(), 'o1', '11988887777',
  pg_temp.item('50000000-0000-0000-0000-000000001310', 1, 3990)));
select is((select resp from r where nome = 'whats'), '{"ok":false,"motivo":"invalido"}'::jsonb, 'WhatsApp fora do formato é inválido');

-- 7. Loja fora da vitrine
insert into r values ('pendente', pg_temp.pedir('10000000-0000-0000-0000-000000001303', gen_random_uuid(), 'o1', '5511988887777',
  pg_temp.item('50000000-0000-0000-0000-000000001310', 1, 3990)));
select is((select resp from r where nome = 'pendente'), '{"ok":false,"motivo":"loja"}'::jsonb, 'loja pendente responde loja');
insert into r values ('suspensa', pg_temp.pedir('10000000-0000-0000-0000-000000001304', gen_random_uuid(), 'o1', '5511988887777',
  pg_temp.item('50000000-0000-0000-0000-000000001310', 1, 3990)));
select is((select resp from r where nome = 'suspensa'), '{"ok":false,"motivo":"loja"}'::jsonb, 'loja suspensa responde loja');

-- 8. Mínimo da loja
reset role;
update public.lojas set pedido_minimo_tipo = 'pecas', pedido_minimo_valor = 6 where id = '10000000-0000-0000-0000-000000001301';
set local role anon;
insert into r values ('min_pecas', pg_temp.pedir('10000000-0000-0000-0000-000000001301', gen_random_uuid(), 'o1', '5511988887777',
  pg_temp.item('50000000-0000-0000-0000-000000001310', 5, 3990)));
select is((select resp from r where nome = 'min_pecas'), '{"ok":false,"motivo":"minimo"}'::jsonb, 'abaixo do mínimo em peças');
reset role;
update public.lojas set pedido_minimo_tipo = 'valor', pedido_minimo_valor = 20000 where id = '10000000-0000-0000-0000-000000001301';
set local role anon;
insert into r values ('min_valor', pg_temp.pedir('10000000-0000-0000-0000-000000001301', gen_random_uuid(), 'o1', '5511988887777',
  pg_temp.item('50000000-0000-0000-0000-000000001310', 5, 3990)));
select is((select resp from r where nome = 'min_valor'), '{"ok":false,"motivo":"minimo"}'::jsonb, 'abaixo do mínimo em valor (5 x 39,90 < 200,00)');
reset role;
update public.lojas set pedido_minimo_tipo = null, pedido_minimo_valor = null where id = '10000000-0000-0000-0000-000000001301';
set local role anon;

-- 9. Limites: 5/hora por WhatsApp na loja; 60/hora por origem em todas as lojas
do $$
begin
  for n in 1..5 loop
    insert into r values ('w' || n, pg_temp.pedir('10000000-0000-0000-0000-000000001301', gen_random_uuid(), 'w-' || n, '5511944443333',
      pg_temp.item('50000000-0000-0000-0000-000000001310', 1, 3990)));
  end loop;
end $$;
select is((select (resp->>'ok')::boolean from r where nome = 'w5'), true, 'quinto pedido do mesmo WhatsApp na hora passa');
insert into r values ('w6', pg_temp.pedir('10000000-0000-0000-0000-000000001301', gen_random_uuid(), 'w-6', '5511944443333',
  pg_temp.item('50000000-0000-0000-0000-000000001310', 1, 3990)));
select is((select resp from r where nome = 'w6'), '{"ok":false,"motivo":"limite"}'::jsonb, 'sexto pedido do mesmo WhatsApp na hora é limitado');
do $$
begin
  for n in 1..60 loop
    insert into r values ('ip' || n, case when n % 2 = 0
      then pg_temp.pedir('10000000-0000-0000-0000-000000001301', gen_random_uuid(), 'ip-x', '55119000000' || lpad(n::text, 2, '0'),
             pg_temp.item('50000000-0000-0000-0000-000000001310', 1, 3990))
      else pg_temp.pedir('10000000-0000-0000-0000-000000001302', gen_random_uuid(), 'ip-x', '55119000000' || lpad(n::text, 2, '0'),
             pg_temp.item('50000000-0000-0000-0000-000000001320', 1, 5000))
      end);
  end loop;
end $$;
select is((select count(*)::int from r where nome like 'ip%' and (resp->>'ok')::boolean), 60, 'sessenta pedidos da mesma origem em lojas diferentes passam');
insert into r values ('ip61', pg_temp.pedir('10000000-0000-0000-0000-000000001302', gen_random_uuid(), 'ip-x', '5511900000061',
  pg_temp.item('50000000-0000-0000-0000-000000001320', 1, 5000)));
select is((select resp from r where nome = 'ip61'), '{"ok":false,"motivo":"limite"}'::jsonb, 'sexagésimo primeiro da mesma origem é limitado');

-- 10. Itens guardam cópia; variante apagada deixa o item com variante_id nulo
insert into r values ('del', pg_temp.pedir('10000000-0000-0000-0000-000000001301', gen_random_uuid(), 'o1', '5511988887777',
  pg_temp.item('50000000-0000-0000-0000-000000001303', 1, 3990)));
reset role;
update public.produtos set nome = 'Blusa Renomeada', preco_centavos = 4590 where id = '30000000-0000-0000-0000-000000001301';
update public.cores set nome = 'Grafite' where id = '40000000-0000-0000-0000-000000001301';
select results_eq(
  $$select produto_nome, cor_nome, tamanho, preco_centavos, quantidade from public.pedido_itens
     where pedido_id = (select (resp->>'id')::uuid from r where nome = 'p1')$$,
  $$values ('Blusa Laço', 'Preta', 'P', 3990, 2)$$,
  'item guarda cópia de nome, cor, tamanho e preço');
select throws_ok(
  $$insert into public.pedido_itens (loja_id, pedido_id, variante_id, produto_nome, cor_nome, tamanho, preco_centavos, quantidade, ordem)
    select loja_id, pedido_id, variante_id, produto_nome, cor_nome, tamanho, preco_centavos, quantidade, 2
      from public.pedido_itens where pedido_id = (select (resp->>'id')::uuid from r where nome = 'p1')$$,
  '23505', null, 'a mesma variante não se repete num pedido');
delete from public.variantes where id = '50000000-0000-0000-0000-000000001303';
select results_eq(
  $$select variante_id, loja_id, produto_nome, tamanho from public.pedido_itens
     where pedido_id = (select (resp->>'id')::uuid from r where nome = 'del')$$,
  $$values (null::uuid, '10000000-0000-0000-0000-000000001301'::uuid, 'Blusa Laço', 'M')$$,
  'apagar a variante deixa variante_id nulo e mantém o item na loja');

-- 11. Leitura
set local role anon;
select throws_ok($$select * from public.pedidos$$, '42501', null, 'anon não lê pedidos');
select throws_ok($$select * from public.pedido_itens$$, '42501', null, 'anon não lê itens');
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000001301","role":"authenticated"}', true);
-- A: p1, p2, q20, w1..w5, ip pares (30) e del = 39
select results_eq(
  $$select count(*) filter (where loja_id = '10000000-0000-0000-0000-000000001301')::int,
           count(*) filter (where loja_id <> '10000000-0000-0000-0000-000000001301')::int
      from public.pedidos$$,
  $$values (39, 0)$$,
  'dona de A vê os pedidos de A e nenhum de B');
select is((select count(*)::int from public.pedido_itens where loja_id <> '10000000-0000-0000-0000-000000001301'), 0,
  'dona de A não vê itens de B');

select * from finish();
rollback;
