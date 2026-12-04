-- Fase 10: código do modelo, retrato do código no pedido e limites da assistente (120/h, sem teto por conversa).

alter table public.produtos add column codigo text null
  constraint produtos_codigo_formato check (codigo ~ '^[A-Z0-9]{1,20}$');
create unique index uq_produtos_loja_codigo on public.produtos (loja_id, codigo) where codigo is not null;

alter table public.pedido_itens add column produto_codigo text null;

-- criar_pedido: igual à da Fase 6, mais o código do modelo (lido da tabela privada: não está na vitrine).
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

    -- 5. Limites por hora: 5 por WhatsApp na loja; 10 por origem em todas as lojas
    if (select count(*) from public.pedidos
         where loja_id = p_loja_id and cliente_whatsapp = p_cliente->>'whatsapp'
           and criado_em > now() - interval '1 hour') >= 5
       or (select count(*) from public.pedidos
            where origem = p_origem and criado_em > now() - interval '1 hour') >= 10 then
      return '{"ok":false,"motivo":"limite"}'::jsonb;
    end if;

    -- 6. Cada item contra a vitrine pública da loja
    with pedido as (
      select (e.item->>'variante_id')::uuid as variante_id, (e.item->>'quantidade')::integer as quantidade,
             (e.item->>'preco_centavos')::integer as preco_visto, e.ordem
        from jsonb_array_elements(p_itens) with ordinality as e (item, ordem)
    ), atual as (
      select pe.*, v.status, v.quantidade as qtd_publica, v.tamanho,
             p.preco_centavos, p.nome as produto_nome, c.nome as cor_nome, pr.codigo as produto_codigo
        from pedido pe
        left join public.vitrine_variantes v on v.id = pe.variante_id and v.loja_id = p_loja_id
        left join public.vitrine_cores c on c.id = v.cor_id
        left join public.vitrine_produtos p on p.id = v.produto_id
        left join public.produtos pr on pr.id = v.produto_id and pr.loja_id = p_loja_id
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

-- ia_iniciar_mensagem: igual à da Fase 7, com limite de 120/h por origem e sem teto por conversa.
create or replace function public.ia_iniciar_mensagem(p_segredo text, p_loja_id uuid, p_conversa_id uuid, p_origem text)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_limite integer;
  v_conversa record;
  v_uso integer;
begin
  if not privado.ia_segredo_valido(p_segredo) then
    raise exception 'nao_autorizado' using errcode = '42501';
  end if;

  -- limpeza preguiçosa
  delete from privado.ia_conversas where criado_em < now() - interval '24 hours';
  delete from privado.ia_eventos where criado_em < now() - interval '24 hours';
  delete from privado.ia_bloqueios where ate <= now();

  select limite_ia_dia into v_limite
    from public.lojas where id = p_loja_id and status = 'aprovada' and assistente_ligada;
  if not found then
    return '{"ok":false,"motivo":"loja"}'::jsonb;
  end if;

  if exists (select 1 from privado.ia_bloqueios where origem = p_origem and ate > now()) then
    return '{"ok":false,"motivo":"bloqueado"}'::jsonb;
  end if;

  if (select count(*) from privado.ia_eventos
       where origem = p_origem and tipo = 'mensagem' and criado_em > now() - interval '1 hour') >= 120 then
    return '{"ok":false,"motivo":"limite_ip"}'::jsonb;
  end if;

  insert into privado.ia_conversas (id, loja_id) values (p_conversa_id, p_loja_id)
    on conflict (id) do nothing;
  select * into v_conversa from privado.ia_conversas where id = p_conversa_id for update;
  if v_conversa.loja_id <> p_loja_id then
    return '{"ok":false,"motivo":"invalido"}'::jsonb;
  end if;

  -- limite 0 = não liberada (não deixa nem a linha do dia nascer)
  if v_limite <= 0 then
    return '{"ok":false,"motivo":"limite_loja"}'::jsonb;
  end if;
  insert into public.ia_uso_diario as u (loja_id, dia, mensagens)
  values (p_loja_id, (now() at time zone 'America/Sao_Paulo')::date, 1)
  on conflict (loja_id, dia) do update set mensagens = u.mensagens + 1
    where u.mensagens < v_limite
  returning u.mensagens into v_uso;
  if v_uso is null then
    return '{"ok":false,"motivo":"limite_loja"}'::jsonb;
  end if;

  insert into privado.ia_eventos (origem, tipo) values (p_origem, 'mensagem');
  update privado.ia_conversas set total = total + 1, atualizado_em = now() where id = p_conversa_id;

  return jsonb_build_object('ok', true, 'mensagens', v_conversa.mensagens);
end;
$$;


revoke execute on function public.ia_iniciar_mensagem(text, uuid, uuid, text) from public, authenticated;
grant execute on function public.ia_iniciar_mensagem(text, uuid, uuid, text) to anon;
