-- Fase 11: políticas de lojas com (select auth.uid()) (avaliado uma vez por consulta, não por linha)
-- e cor_id no estoque do painel (a minifoto da cor na aba Estoque).

drop policy lojas_select on public.lojas;
drop policy lojas_insert on public.lojas;
drop policy lojas_update on public.lojas;

create policy lojas_select on public.lojas for select to authenticated
  using (dono_id = (select auth.uid()) or (select public.eh_admin()));
create policy lojas_insert on public.lojas for insert to authenticated
  with check (dono_id = (select auth.uid()));
create policy lojas_update on public.lojas for update to authenticated
  using (dono_id = (select auth.uid())) with check (dono_id = (select auth.uid()));

-- Mesmas colunas e ordem de antes, mais cor_id no fim do retorno (troca de tipo de retorno exige drop).
drop function public.estoque_do_painel(text, integer);
create function public.estoque_do_painel(p_busca text default null, p_limite integer default 301)
returns table (
  id uuid, estoque integer, volta_em_breve boolean, tamanho text,
  cor_nome text, cor_hex text, produto_id uuid, produto_nome text, produto_status text, categoria_nome text,
  cor_id uuid
)
language sql
stable
security invoker
set search_path = ''
as $$
  select v.id, v.estoque, v.volta_em_breve, v.tamanho,
         c.nome, c.hex, p.id, p.nome, p.status, g.nome, c.id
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

revoke execute on function public.estoque_do_painel(text, integer) from public, anon;
grant execute on function public.estoque_do_painel(text, integer) to authenticated;
