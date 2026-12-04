begin;
create extension if not exists pgtap with schema extensions;
select plan(23);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a7', 'a7@teste.com');
insert into public.lojas (id, dono_id, nome, slug, whatsapp) values
  ('10000000-0000-0000-0000-0000000000a7', '00000000-0000-0000-0000-0000000000a7', 'Loja A7', 'loja-a7i', '5511988887777');
insert into public.categorias (id, loja_id, nome) values
  ('20000000-0000-0000-0000-0000000000a7', '10000000-0000-0000-0000-0000000000a7', 'Vestidos');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a7","role":"authenticated"}', true);

-- R2/R3: a lojista ainda adiciona cor e muda a grade (os triggers rodam por ela)
insert into public.produtos (id, loja_id, categoria_id, nome, preco_centavos, tamanhos) values
  ('30000000-0000-0000-0000-0000000000a7', '10000000-0000-0000-0000-0000000000a7', '20000000-0000-0000-0000-0000000000a7', 'Vestido A7', 10000, '{P,M}');
select lives_ok(
  $$insert into public.cores (id, loja_id, produto_id, nome, hex) values ('40000000-0000-0000-0000-0000000000a7', '10000000-0000-0000-0000-0000000000a7', '30000000-0000-0000-0000-0000000000a7', 'Preto', '#000000')$$,
  'lojista adiciona cor');
select is(
  (select count(*)::int from public.variantes where cor_id = '40000000-0000-0000-0000-0000000000a7'),
  2, 'cor nova recebeu a grade pelos triggers');

-- R2: grants estreitos
select throws_ok(
  $$insert into public.variantes (loja_id, cor_id, tamanho, estoque) values ('10000000-0000-0000-0000-0000000000a7', '40000000-0000-0000-0000-0000000000a7', 'GG', 1)$$,
  '42501', null, 'lojista não insere variante direto');
select throws_ok(
  $$update public.variantes set tamanho = 'XG' where cor_id = '40000000-0000-0000-0000-0000000000a7'$$,
  '42501', null, 'lojista não altera variantes.tamanho');
select throws_ok(
  $$update public.cores set produto_id = '30000000-0000-0000-0000-0000000000a7' where id = '40000000-0000-0000-0000-0000000000a7'$$,
  '42501', null, 'lojista não altera cores.produto_id');
select lives_ok(
  $$update public.variantes set estoque = 4 where cor_id = '40000000-0000-0000-0000-0000000000a7' and tamanho = 'P'$$,
  'lojista altera estoque');
select lives_ok(
  $$update public.cores set nome = 'Preto fosco', hex = '#111111', ordem = 1 where id = '40000000-0000-0000-0000-0000000000a7'$$,
  'lojista altera nome, hex e ordem da cor');
select lives_ok(
  $$update public.produtos set tamanhos = '{P,M,G}' where id = '30000000-0000-0000-0000-0000000000a7'$$,
  'lojista muda a grade');
select results_eq(
  $$select tamanho, estoque from public.variantes where cor_id = '40000000-0000-0000-0000-0000000000a7' order by ordem$$,
  $$values ('P', 4), ('M', 0), ('G', 0)$$,
  'grade mudada pelos triggers preservando estoque');
select ok(
  not has_function_privilege('authenticated', 'public.cores_criar_variantes()', 'execute')
  and not has_function_privilege('authenticated', 'public.produtos_sincronizar_variantes()', 'execute')
  and not has_function_privilege('authenticated', 'public.produtos_rebaixar_incompleto()', 'execute'),
  'funções de trigger não são chamáveis direto');

-- fotos: só a ordem é atualizável
insert into public.fotos (id, loja_id, cor_id, caminho, ordem) values
  ('60000000-0000-0000-0000-0000000000a9', '10000000-0000-0000-0000-0000000000a7', '40000000-0000-0000-0000-0000000000a7', '10000000-0000-0000-0000-0000000000a7/30000000-0000-0000-0000-0000000000a7/40000000-0000-0000-0000-0000000000a7/70000009-0000-0000-0000-0000000000a7.webp', 4);
select throws_ok(
  $$update public.fotos set cor_id = '40000000-0000-0000-0000-0000000000a7' where id = '60000000-0000-0000-0000-0000000000a9'$$,
  '42501', null, 'lojista não altera fotos.cor_id');
