begin;
create extension if not exists pgtap with schema extensions;
select plan(60);

-- Lojas A e B aprovadas, cada uma com um produto publicado.
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000001401', 'p14a@teste.com'),
  ('00000000-0000-0000-0000-000000001402', 'p14b@teste.com');
insert into public.lojas (id, dono_id, nome, slug, whatsapp, status) values
  ('10000000-0000-0000-0000-000000001401', '00000000-0000-0000-0000-000000001401', 'Loja Catorze A', 'loja-14a', '5511988887777', 'aprovada'),
  ('10000000-0000-0000-0000-000000001402', '00000000-0000-0000-0000-000000001402', 'Loja Catorze B', 'loja-14b', '5511977776666', 'aprovada');
insert into public.categorias (id, loja_id, nome) values
  ('20000000-0000-0000-0000-000000001401', '10000000-0000-0000-0000-000000001401', 'Blusas'),
  ('20000000-0000-0000-0000-000000001402', '10000000-0000-0000-0000-000000001402', 'Saias');
insert into public.produtos (id, loja_id, categoria_id, nome, preco_centavos) values
  ('30000000-0000-0000-0000-000000001401', '10000000-0000-0000-0000-000000001401', '20000000-0000-0000-0000-000000001401', 'Blusa Laço', 3990),
  ('30000000-0000-0000-0000-000000001402', '10000000-0000-0000-0000-000000001402', '20000000-0000-0000-0000-000000001402', 'Saia Midi', 5000);
insert into public.cores (id, loja_id, produto_id, nome, hex) values
  ('40000000-0000-0000-0000-000000001401', '10000000-0000-0000-0000-000000001401', '30000000-0000-0000-0000-000000001401', 'Preta', '#000000'),
  ('40000000-0000-0000-0000-000000001402', '10000000-0000-0000-0000-000000001402', '30000000-0000-0000-0000-000000001402', 'Azul', '#0000ff');
insert into public.fotos (loja_id, cor_id, caminho, ordem) values
  ('10000000-0000-0000-0000-000000001401', '40000000-0000-0000-0000-000000001401', '10000000-0000-0000-0000-000000001401/30000000-0000-0000-0000-000000001401/40000000-0000-0000-0000-000000001401/60000000-0000-0000-0000-000000001401.webp', 0),
  ('10000000-0000-0000-0000-000000001402', '40000000-0000-0000-0000-000000001402', '10000000-0000-0000-0000-000000001402/30000000-0000-0000-0000-000000001402/40000000-0000-0000-0000-000000001402/60000000-0000-0000-0000-000000001402.webp', 0);
-- A: P 10, M 3, G 10 (será apagada), GG 8; B: P 10.
insert into public.variantes (id, loja_id, cor_id, tamanho, estoque) values
  ('50000000-0000-0000-0000-000000001401', '10000000-0000-0000-0000-000000001401', '40000000-0000-0000-0000-000000001401', 'P', 10),
  ('50000000-0000-0000-0000-000000001402', '10000000-0000-0000-0000-000000001401', '40000000-0000-0000-0000-000000001401', 'M', 3),
  ('50000000-0000-0000-0000-000000001403', '10000000-0000-0000-0000-000000001401', '40000000-0000-0000-0000-000000001401', 'G', 10),
  ('50000000-0000-0000-0000-000000001404', '10000000-0000-0000-0000-000000001401', '40000000-0000-0000-0000-000000001401', 'GG', 8),
  ('50000000-0000-0000-0000-000000001420', '10000000-0000-0000-0000-000000001402', '40000000-0000-0000-0000-000000001402', 'P', 10);
update public.produtos set status = 'publicado'
 where id in ('30000000-0000-0000-0000-000000001401', '30000000-0000-0000-0000-000000001402');

insert into privado.config (nome, valor)
values ('pedido_segredo_sha256', encode(extensions.digest('segredo-teste', 'sha256'), 'hex'))
on conflict (nome) do update set valor = excluded.valor;

-- Pedidos (nome -> id) e respostas das RPCs
create temp table ped (nome text primary key, id uuid);
create temp table r (nome text primary key, resp jsonb);
grant all on ped, r to anon, authenticated;

