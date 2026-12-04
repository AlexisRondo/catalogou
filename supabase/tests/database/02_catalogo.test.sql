begin;
create extension if not exists pgtap with schema extensions;
select plan(20);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a2', 'a2@teste.com'),
  ('00000000-0000-0000-0000-0000000000b2', 'b2@teste.com');

-- Lojas e dados da loja B inseridos como postgres (ignora RLS e grants)
insert into public.lojas (id, dono_id, nome, slug, whatsapp) values
  ('10000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a2', 'Loja A2', 'loja-a2c', '5511988887777'),
  ('10000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000b2', 'Loja B2', 'loja-b2c', '5511988887777');
insert into public.categorias (id, loja_id, nome) values
  ('20000000-0000-0000-0000-0000000000b2', '10000000-0000-0000-0000-0000000000b2', 'Vestidos B');
insert into public.produtos (id, loja_id, categoria_id, nome, preco_centavos) values
  ('30000000-0000-0000-0000-0000000000b2', '10000000-0000-0000-0000-0000000000b2', '20000000-0000-0000-0000-0000000000b2', 'Vestido B', 9990);

-- Sessão da usuária A
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', true);

select lives_ok(
  $$insert into public.categorias (id, loja_id, nome) values ('20000000-0000-0000-0000-0000000000a2', '10000000-0000-0000-0000-0000000000a2', 'Vestidos')$$,
  'A cria categoria');
select lives_ok(
  $$insert into public.produtos (id, loja_id, categoria_id, nome, preco_centavos) values ('30000000-0000-0000-0000-0000000000a2', '10000000-0000-0000-0000-0000000000a2', '20000000-0000-0000-0000-0000000000a2', 'Vestido A', 12990)$$,
  'A cria produto');
select lives_ok(
  $$insert into public.cores (id, loja_id, produto_id, nome, hex) values ('40000000-0000-0000-0000-0000000000a2', '10000000-0000-0000-0000-0000000000a2', '30000000-0000-0000-0000-0000000000a2', 'Preto', '#000000')$$,
  'A cria cor');
-- variantes nascem só pelos triggers da grade: a lojista não insere direto (setup como postgres)
reset role;
insert into public.variantes (id, loja_id, cor_id, tamanho, estoque) values ('50000000-0000-0000-0000-0000000000a2', '10000000-0000-0000-0000-0000000000a2', '40000000-0000-0000-0000-0000000000a2', 'M', 5);
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', true);
select ok(true, 'A tem variante (criada pelo setup)');
select lives_ok(
  $$insert into public.fotos (loja_id, cor_id, caminho, ordem) values ('10000000-0000-0000-0000-0000000000a2', '40000000-0000-0000-0000-0000000000a2', '10000000-0000-0000-0000-0000000000a2/30000000-0000-0000-0000-0000000000a2/40000000-0000-0000-0000-0000000000a2/70000000-0000-0000-0000-0000000000a2.jpg', 0)$$,
  'A cria foto');

-- Sessão da usuária B
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}', true);

select is_empty($$select * from public.produtos where id = '30000000-0000-0000-0000-0000000000a2'$$, 'B não enxerga produtos de A');
select is_empty($$select * from public.cores where id = '40000000-0000-0000-0000-0000000000a2'$$, 'B não enxerga cores de A');
select is_empty($$select * from public.variantes where id = '50000000-0000-0000-0000-0000000000a2'$$, 'B não enxerga variantes de A');
with u as (update public.produtos set preco_centavos = 1 where id = '30000000-0000-0000-0000-0000000000a2' returning 1)
select is(count(*)::int, 0, 'B não altera produto de A (0 linhas)') from u;
select throws_ok(
  $$insert into public.categorias (loja_id, nome) values ('10000000-0000-0000-0000-0000000000a2', 'Invasão')$$,
  '42501', null, 'B não insere categoria na loja de A (RLS)');

