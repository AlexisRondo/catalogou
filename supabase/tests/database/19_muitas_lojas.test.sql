-- Com muitas lojas no banco, a vitrine e o pedido leem só as linhas da loja pedida.
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

-- 200 lojas com 20 produtos, 2 cores por produto e 3 tamanhos por cor (sem os gatilhos, só para encher rápido).
set local session_replication_role = replica;
create function pg_temp.encher(p_de integer, p_ate integer, p_produtos integer) returns void language sql as $$
  insert into auth.users (id, email)
    select ('00000000-0000-0000-1900-' || lpad(g::text, 12, '0'))::uuid, 'm19-' || g || '@teste.com' from generate_series(p_de, p_ate) g;
  insert into public.lojas (id, dono_id, nome, slug, whatsapp, status)
    select ('10000000-0000-0000-1900-' || lpad(g::text, 12, '0'))::uuid, ('00000000-0000-0000-1900-' || lpad(g::text, 12, '0'))::uuid,
           'Loja ' || g, 'loja-m19-' || g, '5511988887777', 'aprovada' from generate_series(p_de, p_ate) g;
  insert into public.produtos (loja_id, categoria_id, nome, preco_centavos, tamanhos, ordem, status)
    select l.id, gen_random_uuid(), 'Peça ' || n, 1000, '{P,M,G}', n, 'publicado'
      from public.lojas l, generate_series(1, p_produtos) n
     where l.slug in (select 'loja-m19-' || g from generate_series(p_de, p_ate) g);
  insert into public.cores (loja_id, produto_id, nome, hex, ordem)
    select p.loja_id, p.id, 'Cor ' || n, '#000000', n from public.produtos p join public.lojas l on l.id = p.loja_id, generate_series(1, 2) n
     where l.slug in (select 'loja-m19-' || g from generate_series(p_de, p_ate) g);
  insert into public.fotos (loja_id, cor_id, caminho, ordem)
    select c.loja_id, c.id, c.loja_id || '/' || c.produto_id || '/' || c.id || '/' || gen_random_uuid() || '.webp', 0
      from public.cores c join public.lojas l on l.id = c.loja_id
     where l.slug in (select 'loja-m19-' || g from generate_series(p_de, p_ate) g);
  insert into public.variantes (loja_id, cor_id, tamanho, estoque, ordem)
    select c.loja_id, c.id, t, 10, 0 from public.cores c join public.lojas l on l.id = c.loja_id, unnest('{P,M,G}'::text[]) t
     where l.slug in (select 'loja-m19-' || g from generate_series(p_de, p_ate) g);
$$;
select pg_temp.encher(1, 200, 20);
analyze public.lojas, public.produtos, public.cores, public.fotos, public.variantes;
-- Loja nova, que as estatísticas do banco ainda não conhecem: 100 produtos, 200 cores, 200 fotos e 600 variantes.
select pg_temp.encher(201, 201, 100);
set local session_replication_role = origin;

-- Soma das linhas que a consulta tocou em todas as tabelas.
create function pg_temp.linhas_lidas(p_view text) returns numeric language plpgsql as $$
declare v_plano jsonb;
begin
  execute format('explain (analyze, format json) select * from public.%I where loja_id = %L order by id limit 1000',
                 p_view, '10000000-0000-0000-1900-000000000201') into v_plano;
  return (select sum(((n->>'Actual Rows')::numeric + coalesce((n->>'Rows Removed by Filter')::numeric, 0)) * (n->>'Actual Loops')::numeric)
            from jsonb_path_query(v_plano, 'strict $.** ? (exists (@."Relation Name"))') n);
end;
$$;
select cmp_ok(pg_temp.linhas_lidas('vitrine_cores'), '<', 2000::numeric, 'cores: lê só a loja pedida');
select cmp_ok(pg_temp.linhas_lidas('vitrine_fotos'), '<', 2000::numeric, 'fotos: lê só a loja pedida');
select cmp_ok(pg_temp.linhas_lidas('vitrine_variantes'), '<', 5000::numeric, 'variantes: lê só a loja pedida');
select is((select count(*)::int from public.vitrine_variantes where loja_id = '10000000-0000-0000-1900-000000000201'), 600, 'e devolve todas as variantes da loja');

-- Pedido com 60 itens nessa loja (o banco cancela a chamada pública em 3 segundos).
insert into privado.config (nome, valor)
values ('pedido_segredo_sha256', encode(extensions.digest('segredo-teste', 'sha256'), 'hex'))
on conflict (nome) do update set valor = excluded.valor;
create temp table pedido (itens jsonb, resp jsonb, ms numeric);
insert into pedido (itens)
  select jsonb_agg(jsonb_build_object('variante_id', v.id, 'quantidade', 1, 'preco_centavos', 1000))
    from (select id from public.variantes where loja_id = '10000000-0000-0000-1900-000000000201' order by id limit 60) v;
set local statement_timeout = '20s';
do $$
declare v_inicio timestamptz := clock_timestamp(); v_resp jsonb;
begin
  begin
    v_resp := public.criar_pedido('segredo-teste', '10000000-0000-0000-1900-000000000201', gen_random_uuid(), 'm19',
      '{"nome":"Ana Souza","whatsapp":"5511988887777","cidade":"Goiânia","uf":"GO","observacao":null}', (select itens from pedido));
  exception when query_canceled then
    v_resp := '{"ok":"cancelado"}';
  end;
  update pedido set resp = v_resp, ms = extract(epoch from clock_timestamp() - v_inicio) * 1000;
end;
$$;
select is((select resp->>'ok' from pedido), 'true', 'pedido de 60 itens é criado');
select cmp_ok((select ms from pedido), '<', 500::numeric, 'em menos de meio segundo');

select * from finish();
rollback;
