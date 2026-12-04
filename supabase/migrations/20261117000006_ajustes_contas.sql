-- Ajustes da Fase 3: pendências da Fase 2 (conta/admin) e integridade do catálogo.

-- ---------------------------------------------------------------------------
-- Contas
-- ---------------------------------------------------------------------------

-- Troca de assinatura: motivo aparado (até 500) e confirmação do nome visto pela admin.
drop function public.admin_definir_status_loja(uuid, text, text);
-- (assinatura final com p_nome_esperado e p_slug_esperado)
create function public.admin_definir_status_loja(
  p_loja_id uuid, p_status text, p_motivo text default null, p_nome_esperado text default null,
  p_slug_esperado text default null
) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_nome text;
  v_slug text;
  v_motivo text := nullif(trim(coalesce(p_motivo, '')), '');
begin
  if not public.eh_admin() then
    raise exception 'apenas administradores' using errcode = '42501';
  end if;
  if p_status = 'recusada' and v_motivo is null then
    raise exception 'motivo é obrigatório para recusar' using errcode = '22023';
  end if;
  if length(coalesce(v_motivo, '')) > 500 then
    raise exception 'motivo com mais de 500 caracteres' using errcode = '22023';
  end if;
  select nome, slug into v_nome, v_slug from public.lojas where id = p_loja_id for update;
  if not found then
    raise exception 'loja não encontrada' using errcode = 'P0002';
  end if;
  if (p_nome_esperado is not null and p_nome_esperado is distinct from v_nome)
     or (p_slug_esperado is not null and p_slug_esperado is distinct from v_slug) then
    raise exception 'loja mudou' using errcode = '40001';
  end if;
  update public.lojas
     set status = p_status,
         motivo_recusa = case when p_status = 'recusada' then v_motivo else null end
   where id = p_loja_id;
end;
$$;
revoke execute on function public.admin_definir_status_loja(uuid, text, text, text, text) from public, anon;
grant execute on function public.admin_definir_status_loja(uuid, text, text, text, text) to authenticated;

-- Atômico: só atualiza se ainda estiver recusada (sem corrida com a admin).
create or replace function public.reenviar_para_analise() returns void
language plpgsql security definer set search_path = ''
as $$
begin
  update public.lojas set status = 'pendente', motivo_recusa = null
   where dono_id = auth.uid() and status = 'recusada';
  if found then
    return;
  end if;
  if not exists (select 1 from public.lojas where dono_id = auth.uid()) then
    raise exception 'loja não encontrada' using errcode = 'P0002';
  end if;
  raise exception 'só lojas recusadas podem ser reenviadas' using errcode = '22023';
end;
$$;

-- Fronteira de segurança: slug não é coluna atualizável pelo usuário; a troca passa por aqui.
create function public.alterar_meu_slug(p_slug text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_loja uuid;
  v_status text;
begin
  select id, status into v_loja, v_status from public.lojas where dono_id = auth.uid() for update;
  if not found then
    raise exception 'loja não encontrada' using errcode = 'P0002';
  end if;
  if v_status not in ('pendente', 'recusada') then
    raise exception 'o endereço só pode mudar antes da aprovação' using errcode = '22023';
  end if;
  if p_slug is null or p_slug !~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$' or p_slug ~ '--' then
    raise exception 'endereço inválido' using errcode = '23514';
  end if;
  if exists (select 1 from public.slugs_reservados where slug = p_slug) then
    raise exception 'slug reservado' using errcode = '23514';
  end if;
  if exists (select 1 from public.lojas where slug = p_slug and id <> v_loja) then
    raise exception 'endereço já usado' using errcode = '23505';
  end if;
  update public.lojas set slug = p_slug where id = v_loja;
end;
$$;
revoke execute on function public.alterar_meu_slug(text) from public, anon;
grant execute on function public.alterar_meu_slug(text) to authenticated;

-- ---------------------------------------------------------------------------
-- Integridade do catálogo
-- ---------------------------------------------------------------------------

-- R2: a matriz cor x tamanho só muda pelos triggers da grade.
revoke insert, update on public.variantes from authenticated;
grant update (estoque, volta_em_breve) on public.variantes to authenticated;
revoke update on public.cores from authenticated;
grant update (nome, hex, ordem) on public.cores to authenticated;

-- Fotos: só a ordem muda; foto nova é insert (não dá para mover foto entre cores/lojas).
revoke update on public.fotos from authenticated;
grant update (ordem) on public.fotos to authenticated;

-- Os triggers da grade inserem/apagam variantes em nome da lojista, agora sem grant direto:
-- security definer, limitados à linha do produto/cor do próprio gatilho.
create or replace function public.produtos_sincronizar_variantes() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  delete from public.variantes v
   using public.cores c
   where c.produto_id = new.id and v.cor_id = c.id
     and not (v.tamanho = any (new.tamanhos));

  insert into public.variantes (loja_id, cor_id, tamanho, estoque, ordem)
  select c.loja_id, c.id, t.tam, 0, (t.pos - 1)::integer
    from public.cores c
   cross join unnest(new.tamanhos) with ordinality as t (tam, pos)
   where c.produto_id = new.id
  on conflict (cor_id, tamanho) do update set ordem = excluded.ordem;
  return null;
end;
$$;

-- R3: trava o produto antes de copiar a grade (uma troca de grade concorrente espera esta cor).
create or replace function public.cores_criar_variantes() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform 1 from public.produtos where id = new.produto_id for no key update;
  insert into public.variantes (loja_id, cor_id, tamanho, estoque, ordem)
  select new.loja_id, new.id, t.tam, 0, (t.pos - 1)::integer
    from public.produtos p
   cross join unnest(p.tamanhos) with ordinality as t (tam, pos)
   where p.id = new.produto_id;
  return null;
end;
$$;

revoke execute on function public.produtos_sincronizar_variantes() from public, anon;
revoke execute on function public.cores_criar_variantes() from public, anon;

-- R1: produto publicado que deixa de estar completo volta a rascunho (publicado_em fica).
create function public.produtos_rebaixar_incompleto() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_produto uuid;
begin
  if tg_table_name = 'produtos' then
    v_produto := new.id;
  elsif tg_table_name = 'cores' then
    v_produto := old.produto_id;
  else
    select produto_id into v_produto from public.cores where id = old.cor_id;
  end if;
  if v_produto is null then
    return null;
  end if;
  update public.produtos p set status = 'rascunho'
   where p.id = v_produto and p.status = 'publicado'
     and not (
       exists (select 1 from public.cores c
                where c.produto_id = p.id
                  and exists (select 1 from public.fotos f where f.cor_id = c.id))
       and exists (select 1 from public.variantes v
                     join public.cores c on c.id = v.cor_id
                    where c.produto_id = p.id));
  return null;
end;
$$;
revoke execute on function public.produtos_rebaixar_incompleto() from public, anon;

create trigger fotos_rebaixar_incompleto
  after delete on public.fotos
  for each row execute function public.produtos_rebaixar_incompleto();
create trigger variantes_rebaixar_incompleto
  after delete on public.variantes
  for each row execute function public.produtos_rebaixar_incompleto();
create trigger cores_rebaixar_incompleto
  after delete on public.cores
  for each row execute function public.produtos_rebaixar_incompleto();
create trigger produtos_rebaixar_incompleto
  after update of tamanhos on public.produtos
  for each row execute function public.produtos_rebaixar_incompleto();