create function pg_temp.pedir(p_nome text, p_loja uuid, p_whats text, p_itens jsonb) returns void
language sql as $$
  insert into ped
  select p_nome, (public.criar_pedido('segredo-teste', p_loja, gen_random_uuid(), p_whats,
    jsonb_build_object('nome', 'Ana Souza', 'whatsapp', p_whats), p_itens)->>'id')::uuid;
$$;
create function pg_temp.pid(p_nome text) returns uuid language sql as $$ select id from ped where nome = p_nome $$;
create function pg_temp.estoque(p_variante text) returns integer language sql as $$
  select estoque from public.variantes where id = p_variante::uuid
$$;
grant execute on function pg_temp.pedir(text, uuid, text, jsonb), pg_temp.pid(text), pg_temp.estoque(text) to anon, authenticated;

set local role anon;
select pg_temp.pedir('pc', '10000000-0000-0000-0000-000000001401', '5511900000001',
  '[{"variante_id":"50000000-0000-0000-0000-000000001401","quantidade":4,"preco_centavos":3990},
    {"variante_id":"50000000-0000-0000-0000-000000001404","quantidade":2,"preco_centavos":3990}]');
select pg_temp.pedir('pf', '10000000-0000-0000-0000-000000001401', '5511900000002',
  '[{"variante_id":"50000000-0000-0000-0000-000000001401","quantidade":1,"preco_centavos":3990},
    {"variante_id":"50000000-0000-0000-0000-000000001402","quantidade":3,"preco_centavos":3990}]');
select pg_temp.pedir('pe', '10000000-0000-0000-0000-000000001401', '5511900000003',
  '[{"variante_id":"50000000-0000-0000-0000-000000001401","quantidade":1,"preco_centavos":3990}]');
select pg_temp.pedir('pv', '10000000-0000-0000-0000-000000001401', '5511900000004',
  '[{"variante_id":"50000000-0000-0000-0000-000000001401","quantidade":1,"preco_centavos":3990}]');
select pg_temp.pedir('pr', '10000000-0000-0000-0000-000000001401', '5511900000005',
  '[{"variante_id":"50000000-0000-0000-0000-000000001401","quantidade":1,"preco_centavos":3990},
    {"variante_id":"50000000-0000-0000-0000-000000001403","quantidade":1,"preco_centavos":3990}]');
select pg_temp.pedir('pd', '10000000-0000-0000-0000-000000001401', '5511900000006',
  '[{"variante_id":"50000000-0000-0000-0000-000000001401","quantidade":2,"preco_centavos":3990}]');
select pg_temp.pedir('pcan', '10000000-0000-0000-0000-000000001401', '5511900000007',
  '[{"variante_id":"50000000-0000-0000-0000-000000001401","quantidade":1,"preco_centavos":3990}]');
select pg_temp.pedir('pa', '10000000-0000-0000-0000-000000001401', '5511900000008',
  '[{"variante_id":"50000000-0000-0000-0000-000000001401","quantidade":2,"preco_centavos":3990},
    {"variante_id":"50000000-0000-0000-0000-000000001404","quantidade":1,"preco_centavos":3990}]');
select pg_temp.pedir('pb', '10000000-0000-0000-0000-000000001402', '5511900000009',
  '[{"variante_id":"50000000-0000-0000-0000-000000001420","quantidade":1,"preco_centavos":5000}]');
reset role;

select is((select count(id)::int from ped), 9, 'os nove pedidos de teste foram criados');

-- Itens (nome -> id), lidos como postgres
create temp table it (nome text primary key, id uuid);
grant all on it to authenticated;
insert into it
select p.nome || ':' || right(i.variante_id::text, 2), i.id
  from public.pedido_itens i join ped p on p.id = i.pedido_id;
create function pg_temp.iid(p_nome text) returns uuid language sql as $$ select id from it where nome = p_nome $$;
grant execute on function pg_temp.iid(text) to authenticated;

-- Manipulações como postgres
update public.pedidos set expira_em = now() - interval '1 hour' where id = pg_temp.pid('pe');
update public.pedidos set expira_em = now() - interval '37 hours' where id = pg_temp.pid('pv');
update public.variantes set estoque = 1 where id = '50000000-0000-0000-0000-000000001402';
delete from public.variantes where id = '50000000-0000-0000-0000-000000001403';

