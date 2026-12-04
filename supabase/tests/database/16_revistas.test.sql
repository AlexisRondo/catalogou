begin;
create extension if not exists pgtap with schema extensions;
select plan(15);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000d1', 'd1@teste.com'),
  ('00000000-0000-0000-0000-0000000000d2', 'd2@teste.com'),
  ('00000000-0000-0000-0000-0000000000d3', 'd3@teste.com');
insert into public.lojas (id, dono_id, nome, slug, whatsapp, status) values
  ('10000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d1', 'Loja D1', 'loja-d1', '5511988887777', 'aprovada'),
  ('10000000-0000-0000-0000-0000000000d2', '00000000-0000-0000-0000-0000000000d2', 'Loja D2', 'loja-d2', '5511988887777', 'aprovada'),
  ('10000000-0000-0000-0000-0000000000d3', '00000000-0000-0000-0000-0000000000d3', 'Loja D3', 'loja-d3', '5511988887777', 'pendente');
insert into public.categorias (id, loja_id, nome) values
  ('20000000-0000-0000-0000-0000000000d1', '10000000-0000-0000-0000-0000000000d1', 'Vestidos'),
  ('20000000-0000-0000-0000-0000000000d2', '10000000-0000-0000-0000-0000000000d2', 'Blusas');
insert into public.produtos (id, loja_id, categoria_id, nome, preco_centavos, tamanhos, status) values
  ('30000000-0000-0000-0000-0000000000d1', '10000000-0000-0000-0000-0000000000d1', '20000000-0000-0000-0000-0000000000d1', 'Vestido', 10000, '{P}', 'rascunho'),
  ('30000000-0000-0000-0000-0000000000d2', '10000000-0000-0000-0000-0000000000d2', '20000000-0000-0000-0000-0000000000d2', 'Blusa', 10000, '{P}', 'rascunho');
insert into public.cores (id, loja_id, produto_id, nome, hex) values
  ('40000000-0000-0000-0000-0000000000d1', '10000000-0000-0000-0000-0000000000d1', '30000000-0000-0000-0000-0000000000d1', 'Preto', '#000000'),
  ('40000000-0000-0000-0000-0000000000d2', '10000000-0000-0000-0000-0000000000d2', '30000000-0000-0000-0000-0000000000d2', 'Preto', '#000000');
insert into public.fotos (id, loja_id, cor_id, caminho, ordem) values
  ('50000000-0000-0000-0000-0000000000d1', '10000000-0000-0000-0000-0000000000d1', '40000000-0000-0000-0000-0000000000d1',
   '10000000-0000-0000-0000-0000000000d1/30000000-0000-0000-0000-0000000000d1/40000000-0000-0000-0000-0000000000d1/70000000-0000-0000-0000-0000000000d1.webp', 0),
  ('50000000-0000-0000-0000-0000000000d2', '10000000-0000-0000-0000-0000000000d2', '40000000-0000-0000-0000-0000000000d2',
   '10000000-0000-0000-0000-0000000000d2/30000000-0000-0000-0000-0000000000d2/40000000-0000-0000-0000-0000000000d2/70000000-0000-0000-0000-0000000000d2.webp', 0);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000d1","role":"authenticated"}', true);

select lives_ok($$update public.lojas set colecao_titulo = 'Coleção Inverno', capa_destaques_foto_id = '50000000-0000-0000-0000-0000000000d1', capa_novidades_foto_id = '50000000-0000-0000-0000-0000000000d1' where id = '10000000-0000-0000-0000-0000000000d1'$$, 'dona grava título da coleção e capas com foto da própria loja');
select lives_ok($$update public.categorias set capa_foto_id = '50000000-0000-0000-0000-0000000000d1' where id = '20000000-0000-0000-0000-0000000000d1'$$, 'dona grava a capa da categoria com foto da própria loja');
select throws_ok($$update public.lojas set capa_destaques_foto_id = '50000000-0000-0000-0000-0000000000d2' where id = '10000000-0000-0000-0000-0000000000d1'$$, '23514', 'foto de outra loja', 'capa de destaques com foto de outra loja é recusada');
select throws_ok($$update public.lojas set capa_novidades_foto_id = '50000000-0000-0000-0000-0000000000d2' where id = '10000000-0000-0000-0000-0000000000d1'$$, '23514', 'foto de outra loja', 'capa de novidades com foto de outra loja é recusada');
select throws_ok($$update public.categorias set capa_foto_id = '50000000-0000-0000-0000-0000000000d2' where id = '20000000-0000-0000-0000-0000000000d1'$$, '23514', 'foto de outra loja', 'capa de categoria com foto de outra loja é recusada');
select throws_ok($$update public.lojas set colecao_titulo = '' where id = '10000000-0000-0000-0000-0000000000d1'$$, '23514', null, 'título vazio é recusado');
select throws_ok($$update public.lojas set colecao_titulo = repeat('a', 41) where id = '10000000-0000-0000-0000-0000000000d1'$$, '23514', null, 'título com 41 caracteres é recusado');
select is_empty($$update public.lojas set colecao_titulo = 'Invadida' where id = '10000000-0000-0000-0000-0000000000d2' returning id$$, 'lojista D1 não muda o título da loja D2');
select is_empty($$update public.categorias set capa_foto_id = null where id = '20000000-0000-0000-0000-0000000000d2' returning id$$, 'lojista D1 não muda a capa da categoria da loja D2');

reset role;
select is((select colecao_titulo from public.lojas where id = '10000000-0000-0000-0000-0000000000d2'), null, 'loja D2 segue sem título');

set local role anon;
select results_eq(
  $$select colecao_titulo, capa_destaques_foto_id, capa_novidades_foto_id from public.vitrine_lojas where slug = 'loja-d1'$$,
  $$values ('Coleção Inverno'::text, '50000000-0000-0000-0000-0000000000d1'::uuid, '50000000-0000-0000-0000-0000000000d1'::uuid)$$,
  'anon lê título e capas em vitrine_lojas');
select is((select capa_foto_id from public.vitrine_categorias where id = '20000000-0000-0000-0000-0000000000d1'), '50000000-0000-0000-0000-0000000000d1'::uuid, 'anon lê capa_foto_id em vitrine_categorias');
select is_empty($$select 1 from public.vitrine_lojas where slug = 'loja-d3'$$, 'loja não aprovada segue sem linhas na vitrine');

reset role;
update public.produtos set status = 'publicado', publicado_em = '2026-01-02 03:04:05+00' where id = '30000000-0000-0000-0000-0000000000d1';
set local role anon;
select is((select publicado_em from public.vitrine_produtos where id = '30000000-0000-0000-0000-0000000000d1'), '2026-01-02 03:04:05+00'::timestamptz, 'anon lê publicado_em em vitrine_produtos');
reset role;
delete from public.fotos where id = '50000000-0000-0000-0000-0000000000d1';
select results_eq(
  $$select l.capa_destaques_foto_id is null and c.capa_foto_id is null from public.lojas l, public.categorias c where l.id = '10000000-0000-0000-0000-0000000000d1' and c.id = '20000000-0000-0000-0000-0000000000d1'$$,
  $$values (true)$$,
  'apagar a foto deixa as capas em null');

select * from finish();
rollback;
