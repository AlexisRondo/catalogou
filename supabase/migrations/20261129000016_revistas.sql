-- Fase 9: capas das revistas, título da coleção e data de publicação na vitrine.
alter table public.lojas
  add column colecao_titulo text check (char_length(colecao_titulo) between 1 and 40),
  add column capa_destaques_foto_id uuid references public.fotos (id) on delete set null,
  add column capa_novidades_foto_id uuid references public.fotos (id) on delete set null;

alter table public.categorias
  add column capa_foto_id uuid references public.fotos (id) on delete set null;

-- A capa só pode ser foto da própria loja (a FK sozinha aceitaria foto de outra).
-- Só confere o que mudou: o "on delete set null" da FK também dispara este trigger.
create function public.capa_da_mesma_loja() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_loja uuid;
  v_fotos uuid[];
  v_foto uuid;
begin
  if tg_table_name = 'lojas' then
    v_loja := new.id;
    v_fotos := array[new.capa_destaques_foto_id, new.capa_novidades_foto_id];
    if tg_op = 'UPDATE' then
      v_fotos := array[
        case when new.capa_destaques_foto_id is distinct from old.capa_destaques_foto_id then new.capa_destaques_foto_id end,
        case when new.capa_novidades_foto_id is distinct from old.capa_novidades_foto_id then new.capa_novidades_foto_id end];
    end if;
  else
    v_loja := new.loja_id;
    v_fotos := array[new.capa_foto_id];
    if tg_op = 'UPDATE' and new.capa_foto_id is not distinct from old.capa_foto_id then
      v_fotos := array[null::uuid];
    end if;
  end if;
  foreach v_foto in array v_fotos loop
    if v_foto is not null
       and not exists (select 1 from public.fotos f where f.id = v_foto and f.loja_id = v_loja) then
      raise exception 'foto de outra loja' using errcode = '23514';
    end if;
  end loop;
  return new;
end;
$$;
revoke execute on function public.capa_da_mesma_loja() from public, anon;

create trigger lojas_capa_da_mesma_loja
  before insert or update on public.lojas
  for each row execute function public.capa_da_mesma_loja();
create trigger categorias_capa_da_mesma_loja
  before insert or update on public.categorias
  for each row execute function public.capa_da_mesma_loja();

grant update (colecao_titulo, capa_destaques_foto_id, capa_novidades_foto_id) on public.lojas to authenticated;
grant update (capa_foto_id) on public.categorias to authenticated;

-- create or replace: colunas atuais na mesma ordem, novas no fim.
create or replace view public.vitrine_lojas with (security_barrier = true) as
  select id, slug, nome, whatsapp, pedido_minimo_tipo, pedido_minimo_valor,
         informacoes, (assistente_ligada and limite_ia_dia > 0) as assistente_ligada, logo_caminho, cor_destaque,
         colecao_titulo, capa_destaques_foto_id, capa_novidades_foto_id
  from public.lojas
  where status = 'aprovada';
revoke all on public.vitrine_lojas from anon, authenticated;
grant select on public.vitrine_lojas to anon, authenticated;

create or replace view public.vitrine_categorias with (security_barrier = true) as
  select c.id, c.loja_id, c.nome, c.ordem, c.capa_foto_id
  from public.categorias c
  join public.vitrine_lojas l on l.id = c.loja_id;
revoke all on public.vitrine_categorias from anon, authenticated;
grant select on public.vitrine_categorias to anon, authenticated;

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
           limit 1) as capa_caminho,
         p.publicado_em
  from public.produtos p
  join public.vitrine_lojas l on l.id = p.loja_id
  where p.status = 'publicado';
revoke all on public.vitrine_produtos from anon, authenticated;
grant select on public.vitrine_produtos to anon, authenticated;
