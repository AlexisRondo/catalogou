-- Fase 7: assistente de IA: conversas, limites, uso diário, limite da admin e busca sem acento.

create extension if not exists unaccent with schema extensions;

-- ---------------------------------------------------------------------------
-- Busca do estoque ignorando acentos (mesma assinatura e corpo; só o filtro muda)
-- ---------------------------------------------------------------------------
create or replace function public.estoque_do_painel(p_busca text default null, p_limite integer default 301)
returns table (
  id uuid, estoque integer, volta_em_breve boolean, tamanho text,
  cor_nome text, cor_hex text, produto_id uuid, produto_nome text, produto_status text, categoria_nome text
)
language sql
stable
security invoker
set search_path = ''
as $$
  select v.id, v.estoque, v.volta_em_breve, v.tamanho,
         c.nome, c.hex, p.id, p.nome, p.status, g.nome
    from public.variantes v
    join public.cores c on c.id = v.cor_id
    join public.produtos p on p.id = c.produto_id
    join public.categorias g on g.id = p.categoria_id
   where p_busca is null or p_busca = ''
      or extensions.unaccent(p.nome)
           ilike extensions.unaccent('%' || replace(replace(replace(p_busca, '\', '\\'), '%', '\%'), '_', '\_') || '%')
           escape '\'
   order by g.ordem, p.ordem, p.nome, p.id, c.ordem, c.id, v.ordem, v.id
   limit least(greatest(p_limite, 0), 1000);
$$;

-- ---------------------------------------------------------------------------
-- Tabelas privadas: sem política = nenhum papel da API lê ou grava; só as funções ia_*
-- ---------------------------------------------------------------------------
create table privado.ia_conversas (
  id uuid primary key,
  loja_id uuid not null references public.lojas on delete cascade,
  mensagens jsonb not null default '[]',
  total integer not null default 0,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index idx_ia_conversas_criado on privado.ia_conversas (criado_em);
create index idx_ia_conversas_loja on privado.ia_conversas (loja_id);
alter table privado.ia_conversas enable row level security;
revoke all on privado.ia_conversas from public, anon, authenticated;
comment on table privado.ia_conversas is 'Sem política = nenhum papel da API lê ou grava; só as funções ia_*.';

create table privado.ia_eventos (
  id bigint generated always as identity primary key,
  origem text not null,
  tipo text not null check (tipo in ('mensagem', 'recusa')),
  criado_em timestamptz not null default now()
);
create index idx_ia_eventos_origem on privado.ia_eventos (origem, tipo, criado_em);
create index idx_ia_eventos_criado_em on privado.ia_eventos (criado_em); -- limpeza preguiçosa por criado_em
alter table privado.ia_eventos enable row level security;
revoke all on privado.ia_eventos from public, anon, authenticated;
comment on table privado.ia_eventos is 'Sem política = nenhum papel da API lê ou grava; só as funções ia_*.';

create table privado.ia_bloqueios (
  origem text primary key,
  ate timestamptz not null
);
alter table privado.ia_bloqueios enable row level security;
revoke all on privado.ia_bloqueios from public, anon, authenticated;
comment on table privado.ia_bloqueios is 'Sem política = nenhum papel da API lê ou grava; só as funções ia_*.';

-- ---------------------------------------------------------------------------
-- Limite diário por loja: padrão 0 = assistente não liberada pela admin
-- ---------------------------------------------------------------------------
alter table public.lojas alter column limite_ia_dia set default 0;
update public.lojas set limite_ia_dia = 0;

-- Mesma lista e ordem de colunas; só assistente_ligada exige também a liberação da admin.
create or replace view public.vitrine_lojas with (security_barrier = true) as
  select id, slug, nome, whatsapp, pedido_minimo_tipo, pedido_minimo_valor,
         informacoes, (assistente_ligada and limite_ia_dia > 0) as assistente_ligada, logo_caminho, cor_destaque
  from public.lojas
  where status = 'aprovada';
revoke all on public.vitrine_lojas from anon, authenticated;
grant select on public.vitrine_lojas to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Uso diário (dia de São Paulo). A lojista lê só as mensagens, nunca os tokens.
-- ---------------------------------------------------------------------------
create table public.ia_uso_diario (
  loja_id uuid references public.lojas on delete cascade,
  dia date,
  mensagens integer not null default 0,
  tokens_entrada bigint not null default 0,
  tokens_cache_escrita bigint not null default 0,
  tokens_cache_leitura bigint not null default 0,
  tokens_saida bigint not null default 0,
  primary key (loja_id, dia)
);
alter table public.ia_uso_diario enable row level security;
revoke all on public.ia_uso_diario from public, anon, authenticated;
grant select (loja_id, dia, mensagens) on public.ia_uso_diario to authenticated;
create policy ia_uso_dono on public.ia_uso_diario for select to authenticated
  using (public.eh_dono(loja_id));

create view public.ia_uso_hoje with (security_invoker = true) as
  select loja_id, mensagens from public.ia_uso_diario
   where dia = (now() at time zone 'America/Sao_Paulo')::date;
revoke all on public.ia_uso_hoje from public, anon, authenticated;
grant select on public.ia_uso_hoje to authenticated;

-- ---------------------------------------------------------------------------
-- Segredo: mesmo sha256 de criar_pedido (privado.config 'pedido_segredo_sha256').
-- Justificativa da abstração: fronteira de segurança, usada por 4 funções ia_*.
-- ---------------------------------------------------------------------------
create function privado.ia_segredo_valido(p_segredo text) returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(
    p_segredo is not null
    and encode(extensions.digest(p_segredo, 'sha256'), 'hex') = (
      select valor from privado.config where nome = 'pedido_segredo_sha256'),
    false);
$$;
revoke execute on function privado.ia_segredo_valido(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- ia_iniciar_mensagem: valida limites e conta a mensagem da cliente; devolve o histórico.
-- ---------------------------------------------------------------------------
create function public.ia_iniciar_mensagem(p_segredo text, p_loja_id uuid, p_conversa_id uuid, p_origem text)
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
       where origem = p_origem and tipo = 'mensagem' and criado_em > now() - interval '1 hour') >= 60 then
    return '{"ok":false,"motivo":"limite_ip"}'::jsonb;
  end if;

  insert into privado.ia_conversas (id, loja_id) values (p_conversa_id, p_loja_id)
    on conflict (id) do nothing;
  select * into v_conversa from privado.ia_conversas where id = p_conversa_id for update;
  if v_conversa.loja_id <> p_loja_id then
    return '{"ok":false,"motivo":"invalido"}'::jsonb;
  end if;
  if v_conversa.total >= 30 then
    return '{"ok":false,"motivo":"limite_conversa"}'::jsonb;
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

create function public.ia_salvar_conversa(p_segredo text, p_conversa_id uuid, p_mensagens jsonb)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not privado.ia_segredo_valido(p_segredo) then
    raise exception 'nao_autorizado' using errcode = '42501';
  end if;
  if jsonb_typeof(p_mensagens) is distinct from 'array' or octet_length(p_mensagens::text) > 262144 then
    raise exception 'mensagens invalidas' using errcode = '22023';
  end if;
  update privado.ia_conversas
     set mensagens = p_mensagens, atualizado_em = now()
   where id = p_conversa_id and criado_em > now() - interval '24 hours';
end;
$$;

create function public.ia_registrar_recusa(p_segredo text, p_origem text)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not privado.ia_segredo_valido(p_segredo) then
    raise exception 'nao_autorizado' using errcode = '42501';
  end if;
  insert into privado.ia_eventos (origem, tipo) values (p_origem, 'recusa');
  if (select count(*) from privado.ia_eventos
       where origem = p_origem and tipo = 'recusa' and criado_em > now() - interval '10 minutes') >= 3 then
    insert into privado.ia_bloqueios (origem, ate) values (p_origem, now() + interval '1 hour')
      on conflict (origem) do update set ate = now() + interval '1 hour';
  end if;
end;
$$;

create function public.ia_registrar_tokens(
  p_segredo text, p_loja_id uuid, p_entrada integer, p_cache_escrita integer, p_cache_leitura integer, p_saida integer
) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not privado.ia_segredo_valido(p_segredo) then
    raise exception 'nao_autorizado' using errcode = '42501';
  end if;
  if not (coalesce(p_entrada between 0 and 1000000, false) and coalesce(p_cache_escrita between 0 and 1000000, false)
          and coalesce(p_cache_leitura between 0 and 1000000, false) and coalesce(p_saida between 0 and 1000000, false)) then
    raise exception 'valor invalido' using errcode = '22023';
  end if;
  insert into public.ia_uso_diario as u
    (loja_id, dia, tokens_entrada, tokens_cache_escrita, tokens_cache_leitura, tokens_saida)
  values (p_loja_id, (now() at time zone 'America/Sao_Paulo')::date, p_entrada, p_cache_escrita, p_cache_leitura, p_saida)
  on conflict (loja_id, dia) do update set
    tokens_entrada = u.tokens_entrada + excluded.tokens_entrada,
    tokens_cache_escrita = u.tokens_cache_escrita + excluded.tokens_cache_escrita,
    tokens_cache_leitura = u.tokens_cache_leitura + excluded.tokens_cache_leitura,
    tokens_saida = u.tokens_saida + excluded.tokens_saida;
end;
$$;

-- ---------------------------------------------------------------------------
-- Admin
-- ---------------------------------------------------------------------------
create function public.admin_definir_limite_ia(p_loja_id uuid, p_limite integer) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.eh_admin() then
    raise exception 'apenas administradores' using errcode = '42501';
  end if;
  if p_limite is null or p_limite not between 0 and 5000 then
    raise exception 'limite invalido' using errcode = '22023';
  end if;
  update public.lojas set limite_ia_dia = p_limite where id = p_loja_id;
  if not found then
    raise exception 'loja nao encontrada' using errcode = 'P0002';
  end if;
end;
$$;

create function public.admin_uso_ia_30d() returns table (
  loja_id uuid, mensagens bigint, entrada bigint, cache_escrita bigint, cache_leitura bigint, saida bigint
)
language plpgsql security definer stable set search_path = ''
as $$
begin
  if not public.eh_admin() then
    raise exception 'apenas administradores' using errcode = '42501';
  end if;
  return query
    select u.loja_id, sum(u.mensagens)::bigint, sum(u.tokens_entrada)::bigint, sum(u.tokens_cache_escrita)::bigint,
           sum(u.tokens_cache_leitura)::bigint, sum(u.tokens_saida)::bigint
      from public.ia_uso_diario u
     where u.dia > (now() at time zone 'America/Sao_Paulo')::date - 30
     group by u.loja_id;
end;
$$;

drop function public.admin_listar_lojas();
create function public.admin_listar_lojas() returns table (
  id uuid, nome text, slug text, whatsapp text, status text,
  motivo_recusa text, criado_em timestamptz, parecida_com text, limite_ia_dia integer
)
language plpgsql security definer stable set search_path = ''
as $$
begin
  if not public.eh_admin() then
    raise exception 'apenas administradores' using errcode = '42501';
  end if;
  return query
    select l.id, l.nome, l.slug, l.whatsapp, l.status, l.motivo_recusa, l.criado_em,
           (select a.slug
              from public.lojas a
             where a.status = 'aprovada' and a.id <> l.id
               and greatest(extensions.similarity(a.slug, l.slug),
                            extensions.similarity(a.nome, l.nome)) >= 0.45
             order by greatest(extensions.similarity(a.slug, l.slug),
                               extensions.similarity(a.nome, l.nome)) desc
             limit 1),
           l.limite_ia_dia
      from public.lojas l
     order by l.criado_em desc;
end;
$$;

-- Grants
revoke execute on function public.ia_iniciar_mensagem(text, uuid, uuid, text) from public, authenticated;
revoke execute on function public.ia_salvar_conversa(text, uuid, jsonb) from public, authenticated;
revoke execute on function public.ia_registrar_recusa(text, text) from public, authenticated;
revoke execute on function public.ia_registrar_tokens(text, uuid, integer, integer, integer, integer) from public, authenticated;
-- anon executa: as funções são protegidas pelo segredo, não pelo papel.
grant execute on function public.ia_iniciar_mensagem(text, uuid, uuid, text) to anon;
grant execute on function public.ia_salvar_conversa(text, uuid, jsonb) to anon;
grant execute on function public.ia_registrar_recusa(text, text) to anon;
grant execute on function public.ia_registrar_tokens(text, uuid, integer, integer, integer, integer) to anon;

revoke execute on function public.admin_definir_limite_ia(uuid, integer) from public, anon;
revoke execute on function public.admin_uso_ia_30d() from public, anon;
revoke execute on function public.admin_listar_lojas() from public, anon;
grant execute on function public.admin_definir_limite_ia(uuid, integer) to authenticated;
grant execute on function public.admin_uso_ia_30d() to authenticated;
grant execute on function public.admin_listar_lojas() to authenticated;
