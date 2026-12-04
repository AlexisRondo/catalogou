-- Vitrine e pedido leem só as linhas da loja pedida (antes o banco passava pelas peças de todas as lojas).

-- Regra de negócio num lugar só: cor pública = loja aprovada, produto publicado e cor com foto.
-- Sem security_barrier de propósito: assim o banco usa os índices. Fica no esquema privado, que a API não lê;
-- a barreira continua nas views públicas abaixo.
create view privado.cores_publicas as
  select c.id, c.loja_id, c.produto_id, c.nome, c.hex, c.ordem
  from public.cores c
  join public.produtos p on p.id = c.produto_id and p.loja_id = c.loja_id
  join public.lojas l on l.id = c.loja_id
  where l.status = 'aprovada' and p.status = 'publicado'
    and exists (select 1 from public.fotos f where f.cor_id = c.id);
revoke all on privado.cores_publicas from public, anon, authenticated;

-- Mesmas colunas e mesma ordem.
create or replace view public.vitrine_cores with (security_barrier = true) as
  select id, loja_id, produto_id, nome, hex, ordem
  from privado.cores_publicas;

create or replace view public.vitrine_fotos with (security_barrier = true) as
  select f.id, f.loja_id, c.produto_id, f.cor_id, f.caminho, f.ordem
  from public.fotos f
  join privado.cores_publicas c on c.id = f.cor_id and c.loja_id = f.loja_id;

create or replace view public.vitrine_variantes with (security_barrier = true) as
  select v.id, v.loja_id, c.produto_id, v.cor_id, v.tamanho,
         public.status_publico(v.estoque, v.volta_em_breve) as status,
         public.quantidade_publica(v.estoque) as quantidade,
         v.ordem
  from public.variantes v
  join privado.cores_publicas c on c.id = v.cor_id and c.loja_id = v.loja_id;

revoke all on public.vitrine_cores, public.vitrine_fotos, public.vitrine_variantes from anon, authenticated;
grant select on public.vitrine_cores, public.vitrine_fotos, public.vitrine_variantes to anon, authenticated;