-- Dona de A
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000001401","role":"authenticated"}', true);

-- 1. View
select is((select situacao from public.pedidos_painel where id = pg_temp.pid('pe')), 'expirado', 'pendente vencido aparece como expirado');
select is((select situacao from public.pedidos_painel where id = pg_temp.pid('pa')), 'pendente', 'pendente fresco aparece como pendente');
select results_eq(
  $$select pecas, total_centavos from public.pedidos_painel where id = pg_temp.pid('pc')$$,
  $$values (6, 23940::bigint)$$,
  'pecas e total_centavos batem com os itens (4 + 2 a 39,90)');
select results_eq(
  $$select numero, cliente_nome, cliente_whatsapp from public.pedidos_painel where id = pg_temp.pid('pc')$$,
  $$values (1, 'Ana Souza', '5511900000001')$$,
  'view traz número e dados da cliente');
select is((select count(*)::int from public.pedidos_painel), 8, 'dona de A vê os 8 pedidos de A');
select col_type_is('public', 'pedidos_painel', 'total_centavos', 'bigint', 'total_centavos é bigint (pedido grande não estoura)');

-- 2. Confirmar
insert into r values ('c1', public.confirmar_pedido(pg_temp.pid('pc')));
select is((select resp from r where nome = 'c1'), '{"ok":true}'::jsonb, 'confirmar devolve ok');
select is(pg_temp.estoque('50000000-0000-0000-0000-000000001401'), 6, 'confirmar desconta 4 da variante P (10 -> 6)');
select is(pg_temp.estoque('50000000-0000-0000-0000-000000001404'), 6, 'confirmar desconta 2 da variante GG (8 -> 6)');
select results_eq(
  $$select situacao, confirmado_em is not null from public.pedidos_painel where id = pg_temp.pid('pc')$$,
  $$values ('confirmado', true)$$,
  'pedido confirmado muda a situação e grava confirmado_em');
insert into r values ('c2', public.confirmar_pedido(pg_temp.pid('pc')));
select is((select resp from r where nome = 'c2'), '{"ok":false,"motivo":"estado"}'::jsonb, 'confirmar de novo devolve estado');

insert into r values ('cf', public.confirmar_pedido(pg_temp.pid('pf')));
select is((select resp from r where nome = 'cf'),
  jsonb_build_object('ok', false, 'motivo', 'faltas', 'faltas', jsonb_build_array(
    jsonb_build_object('item_id', pg_temp.iid('pf:02'), 'estoque', 1))),
  'estoque insuficiente devolve faltas com o estoque real');
select is(pg_temp.estoque('50000000-0000-0000-0000-000000001401'), 6, 'faltas não desconta a variante que tinha estoque');
select is(pg_temp.estoque('50000000-0000-0000-0000-000000001402'), 1, 'faltas não mexe na variante em falta');
select is((select situacao from public.pedidos_painel where id = pg_temp.pid('pf')), 'pendente', 'faltas mantém o pedido pendente');

insert into r values ('ce', public.confirmar_pedido(pg_temp.pid('pe')));
select is((select resp from r where nome = 'ce'), '{"ok":false,"motivo":"estado"}'::jsonb, 'confirmar expirado devolve estado');

insert into r values ('cr', public.confirmar_pedido(pg_temp.pid('pr')));
select is((select resp from r where nome = 'cr'),
  jsonb_build_object('ok', false, 'motivo', 'item_removido', 'itens', jsonb_build_array(
    (select i.id from public.pedido_itens i where i.pedido_id = pg_temp.pid('pr') and i.variante_id is null))),
  'item de variante apagada devolve item_removido');
select is(pg_temp.estoque('50000000-0000-0000-0000-000000001401'), 6, 'item_removido não desconta as outras variantes');

-- Produto despublicado com estoque confirma (Q6)
reset role;
update public.produtos set status = 'rascunho' where id = '30000000-0000-0000-0000-000000001401';
set local role authenticated;
insert into r values ('cd', public.confirmar_pedido(pg_temp.pid('pd')));
select is((select resp from r where nome = 'cd'), '{"ok":true}'::jsonb, 'produto despublicado com estoque confirma');
select is(pg_temp.estoque('50000000-0000-0000-0000-000000001401'), 4, 'despublicado também desconta (6 -> 4)');

