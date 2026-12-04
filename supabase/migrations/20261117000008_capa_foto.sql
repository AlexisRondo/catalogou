-- "Tornar capa": reordenar fotos de uma cor sem violar unique (cor_id, ordem) no meio da operação.
-- A restrição passa a ser adiável; a função (security invoker: vale a RLS da dona) a adia só dentro da própria transação.
alter table public.fotos drop constraint fotos_cor_id_ordem_key;
alter table public.fotos add constraint fotos_cor_id_ordem_key unique (cor_id, ordem) deferrable initially immediate;

create function public.fotos_tornar_capa(p_foto uuid) returns void
language plpgsql security invoker set search_path = ''
as $$
declare
  v_cor uuid;
  v_ordem smallint;
begin
  select cor_id, ordem into v_cor, v_ordem from public.fotos where id = p_foto;
  if not found then
    raise exception 'foto não encontrada' using errcode = 'P0002';
  end if;
  set constraints public.fotos_cor_id_ordem_key deferred;
  update public.fotos
     set ordem = case when id = p_foto then 0 else ordem + 1 end
   where cor_id = v_cor and (id = p_foto or ordem < v_ordem);
end;
$$;

revoke execute on function public.fotos_tornar_capa(uuid) from public, anon;
grant execute on function public.fotos_tornar_capa(uuid) to authenticated;
