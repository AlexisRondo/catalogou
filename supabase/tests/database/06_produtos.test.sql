begin;
create extension if not exists pgtap with schema extensions;
select plan(48);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a6', 'a6@teste.com'),
  ('00000000-0000-0000-0000-0000000000b6', 'b6@teste.com');

insert into public.lojas (id, dono_id, nome, slug, whatsapp) values
  ('10000000-0000-0000-0000-0000000000a6', '00000000-0000-0000-0000-0000000000a6', 'Loja A6', 'loja-a6p', '5511988887777'),
  ('10000000-0000-0000-0000-0000000000b6', '00000000-0000-0000-0000-0000000000b6', 'Loja B6', 'loja-b6p', '5511988887777');

-- Índices
select has_index('public', 'categorias', 'idx_categorias_loja_id', 'índice categorias(loja_id)');
select has_index('public', 'produtos', 'idx_produtos_loja_id', 'índice produtos(loja_id)');
select has_index('public', 'cores', 'idx_cores_loja_id', 'índice cores(loja_id)');
select has_index('public', 'fotos', 'idx_fotos_loja_id', 'índice fotos(loja_id)');
select has_index('public', 'variantes', 'idx_variantes_loja_id', 'índice variantes(loja_id)');
select has_index('public', 'produtos', 'idx_produtos_categoria_id', 'índice produtos(categoria_id)');
select has_index('public', 'cores', 'idx_cores_produto_id', 'índice cores(produto_id)');

-- Sessão da lojista A
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a6","role":"authenticated"}', true);

insert into public.categorias (id, loja_id, nome) values
  ('20000000-0000-0000-0000-0000000000a6', '10000000-0000-0000-0000-0000000000a6', 'Vestidos'),
  ('20000000-0000-0000-0000-0000000000a7', '10000000-0000-0000-0000-0000000000a6', 'Blusas'),
  ('20000000-0000-0000-0000-0000000000a8', '10000000-0000-0000-0000-0000000000a6', 'Saias');

-- Grade: normalização
insert into public.produtos (id, loja_id, categoria_id, nome, preco_centavos, tamanhos) values
  ('30000000-0000-0000-0000-0000000000a6', '10000000-0000-0000-0000-0000000000a6', '20000000-0000-0000-0000-0000000000a6', 'Vestido A6', 10000, '{p, m ,M, g}');
select is(
  (select tamanhos from public.produtos where id = '30000000-0000-0000-0000-0000000000a6'),
  array['P','M','G'], 'tamanhos normalizados: maiúsculas, sem espaços, sem duplicados, na ordem');
select throws_ok(
  $$insert into public.produtos (loja_id, categoria_id, nome, preco_centavos, tamanhos) values ('10000000-0000-0000-0000-0000000000a6', '20000000-0000-0000-0000-0000000000a6', 'Enorme', 10000, '{TAMANHOENORME}')$$,
  '23514', null, 'tamanho com mais de 10 caracteres é recusado');
select throws_ok(
  $$insert into public.produtos (loja_id, categoria_id, nome, preco_centavos, tamanhos) values ('10000000-0000-0000-0000-0000000000a6', '20000000-0000-0000-0000-0000000000a6', 'Muitos', 10000, '{1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16}')$$,
  '23514', null, '16 tamanhos são recusados');
select lives_ok(
  $$insert into public.produtos (loja_id, categoria_id, nome, preco_centavos, tamanhos) values ('10000000-0000-0000-0000-0000000000a6', '20000000-0000-0000-0000-0000000000a6', 'Quinze', 10000, '{1,2,3,4,5,6,7,8,9,10,11,12,13,14,15}')$$,
  '15 tamanhos são aceitos');

-- Grade: cor nova recebe toda a grade com estoque 0
insert into public.cores (id, loja_id, produto_id, nome, hex) values
  ('40000000-0000-0000-0000-0000000000a6', '10000000-0000-0000-0000-0000000000a6', '30000000-0000-0000-0000-0000000000a6', 'Preto', '#000000');
select results_eq(
  $$select tamanho, estoque, ordem from public.variantes where cor_id = '40000000-0000-0000-0000-0000000000a6' order by ordem$$,
  $$values ('P', 0, 0), ('M', 0, 1), ('G', 0, 2)$$,
  'cor nova nasce com uma variante por tamanho, estoque 0, ordem da lista');

