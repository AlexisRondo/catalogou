-- Lojas, admins e slugs reservados.

-- O Supabase concede tudo por padrão a anon/authenticated em objetos novos de
-- public: zerar os privilégios padrão (os grants explícitos abaixo continuam valendo).
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on functions from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated;
alter default privileges for role postgres in schema public revoke execute on functions from public;

create table public.lojas (
  id uuid primary key default gen_random_uuid(),
  dono_id uuid not null default auth.uid() unique references auth.users on delete cascade,
  nome text not null check (length(trim(nome)) between 2 and 60),
  slug text not null unique
    check (slug ~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$' and slug !~ '--'),
  whatsapp text not null check (whatsapp ~ '^55[0-9]{10,11}$'),
  status text not null default 'pendente'
    check (status in ('pendente', 'aprovada', 'recusada', 'suspensa')),
  motivo_recusa text,
  pedido_minimo_tipo text check (pedido_minimo_tipo in ('pecas', 'valor')),
  -- para o tipo 'valor', o número é em centavos
  pedido_minimo_valor integer check (pedido_minimo_valor > 0),
  informacoes text not null default '' check (length(informacoes) <= 2000),
  assistente_ligada boolean not null default true,
  limite_ia_dia integer not null default 300,
  criado_em timestamptz not null default now(),
  check ((pedido_minimo_tipo is null) = (pedido_minimo_valor is null))
);

create table public.admins (
  user_id uuid primary key references auth.users on delete cascade
);

create table public.slugs_reservados (
  slug text primary key
);

insert into public.slugs_reservados (slug) values
  ('admin'), ('api'), ('app'), ('painel'), ('login'), ('entrar'), ('cadastro'),
  ('sair'), ('auth'), ('conta'), ('suporte'), ('ajuda'), ('termos'),
  ('privacidade'), ('static'), ('_next'), ('www'), ('loja'), ('lojas'),
  ('pedido'), ('pedidos'), ('carrinho'), ('sobre'), ('contato'), ('senha'),
  ('recuperar'), ('assets'), ('public'), ('status'), ('webhook'), ('webhooks'),
  ('checkout'), ('busca'), ('favicon'), ('robots'), ('sitemap'), ('novidades'),
  ('destaques'), ('termos-de-uso'), ('politica'), ('legal'), ('blog'),
  ('minha-conta'), ('configuracoes'), ('vitrine'), ('catalogo');

alter table public.lojas enable row level security;
alter table public.admins enable row level security;
alter table public.slugs_reservados enable row level security;

-- O Supabase concede tudo por padrão: zerar e conceder só o necessário.
revoke all on public.lojas from anon, authenticated;
revoke all on public.admins from anon, authenticated;
revoke all on public.slugs_reservados from anon, authenticated;

grant select on public.lojas to authenticated;
grant insert (nome, slug, whatsapp) on public.lojas to authenticated;
grant update (nome, whatsapp, pedido_minimo_tipo, pedido_minimo_valor, informacoes, assistente_ligada)
  on public.lojas to authenticated;

-- Funções de segurança (fronteira de segurança: só elas leem admins/lojas por trás da RLS).
create function public.eh_admin() returns boolean
language sql security definer stable set search_path = ''
as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

create function public.eh_dono(p_loja_id uuid) returns boolean
language sql security definer stable set search_path = ''
as $$
  select exists (
    select 1 from public.lojas where id = p_loja_id and dono_id = auth.uid()
  );
$$;

create function public.admin_definir_status_loja(
  p_loja_id uuid, p_status text, p_motivo text default null
) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.eh_admin() then
    raise exception 'apenas administradores' using errcode = '42501';
  end if;
  if p_status = 'recusada' and nullif(trim(coalesce(p_motivo, '')), '') is null then
    raise exception 'motivo é obrigatório para recusar' using errcode = '22023';
  end if;
  update public.lojas
     set status = p_status,
         motivo_recusa = case when p_status = 'recusada' then p_motivo else null end
   where id = p_loja_id;
end;
$$;

revoke execute on function public.eh_admin() from public, anon;
revoke execute on function public.eh_dono(uuid) from public, anon;
revoke execute on function public.admin_definir_status_loja(uuid, text, text) from public, anon;
grant execute on function public.eh_admin() to authenticated;
grant execute on function public.eh_dono(uuid) to authenticated;
grant execute on function public.admin_definir_status_loja(uuid, text, text) to authenticated;

-- Slugs reservados na criação (formato do slug e do WhatsApp: CHECKs na tabela).
create function public.lojas_validar_insert() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if exists (select 1 from public.slugs_reservados where slug = new.slug) then
    raise exception 'slug reservado' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger lojas_validar_insert
  before insert on public.lojas
  for each row execute function public.lojas_validar_insert();

create policy lojas_select on public.lojas for select to authenticated
  using (dono_id = auth.uid() or public.eh_admin());
create policy lojas_insert on public.lojas for insert to authenticated
  with check (dono_id = auth.uid());
create policy lojas_update on public.lojas for update to authenticated
  using (dono_id = auth.uid()) with check (dono_id = auth.uid());