-- 3. Cancelar
insert into r values ('x1', public.cancelar_pedido(pg_temp.pid('pcan')));
select is((select resp from r where nome = 'x1'), '{"ok":true,"devolveu":false}'::jsonb, 'cancelar pendente devolve devolveu false');
select is(pg_temp.estoque('50000000-0000-0000-0000-000000001401'), 4, 'cancelar pendente não mexe no estoque');
select results_eq(
  $$select situacao, cancelado_em is not null from public.pedidos_painel where id = pg_temp.pid('pcan')$$,
  $$values ('cancelado', true)$$,
  'cancelado muda a situação e grava cancelado_em');
insert into r values ('x2', public.cancelar_pedido(pg_temp.pid('pcan')));
select is((select resp from r where nome = 'x2'), '{"ok":false,"motivo":"estado"}'::jsonb, 'cancelar duas vezes devolve estado');

insert into r values ('x3', public.cancelar_pedido(pg_temp.pid('pc')));
select is((select resp from r where nome = 'x3'), '{"ok":true,"devolveu":true}'::jsonb, 'cancelar confirmado devolve devolveu true');
select is(pg_temp.estoque('50000000-0000-0000-0000-000000001401'), 8, 'cancelar confirmado devolve 4 à variante P (4 -> 8)');
select is(pg_temp.estoque('50000000-0000-0000-0000-000000001404'), 8, 'cancelar confirmado devolve 2 à variante GG (6 -> 8)');

-- 4. Reativar
insert into r values ('ra', public.reativar_pedido(pg_temp.pid('pe')));
select is((select resp from r where nome = 'ra'), '{"ok":true}'::jsonb, 'reativar expirado dentro da janela devolve ok');
select results_eq(
  $$select situacao, expira_em between now() + interval '35 hours 59 minutes' and now() + interval '36 hours 1 minute'
      from public.pedidos_painel where id = pg_temp.pid('pe')$$,
  $$values ('pendente', true)$$,
  'reativar renova 36h e o pedido volta a pendente');
insert into r values ('rp', public.reativar_pedido(pg_temp.pid('pa')));
select is((select resp from r where nome = 'rp'), '{"ok":false,"motivo":"estado"}'::jsonb, 'reativar pendente fresco devolve estado');
insert into r values ('rv', public.reativar_pedido(pg_temp.pid('pv')));
select is((select resp from r where nome = 'rv'), '{"ok":false,"motivo":"estado"}'::jsonb, 'reativar fora da janela de 36h devolve estado');
insert into r values ('x4', public.cancelar_pedido(pg_temp.pid('pv')));
select is((select resp from r where nome = 'x4'), '{"ok":true,"devolveu":false}'::jsonb, 'cancelar expirado funciona');

-- 5. Alterar item
select is((select ajustado_em from public.pedidos_painel where id = pg_temp.pid('pa')), null, 'pedido sem ajuste: ajustado_em nulo');
insert into r values ('a0', public.alterar_item_pedido(pg_temp.iid('pa:01'), (select quantidade from public.pedido_itens where id = pg_temp.iid('pa:01'))));
select is((select ajustado_em from public.pedidos_painel where id = pg_temp.pid('pa')), null, 'salvar a mesma quantidade não conta como ajuste');
insert into r values ('a1', public.alterar_item_pedido(pg_temp.iid('pa:01'), 5));
select is((select resp from r where nome = 'a1'), '{"ok":true}'::jsonb, 'alterar quantidade devolve ok');
select is((select quantidade from public.pedido_itens where id = pg_temp.iid('pa:01')), 5, 'alterar muda a quantidade do item');
select isnt((select ajustado_em from public.pedidos_painel where id = pg_temp.pid('pa')), null, 'ajuste salvo marca ajustado_em');
insert into r values ('a2', public.alterar_item_pedido(pg_temp.iid('pa:04'), 0));
select is((select resp from r where nome = 'a2'), '{"ok":true}'::jsonb, 'quantidade 0 devolve ok');
select is((select count(*)::int from public.pedido_itens where id = pg_temp.iid('pa:04')), 0, 'quantidade 0 remove o item');
select results_eq(
  $$select pecas, total_centavos from public.pedidos_painel where id = pg_temp.pid('pa')$$,
  $$values (5, 19950::bigint)$$,
  'view acompanha a alteração (5 a 39,90)');
