begin;
create extension if not exists pgtap with schema extensions;
select plan(43);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'a1@teste.com'),
  ('00000000-0000-0000-0000-0000000000a2', 'a2@teste.com'),
  ('00000000-0000-0000-0000-0000000000a3', 'a3@teste.com'),
  ('00000000-0000-0000-0000-0000000000a4', 'a4@teste.com'),
  ('00000000-0000-0000-0000-0000000000a5', 'a5@teste.com'),
  ('00000000-0000-0000-0000-0000000000a6', 'a6@teste.com'),
  ('00000000-0000-0000-0000-0000000000a7', 'a7@teste.com'),
  ('00000000-0000-0000-0000-0000000000a8', 'a8@teste.com'),
  ('00000000-0000-0000-0000-0000000000ad', 'admin@teste.com');
insert into public.admins (user_id) values ('00000000-0000-0000-0000-0000000000ad');

insert into public.lojas (dono_id, nome, slug, whatsapp, status) values
  ('00000000-0000-0000-0000-0000000000a1', 'Loja da Maria', 'lojadamaria', '5511988887777', 'aprovada'),
  ('00000000-0000-0000-0000-0000000000a2', 'Loja da Maira', 'lojadamaira', '5511988887777', 'pendente'),
  ('00000000-0000-0000-0000-0000000000a3', 'Boutique Zeca', 'boutique-zeca', '5511988887777', 'pendente'),
  ('00000000-0000-0000-0000-0000000000a4', 'Recusada', 'recusada-loja', '5511988887777', 'pendente'),
  ('00000000-0000-0000-0000-0000000000a5', 'Suspensa', 'suspensa-loja', '5511988887777', 'suspensa'),
  ('00000000-0000-0000-0000-0000000000a7', 'Zzxy Qwerty', 'zzxyqwerty', '5511988887777', 'pendente'),
  ('00000000-0000-0000-0000-0000000000a8', 'Zzxy Qwertyy', 'zzxyqwertyy', '5511988887777', 'pendente');
update public.lojas set status = 'recusada', motivo_recusa = 'fotos ruins' where slug = 'recusada-loja';

set local role authenticated;

-- Admin com aal1 (senha sem segundo fator)
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000ad","role":"authenticated","aal":"aal1"}', true);
select throws_ok(
  $$select public.admin_definir_status_loja((select id from public.lojas where slug = 'lojadamaira'), 'aprovada')$$,
  '42501', null, 'admin aal1 não define status'
);
select throws_ok(
  $$select * from public.admin_listar_lojas()$$,
  '42501', null, 'admin aal1 não lista lojas'
);
select is(public.minha_conta_e_admin(), true, 'admin aal1 é reconhecida como admin');
select is((select count(*) from public.lojas), 0::bigint, 'admin aal1 não enxerga nenhuma loja');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', true);
select is(public.minha_conta_e_admin(), false, 'usuária comum não é admin');

-- Admin com aal2
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000ad","role":"authenticated","aal":"aal2"}', true);
select lives_ok(
  $$select public.admin_definir_status_loja((select id from public.lojas where slug = 'boutique-zeca'), 'aprovada')$$,
  'admin aal2 aprova'
);
select throws_ok(
  $$select public.admin_definir_status_loja('00000000-0000-0000-0000-00000000ffff', 'aprovada')$$,
  'P0002', null, 'id inexistente em admin_definir_status_loja'
);

-- Nome travado após aprovação
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', true);
select lives_ok(
  $$update public.lojas set nome = 'Loja da Maira 2'$$,
  'lojista renomeia loja pendente'
);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
select throws_ok(
  $$update public.lojas set nome = 'Outro'$$,
  '42501', null, 'lojista não renomeia loja aprovada'
);
select lives_ok(
  $$update public.lojas set whatsapp = '5511977776666'$$,
  'lojista aprovada ainda altera outros campos'
);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a5","role":"authenticated"}', true);
select throws_ok(
  $$update public.lojas set nome = 'Outro'$$,
  '42501', null, 'lojista não renomeia loja suspensa'
);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000ad","role":"authenticated","aal":"aal2"}', true);
select lives_ok(
  $$select public.admin_renomear_loja((select id from public.lojas where slug = 'boutique-zeca'), 'Boutique do Zeca')$$,
  'admin aal2 renomeia'
);
select is(
  (select nome from public.lojas where slug = 'boutique-zeca'),
  'Boutique do Zeca', 'nome alterado pela admin'
);
select throws_ok(
  $$select public.admin_renomear_loja('00000000-0000-0000-0000-00000000ffff', 'Xx')$$,
  'P0002', null, 'admin_renomear_loja com id inexistente'
);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000ad","role":"authenticated","aal":"aal1"}', true);
select throws_ok(
  $$select public.admin_renomear_loja((select id from public.lojas where slug = 'lojadamaria'), 'Hack')$$,
  '42501', null, 'admin aal1 não renomeia'
);