-- Grade: mudar a lista preserva estoque dos que ficam
update public.variantes set estoque = 7 where cor_id = '40000000-0000-0000-0000-0000000000a6' and tamanho = 'P';
update public.variantes set estoque = 3 where cor_id = '40000000-0000-0000-0000-0000000000a6' and tamanho = 'M';
update public.produtos set tamanhos = '{P,G,gg}' where id = '30000000-0000-0000-0000-0000000000a6';
select results_eq(
  $$select tamanho, estoque, ordem from public.variantes where cor_id = '40000000-0000-0000-0000-0000000000a6' order by ordem$$,
  $$values ('P', 7, 0), ('G', 0, 1), ('GG', 0, 2)$$,
  'tamanho removido some, novo nasce com 0, estoque de P preservado, ordem segue a lista');
update public.produtos set tamanhos = '{G,P}' where id = '30000000-0000-0000-0000-0000000000a6';
select results_eq(
  $$select tamanho, estoque, ordem from public.variantes where cor_id = '40000000-0000-0000-0000-0000000000a6' order by ordem$$,
  $$values ('G', 0, 0), ('P', 7, 1)$$,
  'reordenar a lista reordena as variantes sem perder estoque');
insert into public.cores (id, loja_id, produto_id, nome, hex) values
  ('40000000-0000-0000-0000-0000000000a7', '10000000-0000-0000-0000-0000000000a6', '30000000-0000-0000-0000-0000000000a6', 'Branco', '#ffffff');
select results_eq(
  $$select tamanho, estoque from public.variantes where cor_id = '40000000-0000-0000-0000-0000000000a7' order by ordem$$,
  $$values ('G', 0), ('P', 0)$$,
  'cor criada depois recebe a grade atual');
select is(
  (select count(*)::int from public.variantes where cor_id in ('40000000-0000-0000-0000-0000000000a6', '40000000-0000-0000-0000-0000000000a7')),
  4, 'atualizar a grade mexe nas variantes de todas as cores');
-- lojista não altera variantes.tamanho: normalização testada como postgres
reset role;
update public.variantes set tamanho = ' xg ' where cor_id = '40000000-0000-0000-0000-0000000000a7' and tamanho = 'P';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a6","role":"authenticated"}', true);
select is(
  (select count(*)::int from public.variantes where cor_id = '40000000-0000-0000-0000-0000000000a7' and tamanho = 'XG'),
  1, 'tamanho de variante é normalizado');

-- Publicação
select throws_ok(
  $$update public.produtos set status = 'publicado' where id = '30000000-0000-0000-0000-0000000000a6'$$,
  '23514', 'produto incompleto', 'publicar com tamanhos mas sem foto é recusado');
insert into public.produtos (id, loja_id, categoria_id, nome, preco_centavos) values
  ('30000000-0000-0000-0000-0000000000a7', '10000000-0000-0000-0000-0000000000a6', '20000000-0000-0000-0000-0000000000a6', 'Sem nada', 10000);
select throws_ok(
  $$update public.produtos set status = 'publicado' where id = '30000000-0000-0000-0000-0000000000a7'$$,
  '23514', 'produto incompleto', 'publicar sem cor é recusado');
insert into public.cores (id, loja_id, produto_id, nome, hex) values
  ('40000000-0000-0000-0000-0000000000a8', '10000000-0000-0000-0000-0000000000a6', '30000000-0000-0000-0000-0000000000a7', 'Azul', '#0000ff');
insert into public.fotos (loja_id, cor_id, caminho, ordem) values
  ('10000000-0000-0000-0000-0000000000a6', '40000000-0000-0000-0000-0000000000a8', '10000000-0000-0000-0000-0000000000a6/30000000-0000-0000-0000-0000000000a7/40000000-0000-0000-0000-0000000000a8/70000000-0000-0000-0000-0000000000a6.webp', 0);
select throws_ok(
  $$update public.produtos set status = 'publicado' where id = '30000000-0000-0000-0000-0000000000a7'$$,
  '23514', 'produto incompleto', 'publicar com foto mas sem tamanho é recusado');
update public.produtos set tamanhos = '{U}' where id = '30000000-0000-0000-0000-0000000000a7';
select lives_ok(
  $$update public.produtos set status = 'publicado' where id = '30000000-0000-0000-0000-0000000000a7'$$,
  'produto completo publica');
select isnt(
  (select publicado_em from public.produtos where id = '30000000-0000-0000-0000-0000000000a7'),
  null, 'publicar define publicado_em');
