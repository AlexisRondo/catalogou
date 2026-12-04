-- Vitrine pública: única porta de leitura da anon. A cliente nunca vê o estoque
-- acima de 4; só o status (e a quantidade exata de 1 a 4).
-- Justificativa da abstração: regra de negócio fixa (status do estoque num só lugar).
--
-- As views pertencem ao postgres e NÃO usam security_invoker: leem as tabelas
-- base (que a anon não pode tocar) e filtram o que é público. Por isso o
-- linter pode avisar "security definer view": é intencional.

create function public.status_publico(p_estoque integer, p_volta boolean) returns text
language sql immutable set search_path = ''
as $$
  select case
    when p_estoque >= 5 then 'disponivel'
    when p_estoque between 1 and 4 then 'ultimas'
    when p_volta then 'volta_em_breve'
    else 'esgotado'
  end;
$$;

create function public.quantidade_publica(p_estoque integer) returns integer
language sql immutable set search_path = ''
as $$
  select case when p_estoque between 1 and 4 then p_estoque end;
$$;

create view public.vitrine_lojas with (security_barrier = true) as
  select id, slug, nome, whatsapp, pedido_minimo_tipo, pedido_minimo_valor,
         informacoes, assistente_ligada
  from public.lojas
  where status = 'aprovada';

create view public.vitrine_categorias with (security_barrier = true) as
  select c.id, c.loja_id, c.nome, c.ordem
  from public.categorias c
  join public.vitrine_lojas l on l.id = c.loja_id;

create view public.vitrine_produtos with (security_barrier = true) as
  select p.id, p.loja_id, p.categoria_id, p.nome, p.descricao, p.preco_centavos,
         p.destaque,
         coalesce(p.publicado_em > now() - interval '14 days', false) as novidade,
         p.ordem
  from public.produtos p
  join public.vitrine_lojas l on l.id = p.loja_id
  where p.status = 'publicado';

create view public.vitrine_cores with (security_barrier = true) as
  select c.id, c.loja_id, c.produto_id, c.nome, c.hex, c.ordem
  from public.cores c
  join public.vitrine_produtos p on p.id = c.produto_id;

create view public.vitrine_fotos with (security_barrier = true) as
  select f.id, f.loja_id, c.produto_id, f.cor_id, f.caminho, f.ordem
  from public.fotos f
  join public.vitrine_cores c on c.id = f.cor_id;

create view public.vitrine_variantes with (security_barrier = true) as
  select v.id, v.loja_id, c.produto_id, v.cor_id, v.tamanho,
         public.status_publico(v.estoque, v.volta_em_breve) as status,
         public.quantidade_publica(v.estoque) as quantidade,
         v.ordem
  from public.variantes v
  join public.vitrine_cores c on c.id = v.cor_id;

-- O Supabase concede tudo por padrão e views simples são atualizáveis:
-- zerar e dar só select.
revoke all on public.vitrine_lojas, public.vitrine_categorias, public.vitrine_produtos,
  public.vitrine_cores, public.vitrine_fotos, public.vitrine_variantes
  from anon, authenticated;
grant select on public.vitrine_lojas, public.vitrine_categorias, public.vitrine_produtos,
  public.vitrine_cores, public.vitrine_fotos, public.vitrine_variantes
  to anon, authenticated;
