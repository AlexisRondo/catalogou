-- Fase 6: painel de pedidos da lojista (view e RPCs de confirmar, cancelar, reativar e alterar item).

-- ---------------------------------------------------------------------------
-- View do painel: situação calculada (expirado = pendente vencido), peças e total.
-- security_invoker: a RLS de pedidos e pedido_itens vale; cada lojista só vê a própria loja.
-- ---------------------------------------------------------------------------

create view public.pedidos_painel with (security_invoker = true) as
select p.id, p.loja_id, p.numero,
       case when p.status = 'pendente' and p.expira_em < now() then 'expirado' else p.status end as situacao,
       p.cliente_nome, p.cliente_whatsapp, p.cidade, p.uf, p.observacao,
       p.criado_em, p.expira_em, p.confirmado_em, p.cancelado_em,
       coalesce(i.pecas, 0)::integer as pecas,
       coalesce(i.total_centavos, 0)::bigint as total_centavos
  from public.pedidos p
  left join lateral (
    select sum(pi.quantidade) as pecas, sum(pi.quantidade::bigint * pi.preco_centavos) as total_centavos
      from public.pedido_itens pi
     where pi.pedido_id = p.id
  ) i on true;

revoke all on public.pedidos_painel from anon, authenticated;
grant select on public.pedidos_painel to authenticated;

-- ---------------------------------------------------------------------------
-- RPCs da lojista. Justificativa: fronteira de segurança e regra fixa (estoque só
-- é descontado na confirmação, nunca negativo) — mudanças atômicas no servidor.
-- Ordem de travas: pedido, depois variantes por id (evita deadlock e estoque negativo
-- quando duas confirmações disputam a mesma variante).
-- ---------------------------------------------------------------------------

create function public.confirmar_pedido(p_id uuid) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_pedido public.pedidos;
  v_removidos jsonb;
  v_faltas jsonb;
begin
  if not public.eh_dono((select loja_id from public.pedidos where id = p_id)) then
    return '{"ok":false,"motivo":"nao_encontrado"}'::jsonb;
  end if;

  select * into v_pedido from public.pedidos where id = p_id for update;
  if v_pedido.status <> 'pendente' or v_pedido.expira_em < now() then
    return '{"ok":false,"motivo":"estado"}'::jsonb;
  end if;

  -- Trava as variantes antes de olhar os itens: uma variante apagada depois disso espera o commit.
  perform 1 from public.variantes
   where id in (select variante_id from public.pedido_itens where pedido_id = p_id)
   order by id
   for update;

  select jsonb_agg(id order by ordem) into v_removidos
    from public.pedido_itens where pedido_id = p_id and variante_id is null;
  if v_removidos is not null then
    return jsonb_build_object('ok', false, 'motivo', 'item_removido', 'itens', v_removidos);
  end if;

  select jsonb_agg(jsonb_build_object('item_id', i.id, 'estoque', v.estoque) order by i.ordem) into v_faltas
    from public.pedido_itens i
    join public.variantes v on v.id = i.variante_id
   where i.pedido_id = p_id and v.estoque < i.quantidade;
  if v_faltas is not null then
    return jsonb_build_object('ok', false, 'motivo', 'faltas', 'faltas', v_faltas);
  end if;

  update public.variantes v set estoque = v.estoque - i.quantidade
    from public.pedido_itens i
   where i.pedido_id = p_id and v.id = i.variante_id;

  update public.pedidos set status = 'confirmado', confirmado_em = now() where id = p_id;
  return '{"ok":true}'::jsonb;
end;
$$;

create function public.cancelar_pedido(p_id uuid) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_pedido public.pedidos;
begin
  if not public.eh_dono((select loja_id from public.pedidos where id = p_id)) then
    return '{"ok":false,"motivo":"nao_encontrado"}'::jsonb;
  end if;

  select * into v_pedido from public.pedidos where id = p_id for update;
  if v_pedido.status = 'cancelado' then
    return '{"ok":false,"motivo":"estado"}'::jsonb;
  end if;

  -- Confirmado: devolve as peças às variantes que ainda existem (Q5).
  if v_pedido.status = 'confirmado' then
    perform 1 from public.variantes
     where id in (select variante_id from public.pedido_itens where pedido_id = p_id)
     order by id
     for update;
    update public.variantes v set estoque = v.estoque + i.quantidade
      from public.pedido_itens i
     where i.pedido_id = p_id and v.id = i.variante_id;
  end if;

  update public.pedidos set status = 'cancelado', cancelado_em = now() where id = p_id;
  return jsonb_build_object('ok', true, 'devolveu', v_pedido.status = 'confirmado');
end;
$$;

create function public.reativar_pedido(p_id uuid) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_pedido public.pedidos;
begin
  if not public.eh_dono((select loja_id from public.pedidos where id = p_id)) then
    return '{"ok":false,"motivo":"nao_encontrado"}'::jsonb;
  end if;

  select * into v_pedido from public.pedidos where id = p_id for update;
  -- Só expirado ainda visível no painel (venceu há menos de 36h).
  if v_pedido.status <> 'pendente' or v_pedido.expira_em >= now()
     or v_pedido.expira_em <= now() - interval '36 hours' then
    return '{"ok":false,"motivo":"estado"}'::jsonb;
  end if;

  update public.pedidos set expira_em = now() + interval '36 hours' where id = p_id;
  return '{"ok":true}'::jsonb;
end;
$$;

create function public.alterar_item_pedido(p_item_id uuid, p_quantidade integer) returns jsonb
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

  if p_quantidade = 0 then
    if (select count(*) from public.pedido_itens where pedido_id = v_pedido.id) = 1 then
      return '{"ok":false,"motivo":"ultimo_item"}'::jsonb;
    end if;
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

revoke execute on function public.confirmar_pedido(uuid) from public, anon;
revoke execute on function public.cancelar_pedido(uuid) from public, anon;
revoke execute on function public.reativar_pedido(uuid) from public, anon;
revoke execute on function public.alterar_item_pedido(uuid, integer) from public, anon;
grant execute on function public.confirmar_pedido(uuid) to authenticated;
grant execute on function public.cancelar_pedido(uuid) to authenticated;
grant execute on function public.reativar_pedido(uuid) to authenticated;
grant execute on function public.alterar_item_pedido(uuid, integer) to authenticated;