select throws_ok(
  $$update public.fotos set caminho = '10000000-0000-0000-0000-0000000000a7/30000000-0000-0000-0000-0000000000a7/40000000-0000-0000-0000-0000000000a7/700000ee-0000-0000-0000-0000000000a7.webp' where id = '60000000-0000-0000-0000-0000000000a9'$$,
  '42501', null, 'lojista não altera fotos.caminho');
select lives_ok(
  $$update public.fotos set ordem = 3 where id = '60000000-0000-0000-0000-0000000000a9'$$,
  'lojista altera fotos.ordem');
delete from public.fotos where id = '60000000-0000-0000-0000-0000000000a9';

-- R1: produto publicado que fica incompleto volta a rascunho
insert into public.fotos (id, loja_id, cor_id, caminho, ordem) values
  ('60000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-0000000000a7', '40000000-0000-0000-0000-0000000000a7', '10000000-0000-0000-0000-0000000000a7/30000000-0000-0000-0000-0000000000a7/40000000-0000-0000-0000-0000000000a7/70000001-0000-0000-0000-0000000000a7.webp', 0),
  ('60000000-0000-0000-0000-0000000000a2', '10000000-0000-0000-0000-0000000000a7', '40000000-0000-0000-0000-0000000000a7', '10000000-0000-0000-0000-0000000000a7/30000000-0000-0000-0000-0000000000a7/40000000-0000-0000-0000-0000000000a7/70000002-0000-0000-0000-0000000000a7.webp', 1);
select lives_ok(
  $$update public.produtos set status = 'publicado' where id = '30000000-0000-0000-0000-0000000000a7'$$,
  'produto completo publica');
delete from public.fotos where id = '60000000-0000-0000-0000-0000000000a2';
select is(
  (select status from public.produtos where id = '30000000-0000-0000-0000-0000000000a7'),
  'publicado', 'apagar uma de duas fotos mantém publicado');
delete from public.fotos where id = '60000000-0000-0000-0000-0000000000a1';
select is(
  (select status from public.produtos where id = '30000000-0000-0000-0000-0000000000a7'),
  'rascunho', 'apagar a única foto volta a rascunho');
select isnt(
  (select publicado_em from public.produtos where id = '30000000-0000-0000-0000-0000000000a7'),
  null, 'publicado_em é mantido ao voltar a rascunho');
insert into public.fotos (loja_id, cor_id, caminho, ordem) values
  ('10000000-0000-0000-0000-0000000000a7', '40000000-0000-0000-0000-0000000000a7', '10000000-0000-0000-0000-0000000000a7/30000000-0000-0000-0000-0000000000a7/40000000-0000-0000-0000-0000000000a7/70000003-0000-0000-0000-0000000000a7.webp', 0);
select lives_ok(
  $$update public.produtos set status = 'publicado' where id = '30000000-0000-0000-0000-0000000000a7'$$,
  'republicar depois de adicionar foto funciona');

update public.produtos set tamanhos = '{}' where id = '30000000-0000-0000-0000-0000000000a7';
select is(
  (select status from public.produtos where id = '30000000-0000-0000-0000-0000000000a7'),
  'rascunho', 'esvaziar a grade volta a rascunho');

update public.produtos set tamanhos = '{G}' where id = '30000000-0000-0000-0000-0000000000a7';
update public.produtos set status = 'publicado' where id = '30000000-0000-0000-0000-0000000000a7';
-- a lojista não apaga variante direto (revogado em 10_ajustes_vitrine): o setup apaga como postgres
reset role;
delete from public.variantes where cor_id = '40000000-0000-0000-0000-0000000000a7';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a7","role":"authenticated"}', true);
select is(
  (select status from public.produtos where id = '30000000-0000-0000-0000-0000000000a7'),
  'rascunho', 'apagar a última variante volta a rascunho');

-- apagar a única cor de um produto publicado
update public.produtos set tamanhos = '{M}' where id = '30000000-0000-0000-0000-0000000000a7';
update public.produtos set status = 'publicado' where id = '30000000-0000-0000-0000-0000000000a7';
select is(
  (select status from public.produtos where id = '30000000-0000-0000-0000-0000000000a7'),
  'publicado', 'produto republicado para o teste da cor');
delete from public.cores where id = '40000000-0000-0000-0000-0000000000a7';
select is(
  (select status from public.produtos where id = '30000000-0000-0000-0000-0000000000a7'),
  'rascunho', 'apagar a única cor volta a rascunho');
select lives_ok(
  $$delete from public.produtos where id = '30000000-0000-0000-0000-0000000000a7'$$,
  'apagar produto continua permitido');

select * from finish();
rollback;
