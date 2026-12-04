begin;
create extension if not exists pgtap with schema extensions;
select plan(71);

-- Usuárias: donas das lojas e admin.
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000001501', 'p15a@teste.com'),
  ('00000000-0000-0000-0000-000000001502', 'p15b@teste.com'),
  ('00000000-0000-0000-0000-000000001503', 'p15c@teste.com'),
  ('00000000-0000-0000-0000-000000001504', 'p15d@teste.com'),
  ('00000000-0000-0000-0000-000000001505', 'p15e@teste.com'),
  ('00000000-0000-0000-0000-000000001506', 'p15p@teste.com'),
  ('00000000-0000-0000-0000-000000001507', 'p15z@teste.com'),
  ('00000000-0000-0000-0000-0000000015ad', 'p15admin@teste.com');
insert into public.admins (user_id) values ('00000000-0000-0000-0000-0000000015ad');

-- A, B e E aprovadas e liberadas; D com a assistente desligada; P pendente; Z aprovada sem informar o limite.
-- (a usuária 1503 é lojista comum sem loja.)
insert into public.lojas (id, dono_id, nome, slug, whatsapp, status, assistente_ligada, limite_ia_dia) values
  ('10000000-0000-0000-0000-000000001501', '00000000-0000-0000-0000-000000001501', 'Loja Quinze A', 'loja-15a', '5511988887777', 'aprovada', true, 300),
  ('10000000-0000-0000-0000-000000001502', '00000000-0000-0000-0000-000000001502', 'Loja Quinze B', 'loja-15b', '5511977776666', 'aprovada', true, 300),
  ('10000000-0000-0000-0000-000000001503', '00000000-0000-0000-0000-000000001504', 'Loja Quinze D', 'loja-15d', '5511966665555', 'aprovada', false, 300),
  ('10000000-0000-0000-0000-000000001504', '00000000-0000-0000-0000-000000001505', 'Loja Quinze E', 'loja-15e', '5511955554444', 'aprovada', true, 300),
  ('10000000-0000-0000-0000-000000001505', '00000000-0000-0000-0000-000000001506', 'Loja Quinze P', 'loja-15p', '5511944443333', 'pendente', true, 300);
insert into public.lojas (id, dono_id, nome, slug, whatsapp, status) values
  ('10000000-0000-0000-0000-000000001506', '00000000-0000-0000-0000-000000001507', 'Loja Quinze Z', 'loja-15z', '5511933332222', 'aprovada');

-- Produto "Calça Jeans" na loja A para a busca sem acento.
insert into public.categorias (id, loja_id, nome) values
  ('20000000-0000-0000-0000-000000001501', '10000000-0000-0000-0000-000000001501', 'Calças');
insert into public.produtos (id, loja_id, categoria_id, nome, preco_centavos) values
  ('30000000-0000-0000-0000-000000001501', '10000000-0000-0000-0000-000000001501', '20000000-0000-0000-0000-000000001501', 'Calça Jeans', 9990);
insert into public.cores (id, loja_id, produto_id, nome, hex) values
  ('40000000-0000-0000-0000-000000001501', '10000000-0000-0000-0000-000000001501', '30000000-0000-0000-0000-000000001501', 'Azul', '#0000ff');
insert into public.variantes (loja_id, cor_id, tamanho, estoque) values
  ('10000000-0000-0000-0000-000000001501', '40000000-0000-0000-0000-000000001501', 'M', 10);

-- Segredo de teste (só o hash fica no banco).
insert into privado.config (nome, valor)
values ('pedido_segredo_sha256', encode(extensions.digest('segredo-de-teste-com-32-caracteres!!', 'sha256'), 'hex'))
on conflict (nome) do update set valor = excluded.valor;

-- Atalho com o segredo certo.
create function pg_temp.iniciar(p_loja uuid, p_conversa uuid, p_origem text) returns jsonb
language sql as $$
  select public.ia_iniciar_mensagem('segredo-de-teste-com-32-caracteres!!', p_loja, p_conversa, p_origem);
$$;
grant execute on function pg_temp.iniciar(uuid, uuid, text) to anon, authenticated;

set local role anon;

-- 1. Segredo errado
select throws_ok(
  $$select public.ia_iniciar_mensagem('errado', '10000000-0000-0000-0000-000000001501', gen_random_uuid(), 'o1')$$,
  '42501', 'nao_autorizado', 'ia_iniciar_mensagem recusa segredo errado');
