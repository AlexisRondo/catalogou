-- Painel de produtos (Fase 3): grade de tamanhos, regra de publicação,
-- caminhos de foto/logo, bucket de fotos, reordenação e índices.

-- Índices (FKs e filtros por loja; RLS filtra por loja_id)
create index idx_categorias_loja_id on public.categorias (loja_id);
create index idx_produtos_loja_id on public.produtos (loja_id);
create index idx_cores_loja_id on public.cores (loja_id);
create index idx_fotos_loja_id on public.fotos (loja_id);
create index idx_variantes_loja_id on public.variantes (loja_id);
create index idx_produtos_categoria_id on public.produtos (categoria_id);
create index idx_cores_produto_id on public.cores (produto_id);

-- Grade de tamanhos do produto (a lista é a fonte; variantes seguem por triggers).
-- Justificativa da abstração: regra de negócio fixa (grade/estoque por variante num só lugar).
alter table public.produtos
  add column tamanhos text[] not null default '{}' check (cardinality(tamanhos) <= 15);

create function public.produtos_normalizar_tamanhos() returns trigger
language plpgsql set search_path = ''
as $$
declare
  v text;
  r text[] := '{}';
begin
  foreach v in array coalesce(new.tamanhos, '{}') loop
    v := upper(trim(v));
    if v is null or v = '' then
      continue;
    end if;
    if length(v) > 10 then
      raise exception 'tamanho com mais de 10 caracteres' using errcode = '23514';
    end if;
    if not (v = any (r)) then
      r := r || v;
    end if;
  end loop;
  new.tamanhos := r;
  return new;
end;
$$;

create trigger produtos_normalizar_tamanhos
  before insert or update of tamanhos on public.produtos
  for each row execute function public.produtos_normalizar_tamanhos();

-- Mudou a grade: remove variantes que saíram, cria as novas (estoque 0) e
-- reordena as que ficam (estoque preservado).
create function public.produtos_sincronizar_variantes() returns trigger
language plpgsql set search_path = ''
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

create trigger produtos_sincronizar_variantes
  after update of tamanhos on public.produtos
  for each row when (old.tamanhos is distinct from new.tamanhos)
  execute function public.produtos_sincronizar_variantes();

-- Cor nova recebe toda a grade do produto.
create function public.cores_criar_variantes() returns trigger
language plpgsql set search_path = ''
as $$
begin
  insert into public.variantes (loja_id, cor_id, tamanho, estoque, ordem)
  select new.loja_id, new.id, t.tam, 0, (t.pos - 1)::integer
    from public.produtos p
   cross join unnest(p.tamanhos) with ordinality as t (tam, pos)
   where p.id = new.produto_id;
  return null;
end;
$$;

create trigger cores_criar_variantes
  after insert on public.cores
  for each row execute function public.cores_criar_variantes();

create function public.variantes_normalizar_tamanho() returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.tamanho := upper(trim(new.tamanho));
  return new;
end;
$$;

create trigger variantes_normalizar_tamanho
  before insert or update on public.variantes
  for each row execute function public.variantes_normalizar_tamanho();

-- Publicar exige uma cor com foto e ao menos uma variante (no banco, não só na tela).
create function public.produtos_exigir_completo() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.status = 'publicado' and old.status is distinct from 'publicado' then
    if not exists (
         select 1 from public.cores c
          where c.produto_id = new.id
            and exists (select 1 from public.fotos f where f.cor_id = c.id))
       or not exists (
         select 1 from public.variantes v
           join public.cores c on c.id = v.cor_id
          where c.produto_id = new.id) then
      raise exception 'produto incompleto' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

create trigger produtos_exigir_completo
  before update of status on public.produtos
  for each row execute function public.produtos_exigir_completo();

revoke execute on function public.produtos_normalizar_tamanhos() from public, anon;
revoke execute on function public.produtos_sincronizar_variantes() from public, anon;
revoke execute on function public.cores_criar_variantes() from public, anon;
revoke execute on function public.variantes_normalizar_tamanho() from public, anon;
revoke execute on function public.produtos_exigir_completo() from public, anon;

-- Grants por coluna em produtos (id aceito no insert: o painel gera o uuid para montar o caminho das fotos): publicado_em só o banco define; status só muda
-- por update (a regra de publicação roda em update), nunca nasce 'publicado'.
revoke insert, update on public.produtos from authenticated;
grant insert (id, loja_id, categoria_id, nome, descricao, preco_centavos, tamanhos, ordem)
  on public.produtos to authenticated;
grant update (categoria_id, nome, descricao, preco_centavos, tamanhos, status, destaque, ordem)
  on public.produtos to authenticated;

-- Fotos: caminho dentro da pasta da própria loja, sem '..'.
alter table public.fotos add constraint fotos_caminho_loja
  check (starts_with(caminho, loja_id::text || '/') and position('..' in caminho) = 0);

