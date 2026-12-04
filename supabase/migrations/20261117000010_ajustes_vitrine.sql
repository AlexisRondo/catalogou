-- Ajustes da revisão final da Fase 3: capa e cores só com foto na vitrine, caminhos
-- estritos, variantes sem delete direto e trava na regra de rebaixar produto incompleto.

-- ---------------------------------------------------------------------------
-- Vitrine: capa do produto e cores sem foto
-- ---------------------------------------------------------------------------

-- capa_caminho (coluna no fim): foto de menor ordem da primeira cor (menor ordem, depois id) que tem foto.
create or replace view public.vitrine_produtos with (security_barrier = true) as
  select p.id, p.loja_id, p.categoria_id, p.nome, p.descricao, p.preco_centavos,
         p.destaque,
         coalesce(p.publicado_em > now() - interval '14 days', false) as novidade,
         p.ordem,
         (select f.caminho
            from public.fotos f
            join public.cores c on c.id = f.cor_id
           where c.produto_id = p.id
           order by c.ordem, c.id, f.ordem, f.id
           limit 1) as capa_caminho
  from public.produtos p
  join public.vitrine_lojas l on l.id = p.loja_id
  where p.status = 'publicado';

-- Cor sem foto não aparece para a cliente (mesmas colunas, mesma ordem).
create or replace view public.vitrine_cores with (security_barrier = true) as
  select c.id, c.loja_id, c.produto_id, c.nome, c.hex, c.ordem
  from public.cores c
  join public.vitrine_produtos p on p.id = c.produto_id
  where exists (select 1 from public.fotos f where f.cor_id = c.id);

revoke all on public.vitrine_produtos, public.vitrine_cores from anon, authenticated;
grant select on public.vitrine_produtos, public.vitrine_cores to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Caminhos estritos (formato completo + pasta da própria loja) e únicos
-- ---------------------------------------------------------------------------

alter table public.fotos drop constraint fotos_caminho_loja;
alter table public.fotos add constraint fotos_caminho_loja
  check (caminho ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}\.(webp|jpg)$'
         and starts_with(caminho, loja_id::text || '/'));
alter table public.fotos add constraint fotos_caminho_key unique (caminho);

alter table public.lojas drop constraint lojas_logo_caminho;
alter table public.lojas add constraint lojas_logo_caminho
  check (logo_caminho is null
         or (logo_caminho ~ '^[0-9a-f-]{36}/logo/[0-9a-f-]{36}\.(webp|jpg)$'
             and starts_with(logo_caminho, id::text || '/logo/')));

-- ---------------------------------------------------------------------------
-- Variantes: a lojista não apaga direto (só os triggers da grade e as cascatas)
-- ---------------------------------------------------------------------------

revoke delete on public.variantes from authenticated;

-- Trava o produto antes de reavaliar (evita corrida com uma publicação concorrente).
create or replace function public.produtos_rebaixar_incompleto() returns trigger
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
  perform 1 from public.produtos where id = v_produto for no key update;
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

-- Troca de grade: insere as novas variantes ANTES de apagar as que saíram; assim, trocar P/M por G/GG
-- não passa por um instante sem variantes (o que rebaixaria o produto publicado sem necessidade).
create or replace function public.produtos_sincronizar_variantes() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.variantes (loja_id, cor_id, tamanho, estoque, ordem)
  select c.loja_id, c.id, t.tam, 0, (t.pos - 1)::integer
    from public.cores c
   cross join unnest(new.tamanhos) with ordinality as t (tam, pos)
   where c.produto_id = new.id
  on conflict (cor_id, tamanho) do update set ordem = excluded.ordem;

  delete from public.variantes v
   using public.cores c
   where c.produto_id = new.id and v.cor_id = c.id
     and not (v.tamanho = any (new.tamanhos));
  return null;
end;
$$;
revoke execute on function public.produtos_sincronizar_variantes() from public, anon;