select throws_ok(
  $$select public.ia_salvar_conversa('errado', gen_random_uuid(), '[]')$$,
  '42501', 'nao_autorizado', 'ia_salvar_conversa recusa segredo errado');
select throws_ok(
  $$select public.ia_registrar_recusa('errado', 'o1')$$,
  '42501', 'nao_autorizado', 'ia_registrar_recusa recusa segredo errado');
select throws_ok(
  $$select public.ia_registrar_tokens('errado', '10000000-0000-0000-0000-000000001501', 1, 1, 1, 1)$$,
  '42501', 'nao_autorizado', 'ia_registrar_tokens recusa segredo errado');
select throws_ok(
  $$select public.ia_iniciar_mensagem(null, '10000000-0000-0000-0000-000000001501', gen_random_uuid(), 'o1')$$,
  '42501', 'nao_autorizado', 'segredo nulo é recusado');

-- 2. Loja
select is((pg_temp.iniciar('10000000-0000-0000-0000-000000001505', gen_random_uuid(), 'o1'))->>'motivo', 'loja',
  'loja não aprovada devolve loja');
select is((pg_temp.iniciar('10000000-0000-0000-0000-000000001503', gen_random_uuid(), 'o1'))->>'motivo', 'loja',
  'assistente desligada devolve loja');
select is((pg_temp.iniciar('10000000-0000-0000-0000-0000000015ff', gen_random_uuid(), 'o1'))->>'motivo', 'loja',
  'loja inexistente devolve loja');

-- 3. Primeira mensagem
select is(pg_temp.iniciar('10000000-0000-0000-0000-000000001501', 'c0000000-0000-0000-0000-000000000001', 'o1'),
  '{"ok":true,"mensagens":[]}'::jsonb, 'primeira mensagem devolve ok e histórico vazio');
reset role;
select is((select total from privado.ia_conversas where id = 'c0000000-0000-0000-0000-000000000001'), 1,
  'a conversa nova tem total 1');
select is((select mensagens from public.ia_uso_diario
            where loja_id = '10000000-0000-0000-0000-000000001501' and dia = (now() at time zone 'America/Sao_Paulo')::date), 1,
  'uso do dia (São Paulo) soma 1');
select is((select count(*)::int from privado.ia_eventos where origem = 'o1' and tipo = 'mensagem'), 1,
  'um evento mensagem registrado');
set local role anon;

-- 4. Salvar e reler
select lives_ok(
  $$select public.ia_salvar_conversa('segredo-de-teste-com-32-caracteres!!', 'c0000000-0000-0000-0000-000000000001', '[{"role":"user","content":"oi"}]')$$,
  'salvar conversa');
select is(pg_temp.iniciar('10000000-0000-0000-0000-000000001501', 'c0000000-0000-0000-0000-000000000001', 'o1'),
  '{"ok":true,"mensagens":[{"role":"user","content":"oi"}]}'::jsonb, 'a próxima mensagem devolve o array salvo');
select throws_ok(
  $$select public.ia_salvar_conversa('segredo-de-teste-com-32-caracteres!!', 'c0000000-0000-0000-0000-000000000001',
      jsonb_build_array(repeat('a', 262200)))$$,
  '22023', null, 'array acima de 262144 bytes é recusado');
select throws_ok(
  $$select public.ia_salvar_conversa('segredo-de-teste-com-32-caracteres!!', 'c0000000-0000-0000-0000-000000000001', '{"a":1}')$$,
  '22023', null, 'valor que não é array é recusado');
select lives_ok(
  $$select public.ia_salvar_conversa('segredo-de-teste-com-32-caracteres!!', 'c0000000-0000-0000-0000-0000000000ee', '[1]')$$,
  'salvar conversa inexistente não faz nada');
reset role;
select is((select count(*)::int from privado.ia_conversas where id = 'c0000000-0000-0000-0000-0000000000ee'), 0,
  'conversa inexistente não é criada pelo salvar');
select is((select jsonb_array_length(mensagens) from privado.ia_conversas where id = 'c0000000-0000-0000-0000-000000000001'), 1,
  'tentativas recusadas não alteram o histórico');

