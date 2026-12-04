-- Problemas leves da revisão de código.

-- Apagar a conta de uma lojista não pode apagar a loja e os pedidos dela: o banco recusa enquanto a loja existir.
alter table public.lojas drop constraint lojas_dono_id_fkey;
alter table public.lojas add constraint lojas_dono_id_fkey
  foreign key (dono_id) references auth.users on delete restrict;

-- Sem uso desde a Fase 13B: o painel lê o estoque direto das tabelas.
drop function public.estoque_do_painel(text, integer);

-- Assistente: igual à da Fase 10, com teto por conexão dentro do limite diário da loja.
alter table privado.ia_eventos add column loja_id uuid references public.lojas on delete cascade; -- vazio nas recusas e nos eventos antigos
create index idx_ia_eventos_loja on privado.ia_eventos (loja_id);
create or replace function public.ia_iniciar_mensagem(p_segredo text, p_loja_id uuid, p_conversa_id uuid, p_origem text)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_limite integer;
  v_conversa record;
  v_uso integer;
begin
  if not privado.ia_segredo_valido(p_segredo) then
    raise exception 'nao_autorizado' using errcode = '42501';
  end if;

  -- limpeza preguiçosa
  delete from privado.ia_conversas where criado_em < now() - interval '24 hours';
  delete from privado.ia_eventos where criado_em < now() - interval '24 hours';
  delete from privado.ia_bloqueios where ate <= now();

  select limite_ia_dia into v_limite
    from public.lojas where id = p_loja_id and status = 'aprovada' and assistente_ligada;
  if not found then
    return '{"ok":false,"motivo":"loja"}'::jsonb;
  end if;

  if exists (select 1 from privado.ia_bloqueios where origem = p_origem and ate > now()) then
    return '{"ok":false,"motivo":"bloqueado"}'::jsonb;
  end if;

  if (select count(*) from privado.ia_eventos
       where origem = p_origem and tipo = 'mensagem' and criado_em > now() - interval '1 hour') >= 120 then
    return '{"ok":false,"motivo":"limite_ip"}'::jsonb;
  end if;

  insert into privado.ia_conversas (id, loja_id) values (p_conversa_id, p_loja_id)
    on conflict (id) do nothing;
  select * into v_conversa from privado.ia_conversas where id = p_conversa_id for update;
  if v_conversa.loja_id <> p_loja_id then
    return '{"ok":false,"motivo":"invalido"}'::jsonb;
  end if;

  -- limite 0 = não liberada (não deixa nem a linha do dia nascer)
  if v_limite <= 0 then
    return '{"ok":false,"motivo":"limite_loja"}'::jsonb;
  end if;
  -- uma conexão sozinha gasta no máximo metade do limite do dia (o resto fica para as outras clientes)
  if (select count(*) from privado.ia_eventos
       where origem = p_origem and tipo = 'mensagem' and loja_id = p_loja_id
         and criado_em >= date_trunc('day', now(), 'America/Sao_Paulo')) >= greatest(1, v_limite / 2) then
    return '{"ok":false,"motivo":"limite_loja"}'::jsonb;
  end if;
  insert into public.ia_uso_diario as u (loja_id, dia, mensagens)
  values (p_loja_id, (now() at time zone 'America/Sao_Paulo')::date, 1)
  on conflict (loja_id, dia) do update set mensagens = u.mensagens + 1
    where u.mensagens < v_limite
  returning u.mensagens into v_uso;
  if v_uso is null then
    return '{"ok":false,"motivo":"limite_loja"}'::jsonb;
  end if;

  insert into privado.ia_eventos (origem, tipo, loja_id) values (p_origem, 'mensagem', p_loja_id);
  update privado.ia_conversas set total = total + 1, atualizado_em = now() where id = p_conversa_id;

  return jsonb_build_object('ok', true, 'mensagens', v_conversa.mensagens);
end;
$$;
revoke execute on function public.ia_iniciar_mensagem(text, uuid, uuid, text) from public, authenticated;
grant execute on function public.ia_iniciar_mensagem(text, uuid, uuid, text) to anon;