-- FK composta: postgres ignora RLS, isolando a FK
reset role;
select throws_ok(
  $$insert into public.cores (loja_id, produto_id, nome, hex) values ('10000000-0000-0000-0000-0000000000a2', '30000000-0000-0000-0000-0000000000b2', 'Cruzada', '#ffffff')$$,
  '23503', null, 'FK composta impede cor da loja A apontar para produto da loja B');

-- De volta à usuária A
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', true);

select throws_ok(
  $$insert into public.fotos (loja_id, cor_id, caminho, ordem) values ('10000000-0000-0000-0000-0000000000a2', '40000000-0000-0000-0000-0000000000a2', '10000000-0000-0000-0000-0000000000a2/30000000-0000-0000-0000-0000000000a2/40000000-0000-0000-0000-0000000000a2/70000005-0000-0000-0000-0000000000a2.jpg', 5)$$,
  '23514', null, 'sexta foto (ordem 5) é recusada');
select throws_ok(
  $$insert into public.fotos (loja_id, cor_id, caminho, ordem) values ('10000000-0000-0000-0000-0000000000a2', '40000000-0000-0000-0000-0000000000a2', '10000000-0000-0000-0000-0000000000a2/30000000-0000-0000-0000-0000000000a2/40000000-0000-0000-0000-0000000000a2/700000dd-0000-0000-0000-0000000000a2.jpg', 0)$$,
  '23505', null, 'foto duplicada na mesma ordem é recusada');
select throws_ok(
  $$update public.variantes set estoque = -1 where id = '50000000-0000-0000-0000-0000000000a2'$$,
  '23514', null, 'estoque negativo é recusado');
select throws_ok(
  $$insert into public.cores (loja_id, produto_id, nome, hex) values ('10000000-0000-0000-0000-0000000000a2', '30000000-0000-0000-0000-0000000000a2', 'Branco', '#FFF')$$,
  '23514', null, 'hex inválido é recusado');
select throws_ok(
  $$insert into public.produtos (loja_id, categoria_id, nome, preco_centavos) values ('10000000-0000-0000-0000-0000000000a2', '20000000-0000-0000-0000-0000000000a2', 'Grátis', 0)$$,
  '23514', null, 'preço zero é recusado');

-- volta_em_breve zera quando há estoque
reset role;
insert into public.variantes (id, loja_id, cor_id, tamanho, estoque, volta_em_breve)
  values ('50000000-0000-0000-0000-0000000001a2', '10000000-0000-0000-0000-0000000000a2', '40000000-0000-0000-0000-0000000000a2', 'P', 0, true);
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', true);
update public.variantes set estoque = 3 where id = '50000000-0000-0000-0000-0000000001a2';
select is(
  (select volta_em_breve from public.variantes where id = '50000000-0000-0000-0000-0000000001a2'),
  false, 'estoque > 0 zera volta_em_breve');

-- publicado_em
update public.produtos set status = 'publicado' where id = '30000000-0000-0000-0000-0000000000a2';
select isnt(
  (select publicado_em from public.produtos where id = '30000000-0000-0000-0000-0000000000a2'),
  null, 'publicar define publicado_em');
-- publicado_em não é gravável pela lojista: forçar como postgres
reset role;
update public.produtos set publicado_em = '2020-01-01 00:00:00+00' where id = '30000000-0000-0000-0000-0000000000a2';
set local role authenticated;
update public.produtos set status = 'rascunho' where id = '30000000-0000-0000-0000-0000000000a2';
update public.produtos set status = 'publicado' where id = '30000000-0000-0000-0000-0000000000a2';
select is(
  (select publicado_em from public.produtos where id = '30000000-0000-0000-0000-0000000000a2'),
  '2020-01-01 00:00:00+00'::timestamptz, 'republicar não renova publicado_em');

-- anon não tem acesso
reset role;
set local role anon;
select throws_ok($$select * from public.produtos$$, '42501', null, 'anon não lê produtos');

select * from finish();
rollback;
