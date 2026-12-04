begin;
create extension if not exists pgtap with schema extensions;
select plan(20);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@teste.com'),
  ('00000000-0000-0000-0000-00000000000b', 'b@teste.com'),
  ('00000000-0000-0000-0000-0000000000ad', 'admin@teste.com'),
  ('00000000-0000-0000-0000-00000000000c', 'c@teste.com');

-- admins só pode ser preenchida pelo postgres (sem grants para usuários)
insert into public.admins (user_id) values ('00000000-0000-0000-0000-0000000000ad');

-- Sessão da usuária A
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);

select lives_ok(
  $$insert into public.lojas (nome, slug, whatsapp) values ('Loja A', 'loja-a', '5511988887777')$$,
  'A cria a própria loja'
);
select is(
  (select dono_id from public.lojas where slug = 'loja-a'),
  '00000000-0000-0000-0000-00000000000a'::uuid,
  'dono_id vem de auth.uid()'
);
select is(
  (select status from public.lojas where slug = 'loja-a'),
  'pendente',
  'loja nasce pendente'
);
select throws_ok(
  $$insert into public.lojas (nome, slug, whatsapp) values ('Loja A2', 'loja-a2', '5511988887777')$$,
  '23505', null, 'A não cria segunda loja (dono_id único)'
);
-- Sessão da usuária C (sem loja): cada recusa abaixo vem da validação, não de dono_id único
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select throws_ok(
  $$insert into public.lojas (nome, slug, whatsapp) values ('Outra', 'painel', '5511988887777')$$,
  '23514', 'slug reservado', 'slug reservado é recusado'
);
select throws_ok(
  $$insert into public.lojas (nome, slug, whatsapp) values ('Outra', 'Loja A', '5511988887777')$$,
  '23514', null, 'slug fora do formato é recusado'
);
select throws_ok(
  $$insert into public.lojas (nome, slug, whatsapp) values ('Outra', 'a', '5511988887777')$$,
  '23514', null, 'slug curto demais é recusado'
);
select throws_ok(
  $$insert into public.lojas (nome, slug, whatsapp) values ('Outra', 'loja--dupla', '5511988887777')$$,
  '23514', null, 'slug com hífen duplo é recusado'
);
select throws_ok(
  $$insert into public.lojas (nome, slug, whatsapp) values ('Outra', 'outra-loja', '11988887777')$$,
  '23514', null, 'WhatsApp sem DDI é recusado'
);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);

select throws_ok(
  $$update public.lojas set status = 'aprovada'$$,
  '42501', null, 'A não altera o próprio status (permissão de coluna)'
);
select throws_ok(
  $$update public.lojas set slug = 'outra'$$,
  '42501', null, 'A não altera o slug'
);

select throws_ok(
  $$update public.lojas set whatsapp = '(11) abc'$$,
  '23514', null, 'A não atualiza WhatsApp para formato inválido'
);

-- Sessão da usuária B
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);

select is_empty(
  $$select * from public.lojas where slug = 'loja-a'$$,
  'B não enxerga a loja de A'
);

-- A tenta chamar função de admin
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select throws_ok(
  $$select public.admin_definir_status_loja((select id from public.lojas where slug = 'loja-a'), 'aprovada')$$,
  '42501', null, 'A não executa admin_definir_status_loja'
);
select throws_ok(
  $$select * from public.admins$$,
  '42501', null, 'A não lê a tabela admins'
);

-- Admin (eh_admin() exige sessão aal2)
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000ad","role":"authenticated","aal":"aal2"}', true);
select lives_ok(
  $$select public.admin_definir_status_loja((select id from public.lojas where slug = 'loja-a'), 'aprovada')$$,
  'admin aprova a loja'
);
select throws_ok(
  $$select public.admin_definir_status_loja((select id from public.lojas where slug = 'loja-a'), 'recusada')$$,
  '22023', null, 'admin não recusa sem motivo'
);
select is(
  (select status from public.lojas where slug = 'loja-a'),
  'aprovada',
  'status resultante é aprovada'
);

-- B tenta inserir com dono_id = A
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select throws_ok(
  $$insert into public.lojas (dono_id, nome, slug, whatsapp) values ('00000000-0000-0000-0000-00000000000a', 'Loja B', 'loja-b', '5511988887777')$$,
  '42501', null, 'B não define dono_id (permissão de coluna)'
);

-- Apagar a conta da dona não pode levar a loja e os pedidos junto
reset role;
select throws_ok(
  $$delete from auth.users where id = '00000000-0000-0000-0000-00000000000a'$$,
  '23503', null, 'conta com loja não pode ser apagada'
);

select * from finish();
rollback;