select throws_ok(
  $$update public.produtos set publicado_em = now() where id = '30000000-0000-0000-0000-0000000000a7'$$,
  '42501', null, 'lojista não grava publicado_em');
select throws_ok(
  $$insert into public.produtos (loja_id, categoria_id, nome, preco_centavos, status) values ('10000000-0000-0000-0000-0000000000a6', '20000000-0000-0000-0000-0000000000a6', 'Direto', 10000, 'publicado')$$,
  '42501', null, 'lojista não cria produto já publicado (contornaria a regra)');

-- Fotos: caminho
select throws_ok(
  $$insert into public.fotos (loja_id, cor_id, caminho, ordem) values ('10000000-0000-0000-0000-0000000000a6', '40000000-0000-0000-0000-0000000000a8', '10000000-0000-0000-0000-0000000000b6/30000000-0000-0000-0000-0000000000a7/40000000-0000-0000-0000-0000000000a8/70000001-0000-0000-0000-0000000000a6.webp', 1)$$,
  '23514', null, 'foto com caminho de outra loja é recusada');
select throws_ok(
  $$insert into public.fotos (loja_id, cor_id, caminho, ordem) values ('10000000-0000-0000-0000-0000000000a6', '40000000-0000-0000-0000-0000000000a8', '10000000-0000-0000-0000-0000000000a6/../10000000-0000-0000-0000-0000000000b6/z.webp', 1)$$,
  '23514', null, 'foto com .. no caminho é recusada');

-- Logo
select lives_ok(
  $$update public.lojas set logo_caminho = '10000000-0000-0000-0000-0000000000a6/logo/70000000-0000-0000-0000-0000000000a6.webp' where id = '10000000-0000-0000-0000-0000000000a6'$$,
  'lojista grava a própria logo');
select throws_ok(
  $$update public.lojas set logo_caminho = '10000000-0000-0000-0000-0000000000b6/logo/70000000-0000-0000-0000-0000000000a6.webp' where id = '10000000-0000-0000-0000-0000000000a6'$$,
  '23514', null, 'logo na pasta de outra loja é recusada');
select throws_ok(
  $$update public.lojas set logo_caminho = '10000000-0000-0000-0000-0000000000a6/logo/../x.webp' where id = '10000000-0000-0000-0000-0000000000a6'$$,
  '23514', null, 'logo com .. é recusada');
select throws_ok(
  $$update public.lojas set logo_caminho = '10000000-0000-0000-0000-0000000000a6/outra/abc.webp' where id = '10000000-0000-0000-0000-0000000000a6'$$,
  '23514', null, 'logo fora de /logo/ é recusada');

-- Storage como A
select lives_ok(
  $$insert into storage.objects (bucket_id, name) values ('fotos', '10000000-0000-0000-0000-0000000000a6/x/y/z.webp')$$,
  'A grava na própria pasta do bucket fotos');
select throws_ok(
  $$insert into storage.objects (bucket_id, name) values ('fotos', '10000000-0000-0000-0000-0000000000b6/30000000-0000-0000-0000-0000000000a7/40000000-0000-0000-0000-0000000000a8/70000001-0000-0000-0000-0000000000a6.webp')$$,
  '42501', null, 'A não grava na pasta da loja B');
select throws_ok(
  $$insert into storage.objects (bucket_id, name) values ('fotos', 'solto.webp')$$,
  '42501', null, 'A não grava na raiz do bucket');

-- Storage como B
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b6","role":"authenticated"}', true);
select throws_ok(
  $$insert into storage.objects (bucket_id, name) values ('fotos', '10000000-0000-0000-0000-0000000000a6/x/y/b.webp')$$,
  '42501', null, 'B não grava na pasta da loja A');
set local storage.allow_delete_query = 'true';
with d as (delete from storage.objects where bucket_id = 'fotos' and name = '10000000-0000-0000-0000-0000000000a6/x/y/z.webp' returning 1)
select is(count(*)::int, 0, 'B não apaga objeto de A (0 linhas)') from d;
with u as (update storage.objects set name = '10000000-0000-0000-0000-0000000000b6/roubada.webp' where bucket_id = 'fotos' and name = '10000000-0000-0000-0000-0000000000a6/x/y/z.webp' returning 1)
select is(count(*)::int, 0, 'B não move objeto de A (0 linhas)') from u;
select lives_ok(
  $$insert into storage.objects (bucket_id, name) values ('fotos', '10000000-0000-0000-0000-0000000000b6/ok.webp')$$,
  'B grava na própria pasta');