-- 5. Sem teto por conversa (a Fase 10 tirou o limite de 30)
update privado.ia_conversas set total = 30 where id = 'c0000000-0000-0000-0000-000000000001';
set local role anon;
select is((pg_temp.iniciar('10000000-0000-0000-0000-000000001501', 'c0000000-0000-0000-0000-000000000001', 'o1'))->>'ok',
  'true', 'conversa com 30 mensagens continua ok');
reset role;
select is((select total from privado.ia_conversas where id = 'c0000000-0000-0000-0000-000000000001'), 31,
  'o total continua subindo');
set local role anon;

-- 6. Conversa de outra loja
select is((pg_temp.iniciar('10000000-0000-0000-0000-000000001502', 'c0000000-0000-0000-0000-000000000001', 'o2'))->>'motivo',
  'invalido', 'conversa existente de outra loja é inválida');

-- 7. Limite diário da loja
reset role;
update public.lojas set limite_ia_dia = 2 where id = '10000000-0000-0000-0000-000000001502';
set local role anon;
select is((pg_temp.iniciar('10000000-0000-0000-0000-000000001502', gen_random_uuid(), 'o3'))->>'ok', 'true', 'loja com limite 2: 1ª passa');
select is((pg_temp.iniciar('10000000-0000-0000-0000-000000001502', gen_random_uuid(), 'o4'))->>'ok', 'true', 'loja com limite 2: 2ª passa');
select is((pg_temp.iniciar('10000000-0000-0000-0000-000000001502', gen_random_uuid(), 'o5'))->>'motivo', 'limite_loja',
  'uso do dia igual ao limite devolve limite_loja');
reset role;
select is((select mensagens from public.ia_uso_diario
            where loja_id = '10000000-0000-0000-0000-000000001502' and dia = (now() at time zone 'America/Sao_Paulo')::date), 2,
  'o uso não passa do limite');
set local role anon;
select is((pg_temp.iniciar('10000000-0000-0000-0000-000000001506', gen_random_uuid(), 'o3'))->>'motivo', 'limite_loja',
  'limite 0 (padrão) devolve limite_loja');
reset role;
select is((select count(*)::int from public.ia_uso_diario where loja_id = '10000000-0000-0000-0000-000000001506'), 0,
  'limite 0 não cria linha de uso');

-- 8. Limite por origem (120 por hora)
insert into privado.ia_eventos (origem, tipo) select 'ip119', 'mensagem' from generate_series(1, 119);
insert into privado.ia_eventos (origem, tipo) select 'ip120', 'mensagem' from generate_series(1, 120);
insert into privado.ia_eventos (origem, tipo, criado_em)
  select 'ipvelho', 'mensagem', now() - interval '61 minutes' from generate_series(1, 120);
set local role anon;
select is((pg_temp.iniciar('10000000-0000-0000-0000-000000001501', gen_random_uuid(), 'ip119'))->>'ok', 'true', '119 eventos na hora: passa');
select is((pg_temp.iniciar('10000000-0000-0000-0000-000000001501', gen_random_uuid(), 'ip120'))->>'motivo', 'limite_ip', '120 eventos na hora: limite_ip');
select is((pg_temp.iniciar('10000000-0000-0000-0000-000000001501', gen_random_uuid(), 'ipvelho'))->>'ok', 'true', 'eventos de mais de 1 h não contam');

-- 8b. Uma conexão gasta no máximo metade do limite diário de cada loja
reset role;
update public.lojas set limite_ia_dia = 4 where id = '10000000-0000-0000-0000-000000001504';
set local role anon;
select is((pg_temp.iniciar('10000000-0000-0000-0000-000000001504', gen_random_uuid(), 'sozinha'))->>'ok', 'true', 'limite 4: 1ª da mesma conexão passa');
select is((pg_temp.iniciar('10000000-0000-0000-0000-000000001504', gen_random_uuid(), 'sozinha'))->>'ok', 'true', 'limite 4: 2ª da mesma conexão passa');
select is((pg_temp.iniciar('10000000-0000-0000-0000-000000001504', gen_random_uuid(), 'sozinha'))->>'motivo', 'limite_loja', 'limite 4: 3ª da mesma conexão não passa');
select is((pg_temp.iniciar('10000000-0000-0000-0000-000000001504', gen_random_uuid(), 'outra'))->>'ok', 'true', 'outra conexão continua passando');
select is((pg_temp.iniciar('10000000-0000-0000-0000-000000001501', gen_random_uuid(), 'sozinha'))->>'ok', 'true', 'a mesma conexão continua passando em outra loja');

