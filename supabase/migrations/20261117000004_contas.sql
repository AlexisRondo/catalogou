-- Fase 2: contas e aprovação.
-- Admin exige MFA (aal2), nome travado após aprovação, nova análise após recusa,
-- checagem de slug e alerta de nome parecido.

create extension if not exists pg_trgm with schema extensions;

-- Corrige o item M1 da Fase 1: o `in schema public ... from public` não tinha efeito,
-- porque o PUBLIC recebe EXECUTE no default global. Versão global (sem `in schema`).
alter default privileges for role postgres revoke execute on functions from public;

-- Funções criadas antes disso mantêm o EXECUTE de PUBLIC: acertar as que a anon usa.
grant execute on function public.status_publico(integer, boolean), public.quantidade_publica(integer)
  to anon, authenticated;
revoke execute on function public.lojas_validar_insert() from public, anon;

insert into public.slugs_reservados (slug) values
  ('senha-recuperar'), ('confirmar'), ('mfa');

-- Fronteira de segurança: admin só vale com sessão aal2 (TOTP).
create or replace function public.eh_admin() returns boolean
language sql security definer stable set search_path = ''
as $$
  select exists (select 1 from public.admins where user_id = auth.uid())
     and coalesce((select auth.jwt()->>'aal'), '') = 'aal2';
$$;

-- Só pertencimento a admins (sem aal): a UI decide se manda para a tela de MFA.
create function public.minha_conta_e_admin() returns boolean
language sql security definer stable set search_path = ''
as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;
revoke execute on function public.minha_conta_e_admin() from public, anon;
grant execute on function public.minha_conta_e_admin() to authenticated;

drop policy lojas_select on public.lojas;
create policy lojas_select on public.lojas for select to authenticated
  using (dono_id = (select auth.uid()) or (select public.eh_admin()));

create or replace function public.admin_definir_status_loja(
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
  if not found then
    raise exception 'loja não encontrada' using errcode = 'P0002';
  end if;
end;
$$;

-- Nome travado após aprovação (aprovada ou suspensa): só a admin renomeia.
create function public.lojas_travar_nome() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if old.status in ('aprovada', 'suspensa')
     and new.nome is distinct from old.nome
     and not public.eh_admin() then
    raise exception 'o nome da loja só pode ser alterado pela administração'
      using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke execute on function public.lojas_travar_nome() from public, anon;

create trigger lojas_travar_nome
  before update of nome on public.lojas
  for each row execute function public.lojas_travar_nome();

create function public.admin_renomear_loja(p_loja_id uuid, p_nome text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.eh_admin() then
    raise exception 'apenas administradores' using errcode = '42501';
  end if;
  update public.lojas set nome = p_nome where id = p_loja_id;
  if not found then
    raise exception 'loja não encontrada' using errcode = 'P0002';
  end if;
end;
$$;
revoke execute on function public.admin_renomear_loja(uuid, text) from public, anon;
grant execute on function public.admin_renomear_loja(uuid, text) to authenticated;

-- Lojista recusada volta a pendente (status não é coluna atualizável pelo usuário).
create function public.reenviar_para_analise() returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_status text;
begin
  select status into v_status from public.lojas where dono_id = auth.uid();
  if not found then
    raise exception 'loja não encontrada' using errcode = 'P0002';
  end if;
  if v_status <> 'recusada' then
    raise exception 'só lojas recusadas podem ser reenviadas' using errcode = '22023';
  end if;
  update public.lojas set status = 'pendente', motivo_recusa = null
   where dono_id = auth.uid();
end;
$$;
revoke execute on function public.reenviar_para_analise() from public, anon;
grant execute on function public.reenviar_para_analise() to authenticated;

-- Checagem de slug no cadastro (lê lojas por trás da RLS: security definer).
create function public.slug_disponivel(p_slug text) returns boolean
language sql security definer stable set search_path = ''
as $$
  select p_slug ~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$' and p_slug !~ '--'
     and not exists (select 1 from public.slugs_reservados where slug = p_slug)
     and not exists (select 1 from public.lojas where slug = p_slug);
$$;
revoke execute on function public.slug_disponivel(text) from public, anon;
grant execute on function public.slug_disponivel(text) to authenticated;

-- Lista da admin, com alerta de nome parecido contra lojas aprovadas (limiar 0.45).
create function public.admin_listar_lojas() returns table (
  id uuid, nome text, slug text, whatsapp text, status text,
  motivo_recusa text, criado_em timestamptz, parecida_com text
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
             limit 1)
      from public.lojas l
     order by l.criado_em desc;
end;
$$;
revoke execute on function public.admin_listar_lojas() from public, anon;
grant execute on function public.admin_listar_lojas() to authenticated;
