begin;
create extension if not exists pgtap with schema extensions;
select plan(21);

insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000ad', 'ad@teste.com');
insert into public.lojas (id, dono_id, nome, slug, whatsapp, status) values
  ('10000000-0000-0000-0000-0000000000ad', '00000000-0000-0000-0000-0000000000ad', 'Loja AD', 'loja-ad11', '5511988887777', 'aprovada');
insert into public.categorias (id, loja_id, nome) values ('20000000-0000-0000-0000-0000000000ad', '10000000-0000-0000-0000-0000000000ad', 'Vestidos');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000ad","role":"authenticated"}', true);

insert into public.produtos (id, loja_id, categoria_id, nome, preco_centavos, tamanhos) values
  ('30000000-0000-0000-0000-0000000000ad', '10000000-0000-0000-0000-0000000000ad', '20000000-0000-0000-0000-0000000000ad', 'Vestido AD', 10000, '{P}');
-- primeira cor (ordem 0) sem foto; segunda (ordem 1) com uma foto
insert into public.cores (id, loja_id, produto_id, nome, hex, ordem) values
  ('40000000-0000-0000-0000-0000000000ad', '10000000-0000-0000-0000-0000000000ad', '30000000-0000-0000-0000-0000000000ad', 'Sem foto', '#000000', 0),
  ('40000000-0000-0000-0000-0000000000ae', '10000000-0000-0000-0000-0000000000ad', '30000000-0000-0000-0000-0000000000ad', 'Com foto', '#ff0000', 1);
insert into public.fotos (id, loja_id, cor_id, caminho, ordem) values
  ('60000000-0000-0000-0000-0000000000ae', '10000000-0000-0000-0000-0000000000ad', '40000000-0000-0000-0000-0000000000ae', '10000000-0000-0000-0000-0000000000ad/30000000-0000-0000-0000-0000000000ad/40000000-0000-0000-0000-0000000000ae/70000000-0000-0000-0000-0000000000ae.webp', 2);

select lives_ok(
  $$update public.produtos set status = 'publicado' where id = '30000000-0000-0000-0000-0000000000ad'$$,
  'primeira cor sem foto, segunda com foto: o produto publica');

reset role;
set local role anon;
select results_eq(
  $$select id from public.vitrine_cores where produto_id = '30000000-0000-0000-0000-0000000000ad'$$,
  $$values ('40000000-0000-0000-0000-0000000000ae'::uuid)$$,
  'vitrine_cores devolve só a cor com foto');
select is(
  (select capa_caminho from public.vitrine_produtos where id = '30000000-0000-0000-0000-0000000000ad'),
  '10000000-0000-0000-0000-0000000000ad/30000000-0000-0000-0000-0000000000ad/40000000-0000-0000-0000-0000000000ae/70000000-0000-0000-0000-0000000000ae.webp',
  'a capa é a foto da primeira cor que tem foto');

reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000ad","role":"authenticated"}', true);
insert into public.fotos (id, loja_id, cor_id, caminho, ordem) values
  ('60000000-0000-0000-0000-0000000000ad', '10000000-0000-0000-0000-0000000000ad', '40000000-0000-0000-0000-0000000000ad', '10000000-0000-0000-0000-0000000000ad/30000000-0000-0000-0000-0000000000ad/40000000-0000-0000-0000-0000000000ad/70000000-0000-0000-0000-0000000000ad.webp', 4);

reset role;
set local role anon;
select is(
  (select capa_caminho from public.vitrine_produtos where id = '30000000-0000-0000-0000-0000000000ad'),
  '10000000-0000-0000-0000-0000000000ad/30000000-0000-0000-0000-0000000000ad/40000000-0000-0000-0000-0000000000ad/70000000-0000-0000-0000-0000000000ad.webp',
  'foto na primeira cor move a capa para ela');
select is((select count(*)::int from public.vitrine_cores where produto_id = '30000000-0000-0000-0000-0000000000ad'), 2, 'as duas cores aparecem agora');

-- Caminhos estritos e únicos
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000ad","role":"authenticated"}', true);
select throws_ok(
  $$insert into public.fotos (loja_id, cor_id, caminho, ordem) values ('10000000-0000-0000-0000-0000000000ad', '40000000-0000-0000-0000-0000000000ae', '10000000-0000-0000-0000-0000000000ad/30000000-0000-0000-0000-0000000000ad/40000000-0000-0000-0000-0000000000ae/70000000-0000-0000-0000-0000000000af.webp?a=b', 0)$$,
  '23514', null, 'caminho com ?a=b é recusado');