reset role;
update public.lojas set limite_ia_dia = 300 where id = '10000000-0000-0000-0000-000000001504';
set local role anon;

-- 9. Recusas e bloqueio
select lives_ok($$select public.ia_registrar_recusa('segredo-de-teste-com-32-caracteres!!', 'rc')$$, 'recusa 1');
select lives_ok($$select public.ia_registrar_recusa('segredo-de-teste-com-32-caracteres!!', 'rc')$$, 'recusa 2');
do $$
begin
  for n in 3..7 loop
    perform public.ia_registrar_recusa('segredo-de-teste-com-32-caracteres!!', 'rc');
  end loop;
end $$;
reset role;
select is((select count(*)::int from privado.ia_bloqueios where origem = 'rc'), 0, '7 recusas não bloqueiam');
set local role anon;
select lives_ok($$select public.ia_registrar_recusa('segredo-de-teste-com-32-caracteres!!', 'rc')$$, 'recusa 8');
reset role;
select ok((select ate between now() + interval '59 minutes' and now() + interval '61 minutes'
             from privado.ia_bloqueios where origem = 'rc'), '8 recusas bloqueiam por cerca de 1 h');
set local role anon;
select is((pg_temp.iniciar('10000000-0000-0000-0000-000000001501', gen_random_uuid(), 'rc'))->>'motivo', 'bloqueado',
  'origem bloqueada recebe bloqueado');

-- 10. Conversa com mais de 24 h recomeça
select is((pg_temp.iniciar('10000000-0000-0000-0000-000000001504', 'c0000000-0000-0000-0000-000000000025', 'o4'))->>'ok', 'true', 'conversa criada');
reset role;
update privado.ia_conversas set criado_em = now() - interval '25 hours', mensagens = '[{"x":1}]', total = 7
 where id = 'c0000000-0000-0000-0000-000000000025';
set local role anon;
select is(pg_temp.iniciar('10000000-0000-0000-0000-000000001504', 'c0000000-0000-0000-0000-000000000025', 'o4'),
  '{"ok":true,"mensagens":[]}'::jsonb, 'conversa de 25 h recomeça vazia');
reset role;
select is((select total from privado.ia_conversas where id = 'c0000000-0000-0000-0000-000000000025'), 1, 'e com total 1');

-- 11. Tokens
set local role anon;
select lives_ok($$select public.ia_registrar_tokens('segredo-de-teste-com-32-caracteres!!', '10000000-0000-0000-0000-000000001501', 100, 0, 50, 20)$$, 'tokens 1');
select lives_ok($$select public.ia_registrar_tokens('segredo-de-teste-com-32-caracteres!!', '10000000-0000-0000-0000-000000001501', 100, 0, 50, 20)$$, 'tokens 2');
select throws_ok($$select public.ia_registrar_tokens('segredo-de-teste-com-32-caracteres!!', '10000000-0000-0000-0000-000000001501', -1, 0, 0, 0)$$,
  '22023', null, 'token negativo é recusado');
select throws_ok($$select public.ia_registrar_tokens('segredo-de-teste-com-32-caracteres!!', '10000000-0000-0000-0000-000000001501', 0, 0, 0, 1000001)$$,
  '22023', null, 'token acima de 1000000 é recusado');
reset role;
select is((select array[tokens_entrada, tokens_cache_escrita, tokens_cache_leitura, tokens_saida]
             from public.ia_uso_diario
            where loja_id = '10000000-0000-0000-0000-000000001501' and dia = (now() at time zone 'America/Sao_Paulo')::date),
  array[200, 0, 100, 40]::bigint[], 'tokens somam na linha de hoje');

-- 12. Privilégios
select ok(not has_schema_privilege('anon', 'privado', 'usage') and not has_schema_privilege('authenticated', 'privado', 'usage'),
  'anon e authenticated sem usage em privado');
select is_empty(
  $$select t from unnest(array['ia_conversas', 'ia_eventos', 'ia_bloqueios']) t
    where has_table_privilege('anon', 'privado.' || t, 'select, insert, update, delete')
       or has_table_privilege('authenticated', 'privado.' || t, 'select, insert, update, delete')$$,
  'nenhuma tabela ia_* privada aparece nos privilégios da API');

