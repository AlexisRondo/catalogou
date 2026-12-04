begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c1', 'c1@teste.com'),
  ('00000000-0000-0000-0000-0000000000c2', 'c2@teste.com');
insert into public.lojas (id, dono_id, nome, slug, whatsapp, status) values
  ('10000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c1', 'Loja C1', 'loja-c1', '5511988887777', 'aprovada'),
  ('10000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000c2', 'Loja C2', 'loja-c2', '5511988887777', 'aprovada');

select is((select cor_destaque from public.lojas where id = '10000000-0000-0000-0000-0000000000c1'), 'caramelo', 'cor de destaque padrão é caramelo');

set local role anon;
select is((select cor_destaque from public.vitrine_lojas where slug = 'loja-c1'), 'caramelo', 'vitrine_lojas expõe cor_destaque');

reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}', true);

select lives_ok($$update public.lojas set cor_destaque = 'vinho' where id = '10000000-0000-0000-0000-0000000000c1'$$, 'dona troca a cor de destaque');
select throws_ok($$update public.lojas set cor_destaque = 'roxo' where id = '10000000-0000-0000-0000-0000000000c1'$$, '23514', null, 'cor fora da lista é recusada');
select is_empty(
  $$update public.lojas set cor_destaque = 'preto' where id = '10000000-0000-0000-0000-0000000000c2' returning id$$,
  'lojista B não muda a cor da loja A');

reset role;
select is((select cor_destaque from public.lojas where id = '10000000-0000-0000-0000-0000000000c2'), 'caramelo', 'loja C2 segue caramelo');

select * from finish();
rollback;