-- Reenviar para análise
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a4","role":"authenticated"}', true);
select lives_ok($$select public.reenviar_para_analise()$$, 'recusada reenvia');
select is(
  (select status || '/' || coalesce(motivo_recusa, 'nulo') from public.lojas where slug = 'recusada-loja'),
  'pendente/nulo', 'volta a pendente sem motivo'
);
select throws_ok($$select public.reenviar_para_analise()$$, '22023', null, 'pendente não reenvia');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a5","role":"authenticated"}', true);
select throws_ok($$select public.reenviar_para_analise()$$, '22023', null, 'suspensa não reenvia');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a6","role":"authenticated"}', true);
select throws_ok($$select public.reenviar_para_analise()$$, 'P0002', null, 'sem loja: P0002');

-- slug_disponivel
select ok(public.slug_disponivel('loja-livre'), 'slug livre');
select ok(not public.slug_disponivel('lojadamaria'), 'slug já usado indisponível');
select ok(not public.slug_disponivel('painel'), 'slug reservado indisponível');
select ok(not public.slug_disponivel('A B'), 'slug fora do formato indisponível');

-- Corrida: loja já aprovada não volta a pendente por reenviar
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
select throws_ok($$select public.reenviar_para_analise()$$, '22023', null, 'aprovada não reenvia');
select is((select status from public.lojas where slug = 'lojadamaria'), 'aprovada', 'aprovada continua aprovada');

-- Motivo aparado e limitado; nome esperado
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000ad","role":"authenticated","aal":"aal2"}', true);
select lives_ok(
  $$select public.admin_definir_status_loja((select id from public.lojas where slug = 'zzxyqwerty'), 'recusada', '  fotos ruins  ')$$,
  'recusa com motivo cercado de espaços');
select is((select motivo_recusa from public.lojas where slug = 'zzxyqwerty'), 'fotos ruins', 'motivo gravado aparado');
select throws_ok(
  $$select public.admin_definir_status_loja((select id from public.lojas where slug = 'zzxyqwerty'), 'recusada', repeat('x', 501))$$,
  '22023', null, 'motivo de 501 caracteres é recusado');
select throws_ok(
  $$select public.admin_definir_status_loja((select id from public.lojas where slug = 'zzxyqwertyy'), 'suspensa', null, 'Nome antigo')$$,
  '40001', 'loja mudou', 'nome esperado divergente: 40001');
select lives_ok(
  $$select public.admin_definir_status_loja((select id from public.lojas where slug = 'zzxyqwertyy'), 'suspensa', null, 'Zzxy Qwertyy')$$,
  'nome esperado igual: ok');
select throws_ok(
  $$select public.admin_definir_status_loja((select id from public.lojas where slug = 'zzxyqwertyy'), 'suspensa', null, null, 'outro-slug')$$,
  '40001', 'loja mudou', 'slug esperado divergente: 40001');
select lives_ok(
  $$select public.admin_definir_status_loja((select id from public.lojas where slug = 'zzxyqwertyy'), 'suspensa', null, 'Zzxy Qwertyy', 'zzxyqwertyy')$$,
  'nome e slug esperados iguais: ok');

-- alterar_meu_slug
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a4","role":"authenticated"}', true);
select lives_ok($$select public.alterar_meu_slug('nova-recusada')$$, 'pendente troca o endereço');
select is((select slug from public.lojas where dono_id = '00000000-0000-0000-0000-0000000000a4'), 'nova-recusada', 'endereço trocado');
select throws_ok($$select public.alterar_meu_slug('lojadamaria')$$, '23505', null, 'endereço ocupado');
select throws_ok($$select public.alterar_meu_slug('painel')$$, '23514', null, 'endereço reservado');
select throws_ok($$select public.alterar_meu_slug('A B')$$, '23514', null, 'endereço fora do formato');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
select throws_ok($$select public.alterar_meu_slug('maria-nova')$$, '22023', null, 'aprovada não troca o endereço');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a6","role":"authenticated"}', true);
select throws_ok($$select public.alterar_meu_slug('sem-loja')$$, 'P0002', null, 'sem loja: P0002');

-- Alerta de nome parecido
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000ad","role":"authenticated","aal":"aal2"}', true);
select is(
  (select parecida_com from public.admin_listar_lojas() where slug = 'lojadamaira'),
  'lojadamaria', 'pendente parecida aponta a aprovada'
);
select ok(
  exists (select 1 from public.admin_listar_lojas() where slug = 'suspensa-loja')
  and (select parecida_com from public.admin_listar_lojas() where slug = 'suspensa-loja') is null,
  'loja sem parecida: linha existe e parecida_com é null'
);
select ok(
  exists (select 1 from public.admin_listar_lojas() where slug = 'zzxyqwerty')
  and (select parecida_com from public.admin_listar_lojas() where slug = 'zzxyqwerty') is null,
  'única loja parecida não aprovada (pendente/suspensa): null'
);

select * from finish();
rollback;