-- 13. Leitura pela dona (a loja A tem uma só linha de uso: a de hoje)
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000001501","role":"authenticated"}', true);
select is((select count(*)::int from public.ia_uso_diario), 1, 'dona A lê só o próprio uso diário');
select is((select count(*)::int from public.ia_uso_hoje), 1, 'dona A lê só o próprio uso de hoje');
select lives_ok($$select mensagens from public.ia_uso_diario$$, 'dona lê a coluna mensagens');
select throws_ok($$select tokens_entrada from public.ia_uso_diario$$, '42501', null, 'dona não lê tokens');
select throws_ok($$select public.admin_definir_limite_ia('10000000-0000-0000-0000-000000001501', 10)$$,
  '42501', null, 'lojista comum não define limite');
select throws_ok($$select * from public.admin_uso_ia_30d()$$, '42501', null, 'lojista comum não vê o uso de 30 dias');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000001503","role":"authenticated"}', true);
select is((select count(*)::int from public.ia_uso_diario), 0, 'outra lojista lê 0 linhas de uso diário');
select is((select count(*)::int from public.ia_uso_hoje), 0, 'outra lojista lê 0 linhas de uso de hoje');
reset role;

set local role anon;
select throws_ok($$select * from public.ia_uso_diario$$, '42501', null, 'anon não lê o uso diário');
select throws_ok($$select * from public.ia_uso_hoje$$, '42501', null, 'anon não lê o uso de hoje');
reset role;

-- 14. Admin
insert into public.ia_uso_diario (loja_id, dia, mensagens, tokens_entrada, tokens_cache_escrita, tokens_cache_leitura, tokens_saida) values
  ('10000000-0000-0000-0000-000000001504', (now() at time zone 'America/Sao_Paulo')::date - 5, 7, 3, 2, 1, 1),
  ('10000000-0000-0000-0000-000000001504', (now() at time zone 'America/Sao_Paulo')::date - 31, 100, 100, 100, 100, 100);
update public.ia_uso_diario set mensagens = 10, tokens_entrada = 5, tokens_cache_escrita = 4, tokens_cache_leitura = 3, tokens_saida = 2
 where loja_id = '10000000-0000-0000-0000-000000001504' and dia = (now() at time zone 'America/Sao_Paulo')::date;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000015ad","role":"authenticated","aal":"aal2"}', true);
select lives_ok($$select public.admin_definir_limite_ia('10000000-0000-0000-0000-000000001501', 123)$$, 'admin aal2 define o limite');
select is((select limite_ia_dia from public.admin_listar_lojas() where slug = 'loja-15a'), 123, 'admin_listar_lojas devolve limite_ia_dia');
select throws_ok($$select public.admin_definir_limite_ia('10000000-0000-0000-0000-000000001501', -1)$$, '22023', null, 'limite -1 é recusado');
select throws_ok($$select public.admin_definir_limite_ia('10000000-0000-0000-0000-000000001501', 5001)$$, '22023', null, 'limite 5001 é recusado');
select throws_ok($$select public.admin_definir_limite_ia('10000000-0000-0000-0000-00000000ffff', 10)$$, 'P0002', null, 'loja inexistente dá P0002');
select is((select array[mensagens, entrada, cache_escrita, cache_leitura, saida]
             from public.admin_uso_ia_30d() where loja_id = '10000000-0000-0000-0000-000000001504'),
  array[17, 8, 6, 4, 3]::bigint[], 'admin vê a soma de 30 dias sem a linha de 31 dias atrás');
reset role;

-- 15. Padrão do limite e vitrine
select is((select limite_ia_dia from public.lojas where id = '10000000-0000-0000-0000-000000001506'), 0,
  'loja criada sem informar o limite começa com 0');
select is((select assistente_ligada from public.vitrine_lojas where id = '10000000-0000-0000-0000-000000001506'), false,
  'limite 0: vitrine mostra assistente desligada');
select is((select assistente_ligada from public.vitrine_lojas where id = '10000000-0000-0000-0000-000000001501'), true,
  'limite 123 e ligada: vitrine mostra assistente ligada');

select * from finish();
rollback;