-- Logo da loja
alter table public.lojas add column logo_caminho text;
alter table public.lojas add constraint lojas_logo_caminho
  check (logo_caminho is null
         or (starts_with(logo_caminho, id::text || '/logo/') and position('..' in logo_caminho) = 0));
grant update (logo_caminho) on public.lojas to authenticated;

-- create or replace (coluna no fim) preserva as views que dependem de vitrine_lojas.
create or replace view public.vitrine_lojas with (security_barrier = true) as
  select id, slug, nome, whatsapp, pedido_minimo_tipo, pedido_minimo_valor,
         informacoes, assistente_ligada, logo_caminho
  from public.lojas
  where status = 'aprovada';
revoke all on public.vitrine_lojas from anon, authenticated;
grant select on public.vitrine_lojas to anon, authenticated;

-- Storage: bucket público de fotos; só a dona grava/apaga na pasta da própria loja.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos', 'fotos', true, 3145728, '{image/webp}')
on conflict (id) do nothing;

-- select é necessário para update/delete enxergarem as linhas (a leitura pública vem do bucket público).
create policy fotos_dona_select on storage.objects for select to authenticated
  using (bucket_id = 'fotos'
         and (storage.foldername(name))[1] = (select id::text from public.lojas where dono_id = (select auth.uid())));
create policy fotos_dona_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'fotos'
         and (storage.foldername(name))[1] = (select id::text from public.lojas where dono_id = (select auth.uid())));
create policy fotos_dona_update on storage.objects for update to authenticated
  using (bucket_id = 'fotos'
         and (storage.foldername(name))[1] = (select id::text from public.lojas where dono_id = (select auth.uid())))
  with check (bucket_id = 'fotos'
         and (storage.foldername(name))[1] = (select id::text from public.lojas where dono_id = (select auth.uid())));
create policy fotos_dona_delete on storage.objects for delete to authenticated
  using (bucket_id = 'fotos'
         and (storage.foldername(name))[1] = (select id::text from public.lojas where dono_id = (select auth.uid())));

-- Reordenar por botões ↑ ↓: renumera o grupo 0..n (desfaz empates) e troca com a vizinha.
-- security invoker: a RLS vale, então só mexe em linhas da própria loja.
create function public.mover_categoria(p_id uuid, p_direcao text) returns void
language plpgsql security invoker set search_path = ''
as $$
declare
  v_loja uuid;
  v_pos integer;
  v_alvo uuid;
begin
  if p_direcao is null or p_direcao not in ('cima', 'baixo') then
    raise exception 'direção inválida' using errcode = '22023';
  end if;
  select loja_id into v_loja from public.categorias where id = p_id;
  if not found then
    return;
  end if;

  update public.categorias c set ordem = n.nova
    from (select id, (row_number() over (order by ordem, id) - 1)::integer as nova
            from public.categorias where loja_id = v_loja) n
   where c.id = n.id and c.ordem <> n.nova;

  select ordem into v_pos from public.categorias where id = p_id;
  select id into v_alvo from public.categorias
   where loja_id = v_loja and ordem = case when p_direcao = 'cima' then v_pos - 1 else v_pos + 1 end;
  if v_alvo is null then
    return;
  end if;
  update public.categorias set ordem = v_pos where id = v_alvo;
  update public.categorias set ordem = case when p_direcao = 'cima' then v_pos - 1 else v_pos + 1 end
   where id = p_id;
end;
$$;

create function public.mover_produto(p_id uuid, p_direcao text) returns void
language plpgsql security invoker set search_path = ''
as $$
declare
  v_cat uuid;
  v_pos integer;
  v_alvo uuid;
begin
  if p_direcao is null or p_direcao not in ('cima', 'baixo') then
    raise exception 'direção inválida' using errcode = '22023';
  end if;
  select categoria_id into v_cat from public.produtos where id = p_id;
  if not found then
    return;
  end if;

  update public.produtos p set ordem = n.nova
    from (select id, (row_number() over (order by ordem, id) - 1)::integer as nova
            from public.produtos where categoria_id = v_cat) n
   where p.id = n.id and p.ordem <> n.nova;

  select ordem into v_pos from public.produtos where id = p_id;
  select id into v_alvo from public.produtos
   where categoria_id = v_cat and ordem = case when p_direcao = 'cima' then v_pos - 1 else v_pos + 1 end;
  if v_alvo is null then
    return;
  end if;
  update public.produtos set ordem = v_pos where id = v_alvo;
  update public.produtos set ordem = case when p_direcao = 'cima' then v_pos - 1 else v_pos + 1 end
   where id = p_id;
end;
$$;

revoke execute on function public.mover_categoria(uuid, text) from public, anon;
revoke execute on function public.mover_produto(uuid, text) from public, anon;
grant execute on function public.mover_categoria(uuid, text) to authenticated;
grant execute on function public.mover_produto(uuid, text) to authenticated;
