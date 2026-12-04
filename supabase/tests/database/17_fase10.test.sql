begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000001701', 'p17a@teste.com'),
  ('00000000-0000-0000-0000-000000001702', 'p17b@teste.com');
insert into public.lojas (id, dono_id, nome, slug, whatsapp, status, assistente_ligada, limite_ia_dia) values
  ('10000000-0000-0000-0000-000000001701', '00000000-0000-0000-0000-000000001701', 'Loja Dezessete A', 'loja-17a', '5511988887777', 'aprovada', true, 300),
  ('10000000-0000-0000-0000-000000001702', '00000000-0000-0000-0000-000000001702', 'Loja Dezessete B', 'loja-17b', '5511977776666', 'aprovada', true, 300);
insert into public.categorias (id, loja_id, nome) values
  ('20000000-0000-0000-0000-000000001701', '10000000-0000-0000-0000-000000001701', 'Conjuntos'),
  ('20000000-0000-0000-0000-000000001702', '10000000-0000-0000-0000-000000001702', 'Conjuntos');

-- Produtos: A1 com código CONJ163, A2 sem código; B1 de outra loja (código repetido é permitido lá).
insert into public.produtos (id, loja_id, categoria_id, nome, preco_centavos, codigo) values
  ('30000000-0000-0000-0000-000000001701', '10000000-0000-0000-0000-000000001701', '20000000-0000-0000-0000-000000001701', 'Conjunto Alfa', 8990, 'CONJ163'),
  ('30000000-0000-0000-0000-000000001702', '10000000-0000-0000-0000-000000001701', '20000000-0000-0000-0000-000000001701', 'Conjunto Beta', 7990, null);
select lives_ok($$insert into public.produtos (id, loja_id, categoria_id, nome, preco_centavos, codigo)
  values ('30000000-0000-0000-0000-000000001703', '10000000-0000-0000-0000-000000001702', '20000000-0000-0000-0000-000000001702', 'Conjunto Gama', 5000, 'CONJ163')$$,
  'o mesmo código em outra loja é permitido');
select is((select codigo from public.produtos where id = '30000000-0000-0000-0000-000000001701'), 'CONJ163', 'codigo aceita CONJ163');
select is((select codigo from public.produtos where id = '30000000-0000-0000-0000-000000001702'), null, 'codigo aceita null');

-- Formato
select throws_ok($$update public.produtos set codigo = 'conj163' where id = '30000000-0000-0000-0000-000000001702'$$, '23514', null, 'minúsculas recusadas');
select throws_ok($$update public.produtos set codigo = 'CONJ 163' where id = '30000000-0000-0000-0000-000000001702'$$, '23514', null, 'espaço recusado');
select throws_ok($$update public.produtos set codigo = 'ÇA1' where id = '30000000-0000-0000-0000-000000001702'$$, '23514', null, 'acento recusado');
select throws_ok($$update public.produtos set codigo = repeat('A', 21) where id = '30000000-0000-0000-0000-000000001702'$$, '23514', null, '21 caracteres recusados');
select lives_ok($$update public.produtos set codigo = repeat('A', 20) where id = '30000000-0000-0000-0000-000000001702'$$, '20 caracteres aceitos');
update public.produtos set codigo = null where id = '30000000-0000-0000-0000-000000001702';

-- Unicidade por loja
select throws_ok($$update public.produtos set codigo = 'CONJ163' where id = '30000000-0000-0000-0000-000000001702'$$, '23505', null,
  'dois produtos da mesma loja com o mesmo código são recusados');

-- Fora da vitrine
select hasnt_column('public', 'vitrine_produtos', 'codigo', 'vitrine_produtos não expõe o código');

-- criar_pedido grava o retrato do código
insert into public.cores (id, loja_id, produto_id, nome, hex) values
  ('40000000-0000-0000-0000-000000001701', '10000000-0000-0000-0000-000000001701', '30000000-0000-0000-0000-000000001701', 'Preta', '#000000'),
  ('40000000-0000-0000-0000-000000001702', '10000000-0000-0000-0000-000000001701', '30000000-0000-0000-0000-000000001702', 'Branca', '#ffffff');
