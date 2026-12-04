-- Fase 5: cor de destaque da loja (paleta fechada do MASTER 2.3; o par de hex vem do código).
alter table public.lojas
  add column cor_destaque text not null default 'caramelo'
  constraint lojas_cor_destaque check (cor_destaque in
    ('caramelo', 'terracota', 'rosa-queimado', 'vinho', 'oliva', 'esmeralda', 'marinho', 'preto'));

grant update (cor_destaque) on public.lojas to authenticated;

-- create or replace (coluna no fim) preserva as views que dependem de vitrine_lojas.
create or replace view public.vitrine_lojas with (security_barrier = true) as
  select id, slug, nome, whatsapp, pedido_minimo_tipo, pedido_minimo_valor,
         informacoes, assistente_ligada, logo_caminho, cor_destaque
  from public.lojas
  where status = 'aprovada';
revoke all on public.vitrine_lojas from anon, authenticated;
grant select on public.vitrine_lojas to anon, authenticated;