-- A apaga o próprio objeto
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a6","role":"authenticated"}', true);
with d as (delete from storage.objects where bucket_id = 'fotos' and name = '10000000-0000-0000-0000-0000000000a6/x/y/z.webp' returning 1)
select is(count(*)::int, 1, 'A apaga o próprio objeto') from d;

-- Reordenar categorias (todas com ordem 0: empate)
select throws_ok(
  $$select public.mover_categoria('20000000-0000-0000-0000-0000000000a6', 'lado')$$,
  '22023', null, 'mover_categoria com direção inválida');
select public.mover_categoria('20000000-0000-0000-0000-0000000000a8', 'cima');
select results_eq(
  $$select id from public.categorias where loja_id = '10000000-0000-0000-0000-0000000000a6' order by ordem$$,
  $$values ('20000000-0000-0000-0000-0000000000a6'::uuid), ('20000000-0000-0000-0000-0000000000a8'::uuid), ('20000000-0000-0000-0000-0000000000a7'::uuid)$$,
  'mover_categoria cima troca com a vizinha, mesmo com empate de ordem');
select public.mover_categoria('20000000-0000-0000-0000-0000000000a8', 'baixo');
select results_eq(
  $$select id from public.categorias where loja_id = '10000000-0000-0000-0000-0000000000a6' order by ordem$$,
  $$values ('20000000-0000-0000-0000-0000000000a6'::uuid), ('20000000-0000-0000-0000-0000000000a7'::uuid), ('20000000-0000-0000-0000-0000000000a8'::uuid)$$,
  'mover_categoria baixo troca de volta');
select public.mover_categoria('20000000-0000-0000-0000-0000000000a8', 'baixo');
select public.mover_categoria('20000000-0000-0000-0000-0000000000a6', 'cima');
select results_eq(
  $$select id from public.categorias where loja_id = '10000000-0000-0000-0000-0000000000a6' order by ordem$$,
  $$values ('20000000-0000-0000-0000-0000000000a6'::uuid), ('20000000-0000-0000-0000-0000000000a7'::uuid), ('20000000-0000-0000-0000-0000000000a8'::uuid)$$,
  'mover_categoria nas pontas não muda nada');

-- Reordenar produtos (vizinha dentro da mesma categoria; todos com ordem 0)
insert into public.produtos (id, loja_id, categoria_id, nome, preco_centavos) values
  ('30000000-0000-0000-0000-0000000000a8', '10000000-0000-0000-0000-0000000000a6', '20000000-0000-0000-0000-0000000000a6', 'Terceiro', 10000),
  ('30000000-0000-0000-0000-0000000000a9', '10000000-0000-0000-0000-0000000000a6', '20000000-0000-0000-0000-0000000000a7', 'Outra categoria', 10000);
select throws_ok(
  $$select public.mover_produto('30000000-0000-0000-0000-0000000000a6', 'lado')$$,
  '22023', null, 'mover_produto com direção inválida');
select public.mover_produto('30000000-0000-0000-0000-0000000000a8', 'cima');
select is(
  (select ordem from public.produtos where id = '30000000-0000-0000-0000-0000000000a9'),
  0, 'mover_produto não mexe em produto de outra categoria');
select cmp_ok(
  (select ordem from public.produtos where id = '30000000-0000-0000-0000-0000000000a8'),
  '<',
  (select ordem from public.produtos where id = '30000000-0000-0000-0000-0000000000a7'),
  'mover_produto cima passa o produto à frente da vizinha');
select public.mover_produto('30000000-0000-0000-0000-0000000000a9', 'cima');
select is(
  (select ordem from public.produtos where id = '30000000-0000-0000-0000-0000000000a9'),
  0, 'mover_produto sozinho na categoria não muda');

-- B não move produto de A
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b6","role":"authenticated"}', true);
select lives_ok(
  $$select public.mover_produto('30000000-0000-0000-0000-0000000000a8', 'baixo')$$,
  'B chama mover_produto em produto de A sem erro');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a6","role":"authenticated"}', true);
select cmp_ok(
  (select ordem from public.produtos where id = '30000000-0000-0000-0000-0000000000a8'),
  '<',
  (select ordem from public.produtos where id = '30000000-0000-0000-0000-0000000000a7'),
  'produto de A continua na mesma posição depois da tentativa de B');

select * from finish();
rollback;
