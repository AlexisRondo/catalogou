begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

-- anon não tem privilégio algum em relações de public, exceto SELECT nas views vitrine_%
select is_empty(
  $$select c.relname from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'v', 'm', 'p', 'f', 'S')
      and c.relname not like 'vitrine\_%'
      and (has_table_privilege('anon', c.oid, 'select, insert, update, delete, truncate, references, trigger')
           or (c.relkind <> 'S' and has_any_column_privilege('anon', c.oid, 'select, insert, update, references')))$$,
  'anon sem privilégio fora das views vitrine'
);
select is_empty(
  $$select c.relname from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname like 'vitrine\_%'
      and (not has_table_privilege('anon', c.oid, 'select')
           or has_table_privilege('anon', c.oid, 'insert, update, delete, truncate, references, trigger'))$$,
  'anon tem exatamente SELECT nas views vitrine'
);
select is_empty(
  $$select c.relname from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname like 'vitrine\_%'
      and not coalesce('security_barrier=true' = any (c.reloptions), false)$$,
  'toda view vitrine tem security_barrier'
);

-- as únicas funções de public executáveis por anon são as de status do estoque e criar_pedido (protegida pelo segredo)
select is_empty(
  $$select p.oid::regprocedure::text from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
      and p.proname not in ('status_publico', 'quantidade_publica', 'criar_pedido', 'ia_iniciar_mensagem', 'ia_salvar_conversa', 'ia_registrar_recusa', 'ia_registrar_tokens')
      and has_function_privilege('anon', p.oid, 'execute')$$,
  'anon só executa status_publico, quantidade_publica, criar_pedido e as ia_* em public'
);

-- o schema privado (hash do segredo de pedidos) não aparece para os papéis da API
select ok(not has_schema_privilege('anon', 'privado', 'usage'), 'anon sem acesso ao schema privado');
select ok(not has_schema_privilege('authenticated', 'privado', 'usage'), 'authenticated sem acesso ao schema privado');

select * from finish();
rollback;
