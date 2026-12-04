begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

-- (a) nenhuma política do schema public usa auth.uid() fora de um select
select is(
  (select count(*)::int from pg_policies p,
          lateral (select replace(replace(replace(coalesce(p.qual, '') || ' ' || coalesce(p.with_check, ''),
                     '( SELECT auth.uid() AS uid)', ''), '( SELECT eh_admin() AS eh_admin)', ''),
                     '( SELECT public.eh_admin() AS eh_admin)', '') as t) x
    where p.schemaname = 'public' and (x.t like '%auth.uid()%' or x.t like '%eh_admin()%')),
  0, 'nenhuma política usa auth.uid() ou eh_admin() fora de um select');

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a8', 'a8@teste.com'),
  ('00000000-0000-0000-0000-0000000000b8', 'b8@teste.com');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a8","role":"authenticated"}', true);

-- (c) dona insere e atualiza a própria loja
select lives_ok($$insert into public.lojas (nome, slug, whatsapp) values ('Loja A8', 'loja-a8f', '5511988887777')$$,
  'dona insere a própria loja');
select lives_ok($$update public.lojas set cor_destaque = 'vinho' where slug = 'loja-a8f'$$,
  'dona atualiza a própria loja');
select is((select cor_destaque from public.lojas where slug = 'loja-a8f'), 'vinho', 'atualização valeu');
reset role;
create temp table _l8 as select id from public.lojas where slug = 'loja-a8f';
grant select on _l8 to authenticated;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a8","role":"authenticated"}', true);

-- (c) outra dona não atualiza a loja
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b8","role":"authenticated"}', true);
update public.lojas set cor_destaque = 'oliva' where id = (select id from _l8);
reset role;
select is((select cor_destaque from public.lojas where id = (select id from _l8)), 'vinho', 'outra dona não atualiza a loja');

select * from finish();
rollback;