insert into public.fotos (loja_id, cor_id, caminho, ordem) values
  ('10000000-0000-0000-0000-000000001701', '40000000-0000-0000-0000-000000001701', '10000000-0000-0000-0000-000000001701/30000000-0000-0000-0000-000000001701/40000000-0000-0000-0000-000000001701/60000000-0000-0000-0000-000000001701.webp', 0),
  ('10000000-0000-0000-0000-000000001701', '40000000-0000-0000-0000-000000001702', '10000000-0000-0000-0000-000000001701/30000000-0000-0000-0000-000000001702/40000000-0000-0000-0000-000000001702/60000000-0000-0000-0000-000000001702.webp', 0);
insert into public.variantes (id, loja_id, cor_id, tamanho, estoque) values
  ('50000000-0000-0000-0000-000000001701', '10000000-0000-0000-0000-000000001701', '40000000-0000-0000-0000-000000001701', 'P', 10),
  ('50000000-0000-0000-0000-000000001702', '10000000-0000-0000-0000-000000001701', '40000000-0000-0000-0000-000000001702', 'P', 10);
update public.produtos set status = 'publicado' where id in ('30000000-0000-0000-0000-000000001701', '30000000-0000-0000-0000-000000001702');

insert into privado.config (nome, valor)
values ('pedido_segredo_sha256', encode(extensions.digest('segredo-de-teste-com-32-caracteres!!', 'sha256'), 'hex'))
on conflict (nome) do update set valor = excluded.valor;

create temp table r (nome text primary key, resp jsonb);
grant all on r to anon, authenticated;
create function pg_temp.pedir(p_chave uuid, p_variante text, p_preco integer) returns jsonb
language sql as $$
  select public.criar_pedido('segredo-de-teste-com-32-caracteres!!', '10000000-0000-0000-0000-000000001701', p_chave, 'o17',
    '{"nome":"Ana Souza","whatsapp":"5511988887777","cidade":"Goiânia","uf":"GO"}',
    jsonb_build_array(jsonb_build_object('variante_id', p_variante, 'quantidade', 1, 'preco_centavos', p_preco)));
$$;
create function pg_temp.iniciar(p_conversa uuid, p_origem text) returns jsonb
language sql as $$
  select public.ia_iniciar_mensagem('segredo-de-teste-com-32-caracteres!!', '10000000-0000-0000-0000-000000001701', p_conversa, p_origem);
$$;
grant execute on function pg_temp.pedir(uuid, text, integer), pg_temp.iniciar(uuid, text) to anon, authenticated;

set local role anon;
insert into r values ('com', pg_temp.pedir('a0000000-0000-0000-0000-000000001701', '50000000-0000-0000-0000-000000001701', 8990));
insert into r values ('sem', pg_temp.pedir('a0000000-0000-0000-0000-000000001702', '50000000-0000-0000-0000-000000001702', 7990));
select is((select resp->>'ok' from r where nome = 'com'), 'true', 'pedido com código foi criado');
select is((select resp->'itens'->0->>'produto_codigo' from r where nome = 'com'), 'CONJ163', 'o JSON devolvido traz o código');
reset role;
select is((select produto_codigo from public.pedido_itens where pedido_id = (select (resp->>'id')::uuid from r where nome = 'com')),
  'CONJ163', 'pedido_itens grava produto_codigo');
select is((select produto_codigo from public.pedido_itens where pedido_id = (select (resp->>'id')::uuid from r where nome = 'sem')),
  null, 'sem código grava null');

-- Limites da assistente: 120 por hora e sem teto por conversa
insert into privado.ia_eventos (origem, tipo) select 'ip119', 'mensagem' from generate_series(1, 119);
insert into privado.ia_eventos (origem, tipo) select 'ip120', 'mensagem' from generate_series(1, 120);
set local role anon;
select is((pg_temp.iniciar(gen_random_uuid(), 'ip119'))->>'ok', 'true', '119 eventos na hora: passa');
select is((pg_temp.iniciar(gen_random_uuid(), 'ip120'))->>'motivo', 'limite_ip', '120 eventos na hora: limite_ip');
reset role;
insert into privado.ia_conversas (id, loja_id, total) values
  ('c0000000-0000-0000-0000-000000001730', '10000000-0000-0000-0000-000000001701', 30);
set local role anon;
select is((pg_temp.iniciar('c0000000-0000-0000-0000-000000001730', 'o30'))->>'ok', 'true', 'conversa com total 30 continua ok');

select * from finish();
rollback;