insert into r values ('a3', public.alterar_item_pedido(pg_temp.iid('pa:01'), 0));
select is((select resp from r where nome = 'a3'), '{"ok":false,"motivo":"ultimo_item"}'::jsonb, '0 no último item devolve ultimo_item');
insert into r values ('a4', public.alterar_item_pedido(pg_temp.iid('pa:01'), 1000));
select is((select resp from r where nome = 'a4'), '{"ok":false,"motivo":"invalido"}'::jsonb, 'quantidade acima de 999 é inválida');
insert into r values ('a5', public.alterar_item_pedido(pg_temp.iid('pd:01'), 1));
select is((select resp from r where nome = 'a5'), '{"ok":false,"motivo":"estado"}'::jsonb, 'alterar item de pedido confirmado devolve estado');
select is(public.alterar_item_pedido(pg_temp.iid('pa:01'), -1), '{"ok":false,"motivo":"invalido"}'::jsonb, 'quantidade negativa é inválida');
select is(public.alterar_item_pedido(pg_temp.iid('pa:01'), null), '{"ok":false,"motivo":"invalido"}'::jsonb, 'quantidade nula é inválida');
select is(public.alterar_item_pedido(pg_temp.iid('pcan:01'), 1), '{"ok":false,"motivo":"estado"}'::jsonb, 'alterar item de pedido cancelado devolve estado');
select is(public.reativar_pedido(pg_temp.pid('pd')), '{"ok":false,"motivo":"estado"}'::jsonb, 'reativar confirmado devolve estado');
select is(public.reativar_pedido(pg_temp.pid('pcan')), '{"ok":false,"motivo":"estado"}'::jsonb, 'reativar cancelado devolve estado');
reset role;
update public.pedidos set expira_em = now() - interval '1 hour' where id = pg_temp.pid('pf');
set local role authenticated;
select is(public.alterar_item_pedido(pg_temp.iid('pf:01'), 2), '{"ok":false,"motivo":"estado"}'::jsonb, 'alterar item de pedido expirado devolve estado');

-- 6. Dona de B não enxerga nem mexe em A
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000001402","role":"authenticated"}', true);
select is((select count(*)::int from public.pedidos_painel where loja_id = '10000000-0000-0000-0000-000000001401'), 0, 'dona de B vê 0 pedidos de A na view');
select is(public.confirmar_pedido(pg_temp.pid('pf')), '{"ok":false,"motivo":"nao_encontrado"}'::jsonb, 'B não confirma pedido de A');
select is(public.cancelar_pedido(pg_temp.pid('pf')), '{"ok":false,"motivo":"nao_encontrado"}'::jsonb, 'B não cancela pedido de A');
select is(public.reativar_pedido(pg_temp.pid('pv')), '{"ok":false,"motivo":"nao_encontrado"}'::jsonb, 'B não reativa pedido de A');
select is(public.alterar_item_pedido(pg_temp.iid('pf:01'), 2), '{"ok":false,"motivo":"nao_encontrado"}'::jsonb, 'B não altera item de A');

-- 7. anon não executa
reset role;
set local role anon;
select throws_ok($$select public.confirmar_pedido(gen_random_uuid())$$, '42501', null, 'anon não executa confirmar_pedido');
select throws_ok($$select public.cancelar_pedido(gen_random_uuid())$$, '42501', null, 'anon não executa cancelar_pedido');
select throws_ok($$select public.reativar_pedido(gen_random_uuid())$$, '42501', null, 'anon não executa reativar_pedido');
select throws_ok($$select public.alterar_item_pedido(gen_random_uuid(), 1)$$, '42501', null, 'anon não executa alterar_item_pedido');
select throws_ok($$select * from public.pedidos_painel$$, '42501', null, 'anon não lê pedidos_painel');
reset role;

select * from finish();
rollback;
