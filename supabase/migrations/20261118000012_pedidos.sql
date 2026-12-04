-- Fase 6: pedidos, itens, numeração por loja, segredo de pedidos e criar_pedido.

-- ---------------------------------------------------------------------------
-- Schema privado: configuração que nenhum papel da API enxerga
-- ---------------------------------------------------------------------------

create schema privado;
revoke all on schema privado from public, anon, authenticated;

-- Guarda só o sha256 (hex) do segredo; o texto puro fica no .env.local (PEDIDO_SEGREDO).
-- RLS sem políticas: deny-all intencional: só criar_pedido (security definer) acessa.
create table privado.config (
  nome text primary key,
  valor text not null
);
alter table privado.config enable row level security;
revoke all on privado.config from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Tabelas
-- ---------------------------------------------------------------------------

create table public.pedidos (
  id uuid primary key default gen_random_uuid(),
  loja_id uuid not null references public.lojas on delete cascade,
  numero integer not null,
  status text not null default 'pendente'
    check (status in ('pendente', 'confirmado', 'cancelado')),
  cliente_nome text not null check (length(trim(cliente_nome)) between 2 and 80),
  cliente_whatsapp text not null check (cliente_whatsapp ~ '^55[0-9]{10,11}$'),
  cidade text check (length(cidade) <= 60),
  uf text check (uf in ('AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA',
                        'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO')),
  observacao text check (length(observacao) <= 500),
  chave uuid not null, -- idempotência: o mesmo envio nunca cria dois pedidos
  origem text not null, -- HMAC do IP (limite por origem)
  criado_em timestamptz not null default now(),
  expira_em timestamptz not null default now() + interval '36 hours',
  confirmado_em timestamptz,
  cancelado_em timestamptz,
  unique (loja_id, numero),
  unique (loja_id, chave),
  unique (id, loja_id)
);

create index idx_pedidos_loja_criado on public.pedidos (loja_id, criado_em desc);
create index idx_pedidos_loja_whatsapp on public.pedidos (loja_id, cliente_whatsapp);
create index idx_pedidos_origem_criado on public.pedidos (origem, criado_em);

-- Itens guardam cópia de nome, cor, tamanho e preço; variante apagada vira nula.
create table public.pedido_itens (
  id uuid primary key default gen_random_uuid(),
  loja_id uuid not null,
  pedido_id uuid not null,
  variante_id uuid,
  produto_nome text not null,
  cor_nome text not null,
  tamanho text not null,
  preco_centavos integer not null check (preco_centavos > 0),
  quantidade integer not null check (quantidade between 1 and 999),
  ordem smallint not null,
  unique (id, loja_id),
  foreign key (pedido_id, loja_id) references public.pedidos (id, loja_id) on delete cascade,
  foreign key (variante_id, loja_id) references public.variantes (id, loja_id) on delete set null (variante_id)
);

create index idx_pedido_itens_pedido_id on public.pedido_itens (pedido_id);
create index idx_pedido_itens_variante_id on public.pedido_itens (variante_id);
create unique index uq_pedido_itens_pedido_variante on public.pedido_itens (pedido_id, variante_id)
  where variante_id is not null;

-- Último número usado por loja (nunca reutilizado).
-- RLS sem políticas: deny-all intencional: só criar_pedido (security definer) acessa.
create table public.pedido_sequencias (
  loja_id uuid primary key references public.lojas on delete cascade,
  ultimo integer not null
);

-- RLS, grants e políticas (o Supabase concede tudo por padrão: zerar primeiro)
alter table public.pedidos enable row level security;
alter table public.pedido_itens enable row level security;
alter table public.pedido_sequencias enable row level security;

revoke all on public.pedidos from anon, authenticated;
revoke all on public.pedido_itens from anon, authenticated;
revoke all on public.pedido_sequencias from anon, authenticated;

grant select on public.pedidos to authenticated;
grant select on public.pedido_itens to authenticated;

create policy pedidos_dono on public.pedidos for select to authenticated
  using (public.eh_dono(loja_id));
create policy pedido_itens_dono on public.pedido_itens for select to authenticated
  using (public.eh_dono(loja_id));

-- ---------------------------------------------------------------------------
-- criar_pedido: chamada pela Server Action com o segredo de pedidos.
-- Justificativa da abstração: fronteira de segurança (segredo, limites e
-- validação de estoque/preço pela vitrine pública num só lugar do servidor).
-- Nunca devolve estoque de variante "Disponível": só a quantidade pública (1 a 4).
-- ---------------------------------------------------------------------------

create function public.criar_pedido(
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
             p.preco_centavos, p.nome as produto_nome, c.nome as cor_nome
        from pedido pe
        left join public.vitrine_variantes v on v.id = pe.variante_id and v.loja_id = p_loja_id
        left join public.vitrine_cores c on c.id = v.cor_id
        left join public.vitrine_produtos p on p.id = v.produto_id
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
        (loja_id, pedido_id, variante_id, produto_nome, cor_nome, tamanho, preco_centavos, quantidade, ordem)
      select p_loja_id, v_id, x.variante_id, x.produto_nome, x.cor_nome, x.tamanho, x.preco_centavos, x.quantidade, x.ordem
        from jsonb_to_recordset(v_validos) as x (variante_id uuid, produto_nome text, cor_nome text, tamanho text,
                                                 preco_centavos integer, quantidade integer, ordem smallint);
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
                  'produto_nome', i.produto_nome, 'cor_nome', i.cor_nome, 'tamanho', i.tamanho,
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
