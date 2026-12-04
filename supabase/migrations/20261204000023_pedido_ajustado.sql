-- O painel só oferece "Avisar ajuste" depois de um ajuste salvo: o pedido guarda quando isso aconteceu.
-- Sem política nova: pedidos já tem RLS por dono e a coluna só é escrita por alterar_item_pedido.

alter table public.pedidos add column ajustado_em timestamptz;

create or replace view public.pedidos_painel with (security_invoker = true) as
select p.id, p.loja_id, p.numero,
       case when p.status = 'pendente' and p.expira_em < now() then 'expirado' else p.status end as situacao,
       p.cliente_nome, p.cliente_whatsapp, p.cidade, p.uf, p.observacao,
       p.criado_em, p.expira_em, p.confirmado_em, p.cancelado_em,
       coalesce(i.pecas, 0)::integer as pecas,
       coalesce(i.total_centavos, 0)::bigint as total_centavos,
       p.ajustado_em
  from public.pedidos p
  left join lateral (
    select sum(pi.quantidade) as pecas, sum(pi.quantidade::bigint * pi.preco_centavos) as total_centavos
      from public.pedido_itens pi
     where pi.pedido_id = p.id
  ) i on true;

-- Igual à versão anterior, mais a marca de ajuste.
create or replace function public.alterar_item_pedido(p_item_id uuid, p_quantidade integer) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_pedido public.pedidos;
  v_linhas integer;
begin
  if not public.eh_dono((select loja_id from public.pedido_itens where id = p_item_id)) then
    return '{"ok":false,"motivo":"nao_encontrado"}'::jsonb;
  end if;

  select * into v_pedido from public.pedidos
   where id = (select pedido_id from public.pedido_itens where id = p_item_id)
   for update;
  if not found then -- o item sumiu entre a checagem e a trava
    return '{"ok":false,"motivo":"nao_encontrado"}'::jsonb;
  end if;
  if v_pedido.status <> 'pendente' or v_pedido.expira_em < now() then
    return '{"ok":false,"motivo":"estado"}'::jsonb;
  end if;
  if p_quantidade is null or p_quantidade not between 0 and 999 then
    return '{"ok":false,"motivo":"invalido"}'::jsonb;
  end if;
  if p_quantidade = 0 and (select count(*) from public.pedido_itens where pedido_id = v_pedido.id) = 1 then
    return '{"ok":false,"motivo":"ultimo_item"}'::jsonb;
  end if;

  -- Salvar a mesma quantidade não é ajuste.
  update public.pedidos set ajustado_em = now()
   where id = v_pedido.id
     and exists (select 1 from public.pedido_itens where id = p_item_id and quantidade <> p_quantidade);

  if p_quantidade = 0 then
    delete from public.pedido_itens where id = p_item_id;
  else
    update public.pedido_itens set quantidade = p_quantidade where id = p_item_id;
  end if;
  get diagnostics v_linhas = row_count;
  if v_linhas = 0 then -- apagado por outra aba antes da trava do pedido
    return '{"ok":false,"motivo":"nao_encontrado"}'::jsonb;
  end if;
  return '{"ok":true}'::jsonb;
end;
$$;
