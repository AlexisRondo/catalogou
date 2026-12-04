-- Tela de estoque rápido: ordena e limita no banco (o PostgREST corta em max_rows sem ordem).
-- security invoker: a RLS das tabelas vale; cada lojista só enxerga a própria loja.
create function public.estoque_do_painel(p_busca text default null, p_limite integer default 301)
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
      or p.nome ilike '%' || replace(replace(replace(p_busca, '\', '\\'), '%', '\%'), '_', '\_') || '%' escape '\'
   order by g.ordem, p.ordem, p.nome, p.id, c.ordem, c.id, v.ordem, v.id
   limit least(greatest(p_limite, 0), 1000);
$$;

revoke execute on function public.estoque_do_painel(text, integer) from public, anon;
grant execute on function public.estoque_do_painel(text, integer) to authenticated;