select throws_ok(
  $$insert into public.fotos (loja_id, cor_id, caminho, ordem) values ('10000000-0000-0000-0000-0000000000ad', '40000000-0000-0000-0000-0000000000ae', '10000000-0000-0000-0000-0000000000ad/30000000-0000-0000-0000-0000000000ad/40000000-0000-0000-0000-0000000000ae/' || repeat('a', 300) || '.webp', 0)$$,
  '23514', null, 'caminho de 300 caracteres é recusado');
select throws_ok(
  $$insert into public.fotos (loja_id, cor_id, caminho, ordem) values ('10000000-0000-0000-0000-0000000000ad', '40000000-0000-0000-0000-0000000000ae', '10000000-0000-0000-0000-0000000000ad/30000000-0000-0000-0000-0000000000ad/40000000-0000-0000-0000-0000000000ae/70000000-0000-0000-0000-0000000000ae.webp', 0)$$,
  '23505', null, 'caminho duplicado é recusado');
select throws_ok(
  $$update public.lojas set logo_caminho = '10000000-0000-0000-0000-0000000000ad/logo/70000000-0000-0000-0000-0000000000ad.webp?x=1' where id = '10000000-0000-0000-0000-0000000000ad'$$,
  '23514', null, 'logo com query string é recusada');
select lives_ok(
  $$update public.lojas set logo_caminho = '10000000-0000-0000-0000-0000000000ad/logo/70000000-0000-0000-0000-0000000000ad.jpg' where id = '10000000-0000-0000-0000-0000000000ad'$$,
  'logo no formato correto é aceita');

-- Formato uuid 8-4-4-4-12 (migration 14): 36 caracteres hex/traço fora do formato são recusados
select throws_ok(
  $$insert into public.fotos (loja_id, cor_id, caminho, ordem) values ('10000000-0000-0000-0000-0000000000ad', '40000000-0000-0000-0000-0000000000ae', '10000000-0000-0000-0000-0000000000ad/30000000-0000-0000-0000-0000000000ad/40000000-0000-0000-0000-0000000000ae/------------------------------------.webp', 0)$$,
  '23514', null, 'foto com 36 traços no lugar do uuid é recusada');
select throws_ok(
  $$insert into public.fotos (loja_id, cor_id, caminho, ordem) values ('10000000-0000-0000-0000-0000000000ad', '40000000-0000-0000-0000-0000000000ae', '10000000-0000-0000-0000-0000000000ad/30000000-0000-0000-0000-0000000000ad/40000000-0000-0000-0000-0000000000ae/7000000-00000-0000-0000-0000000000af.webp', 0)$$,
  '23514', null, 'foto com traços fora de 8-4-4-4-12 é recusada');
select throws_ok(
  $$update public.lojas set logo_caminho = '10000000-0000-0000-0000-0000000000ad/logo/------------------------------------.webp' where id = '10000000-0000-0000-0000-0000000000ad'$$,
  '23514', null, 'logo com 36 traços no lugar do uuid é recusada');
select throws_ok(
  $$update public.lojas set logo_caminho = '10000000-0000-0000-0000-0000000000ad/logo/7000000-00000-0000-0000-0000000000ad.webp' where id = '10000000-0000-0000-0000-0000000000ad'$$,
  '23514', null, 'logo com traços fora de 8-4-4-4-12 é recusada');

-- Variantes: sem delete direto; grade, cor e produto continuam funcionando
select throws_ok(
  $$delete from public.variantes where cor_id = '40000000-0000-0000-0000-0000000000ae'$$,
  '42501', null, 'lojista não apaga variante direto');
select lives_ok(
  $$update public.produtos set tamanhos = '{M,G}' where id = '30000000-0000-0000-0000-0000000000ad'$$,
  'lojista muda a grade (variantes saem e entram pelos triggers)');
select is(
  (select array_agg(tamanho order by ordem) from public.variantes where cor_id = '40000000-0000-0000-0000-0000000000ae'),
  array['M', 'G'], 'a grade nova está nas variantes');
select lives_ok($$delete from public.cores where id = '40000000-0000-0000-0000-0000000000ad'$$, 'lojista apaga cor (variantes saem em cascata)');
select is(
  (select status from public.produtos where id = '30000000-0000-0000-0000-0000000000ad'),
  'publicado', 'a outra cor completa mantém o produto publicado');
select lives_ok($$delete from public.produtos where id = '30000000-0000-0000-0000-0000000000ad'$$, 'lojista apaga produto');
select is((select count(*)::int from public.variantes where loja_id = '10000000-0000-0000-0000-0000000000ad'), 0, 'nenhuma variante sobrou');

select * from finish();
rollback;