-- criar_pedido: igual à anterior, só a busca de cada item mudou.
create or replace function public.criar_pedido(
  p_segredo text, p_loja_id uuid, p_chave uuid, p_origem text, p_cliente jsonb, p_itens jsonb
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_hash text;
  v_id uuid;
  v_loja record;
  v_ok boolean;
  v_mudancas jsonb;
  v_validos jsonb;
  v_pecas bigint;
  v_valor bigint;
  v_numero integer;
begin
  -- 1. Segredo
  select valor into v_hash from privado.config where nome = 'pedido_segredo_sha256';
  if p_segredo is null or v_hash is null
     or encode(extensions.digest(p_segredo, 'sha256'), 'hex') <> v_hash then
    raise exception 'nao_autorizado' using errcode = '42501';
  end if;

  -- 2. Mesmo envio de novo: devolve o pedido existente. Vem antes da checagem da loja de propósito: a chave
  -- (uuid aleatório) é impossível de adivinhar e só chega pela Server Action, então o reenvio não vaza nada.
  select id into v_id from public.pedidos where loja_id = p_loja_id and chave = p_chave;

  if v_id is null then
    -- 3. Loja pública
    select id, pedido_minimo_tipo, pedido_minimo_valor into v_loja
      from public.vitrine_lojas where id = p_loja_id;
    if not found then
      return '{"ok":false,"motivo":"loja"}'::jsonb;
    end if;

    -- 4. Formato dos itens
    if jsonb_typeof(p_itens) is distinct from 'array'
       or jsonb_array_length(p_itens) not between 1 and 60 then
      return '{"ok":false,"motivo":"invalido"}'::jsonb;
    end if;
    begin
      select count(i.variante_id) = count(*)
             and count(distinct i.variante_id) = count(*)
             and bool_and(coalesce(i.quantidade between 1 and 20, false))
             and count(i.preco_centavos) = count(*) -- usar a coluna obriga o cast a rodar aqui (texto vira inválido)
        into v_ok
        from (select (e->>'variante_id')::uuid as variante_id, (e->>'quantidade')::integer as quantidade,
                     (e->>'preco_centavos')::integer as preco_centavos
                from jsonb_array_elements(p_itens) as e) i;
    exception when data_exception then
      v_ok := false;
    end;
    if not v_ok then
      return '{"ok":false,"motivo":"invalido"}'::jsonb;
    end if;

    -- 5. Limites por hora: 5 por WhatsApp na loja; 60 por origem em todas as lojas
    if (select count(*) from public.pedidos
         where loja_id = p_loja_id and cliente_whatsapp = p_cliente->>'whatsapp'
           and criado_em > now() - interval '1 hour') >= 5
       or (select count(*) from public.pedidos
            where origem = p_origem and criado_em > now() - interval '1 hour') >= 60 then
      return '{"ok":false,"motivo":"limite"}'::jsonb;
    end if;

    -- 6. Cada item contra a vitrine pública da loja
    with pedido as (
      select (e.item->>'variante_id')::uuid as variante_id, (e.item->>'quantidade')::integer as quantidade,
             (e.item->>'preco_centavos')::integer as preco_visto, e.ordem
        from jsonb_array_elements(p_itens) with ordinality as e (item, ordem)
    ), atual as (
      select pe.*, v.status, v.quantidade as qtd_publica, v.tamanho,
             p.preco_centavos, p.nome as produto_nome, c.nome as cor_nome, p.codigo as produto_codigo
        from pedido pe
        -- a vitrine diz o que é público; limit 1 faz o banco buscar cada item pelo id, sem varrer a loja
        left join lateral (
          select * from public.vitrine_variantes vv
           where vv.id = pe.variante_id and vv.loja_id = p_loja_id limit 1
        ) v on true
        left join public.cores c on c.id = v.cor_id
        left join public.produtos p on p.id = v.produto_id
    )
    select
      (select coalesce(jsonb_agg(m.mudanca order by a.ordem, m.n), '[]'::jsonb)
         from atual a
        cross join lateral (values
          (1, case when a.status is null or a.status in ('esgotado', 'volta_em_breve')
                   then jsonb_build_object('variante_id', a.variante_id, 'tipo', 'indisponivel') end),
          (2, case when a.status = 'ultimas' and a.quantidade > a.qtd_publica
                   then jsonb_build_object('variante_id', a.variante_id, 'tipo', 'quantidade', 'quantidade', a.qtd_publica) end),
          (3, case when a.status in ('disponivel', 'ultimas') and a.preco_centavos is distinct from a.preco_visto
                   then jsonb_build_object('variante_id', a.variante_id, 'tipo', 'preco', 'preco_centavos', a.preco_centavos) end)
        ) as m (n, mudanca)
        where m.mudanca is not null),
      (select jsonb_agg(to_jsonb(a)) from atual a),
      (select sum(a.quantidade) from atual a),
      (select sum(a.quantidade::bigint * a.preco_centavos) from atual a)
      into v_mudancas, v_validos, v_pecas, v_valor;

    if jsonb_array_length(v_mudancas) > 0 then
      return jsonb_build_object('ok', false, 'motivo', 'mudancas', 'mudancas', v_mudancas);
    end if;

    -- 7. Mínimo da loja
    if (v_loja.pedido_minimo_tipo = 'pecas' and v_pecas < v_loja.pedido_minimo_valor)
       or (v_loja.pedido_minimo_tipo = 'valor' and v_valor < v_loja.pedido_minimo_valor) then
      return '{"ok":false,"motivo":"minimo"}'::jsonb;
    end if;

    -- 8 e 9. Número e gravação (falha desfaz também o número)
    begin
      insert into public.pedido_sequencias (loja_id, ultimo) values (p_loja_id, 1)
        on conflict (loja_id) do update set ultimo = public.pedido_sequencias.ultimo + 1
        returning ultimo into v_numero;

      insert into public.pedidos (loja_id, numero, cliente_nome, cliente_whatsapp, cidade, uf, observacao, chave, origem)
      values (p_loja_id, v_numero, p_cliente->>'nome', p_cliente->>'whatsapp', p_cliente->>'cidade',
              p_cliente->>'uf', p_cliente->>'observacao', p_chave, p_origem)
      returning id into v_id;

      insert into public.pedido_itens
        (loja_id, pedido_id, variante_id, produto_nome, cor_nome, tamanho, preco_centavos, quantidade, ordem, produto_codigo)
      select p_loja_id, v_id, x.variante_id, x.produto_nome, x.cor_nome, x.tamanho, x.preco_centavos, x.quantidade, x.ordem, x.produto_codigo
        from jsonb_to_recordset(v_validos) as x (variante_id uuid, produto_nome text, cor_nome text, tamanho text,
                                                 preco_centavos integer, quantidade integer, ordem smallint,
                                                 produto_codigo text);
    exception
      when unique_violation then
        -- envio concorrente com a mesma chave: o outro gravou primeiro
        select id into v_id from public.pedidos where loja_id = p_loja_id and chave = p_chave;
        if v_id is null then
          raise;
        end if;
      when check_violation or not_null_violation then
        return '{"ok":false,"motivo":"invalido"}'::jsonb;
    end;
  end if;

  return (
    select jsonb_build_object(
      'ok', true, 'id', p.id, 'numero', p.numero, 'loja_nome', l.nome, 'loja_whatsapp', l.whatsapp,
      'cliente', jsonb_build_object('nome', p.cliente_nome, 'whatsapp', p.cliente_whatsapp, 'cidade', p.cidade,
                                    'uf', p.uf, 'observacao', p.observacao),
      'itens', (select coalesce(jsonb_agg(jsonb_build_object(
                  'produto_nome', i.produto_nome, 'produto_codigo', i.produto_codigo, 'cor_nome', i.cor_nome, 'tamanho', i.tamanho,
                  'quantidade', i.quantidade, 'preco_centavos', i.preco_centavos) order by i.ordem), '[]'::jsonb)
                  from public.pedido_itens i where i.pedido_id = p.id))
      from public.pedidos p
      join public.lojas l on l.id = p.loja_id
     where p.id = v_id);
end;
$$;
revoke execute on function public.criar_pedido(text, uuid, uuid, text, jsonb, jsonb) from public, anon, authenticated;
-- anon executa: a função é protegida pelo segredo, não pelo papel.
grant execute on function public.criar_pedido(text, uuid, uuid, text, jsonb, jsonb) to anon;
