begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a9', 'a9@teste.com'),
  ('00000000-0000-0000-0000-0000000000b9', 'b9@teste.com');
insert into public.lojas (id, dono_id, nome, slug, whatsapp) values
  ('10000000-0000-0000-0000-0000000000a9', '00000000-0000-0000-0000-0000000000a9', 'Loja A9', 'loja-a9c', '5511988887777'),
  ('10000000-0000-0000-0000-0000000000b9', '00000000-0000-0000-0000-0000000000b9', 'Loja B9', 'loja-b9c', '5511988887777');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a9","role":"authenticated"}', true);

insert into public.categorias (id, loja_id, nome) values ('20000000-0000-0000-0000-0000000000a9', '10000000-0000-0000-0000-0000000000a9', 'Vestidos');
insert into public.produtos (id, loja_id, categoria_id, nome, preco_centavos, tamanhos) values
  ('30000000-0000-0000-0000-0000000000a9', '10000000-0000-0000-0000-0000000000a9', '20000000-0000-0000-0000-0000000000a9', 'Vestido', 10000, '{P}');
insert into public.cores (id, loja_id, produto_id, nome, hex) values
  ('40000000-0000-0000-0000-0000000000a9', '10000000-0000-0000-0000-0000000000a9', '30000000-0000-0000-0000-0000000000a9', 'Preto', '#000000');
insert into public.fotos (id, loja_id, cor_id, caminho, ordem)
select ('5000000' || i || '-0000-0000-0000-0000000000a9')::uuid, '10000000-0000-0000-0000-0000000000a9',
       '40000000-0000-0000-0000-0000000000a9', '10000000-0000-0000-0000-0000000000a9/30000000-0000-0000-0000-0000000000a9/40000000-0000-0000-0000-0000000000a9/7000000' || i || '-0000-0000-0000-0000000000a9.webp', i
  from generate_series(0, 4) i;

select lives_ok($$select public.fotos_tornar_capa('50000003-0000-0000-0000-0000000000a9')$$, 'tornar capa com 5 fotos funciona');
select results_eq(
  $$select substr(caminho, 119, 1), ordem::int from public.fotos where cor_id = '40000000-0000-0000-0000-0000000000a9' order by ordem$$,
  $$values ('3', 0), ('0', 1), ('1', 2), ('2', 3), ('4', 4)$$,
  'a escolhida vai a 0 e as anteriores descem uma posição');
select lives_ok($$select public.fotos_tornar_capa('50000003-0000-0000-0000-0000000000a9')$$, 'capa atual continua capa');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b9","role":"authenticated"}', true);
select throws_ok($$select public.fotos_tornar_capa('50000004-0000-0000-0000-0000000000a9')$$, 'P0002', null, 'outra loja não enxerga a foto');
reset role;
select is(
  (select ordem::int from public.fotos where id = '50000004-0000-0000-0000-0000000000a9'), 4, 'foto alheia não mudou');

select * from finish();
rollback;
