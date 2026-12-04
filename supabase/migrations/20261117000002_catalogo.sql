-- Catálogo: categorias, produtos, cores, fotos e variantes (com estoque).
-- Toda tabela tem loja_id e unique (id, loja_id): as FKs compostas impedem
-- que uma linha aponte para o pai de outra loja.

create table public.categorias (
  id uuid primary key default gen_random_uuid(),
  loja_id uuid not null references public.lojas on delete cascade,
  nome text not null check (length(trim(nome)) between 1 and 40),
  ordem integer not null default 0,
  unique (id, loja_id)
);

create table public.produtos (
  id uuid primary key default gen_random_uuid(),
  loja_id uuid not null references public.lojas on delete cascade,
  categoria_id uuid not null,
  nome text not null check (length(trim(nome)) between 2 and 80),
  descricao text not null default '' check (length(descricao) <= 1000),
  preco_centavos integer not null check (preco_centavos > 0),
  status text not null default 'rascunho' check (status in ('rascunho', 'publicado')),
  destaque boolean not null default false,
  ordem integer not null default 0,
  publicado_em timestamptz,
  criado_em timestamptz not null default now(),
  unique (id, loja_id),
  foreign key (categoria_id, loja_id) references public.categorias (id, loja_id)
);

create table public.cores (
  id uuid primary key default gen_random_uuid(),
  loja_id uuid not null references public.lojas on delete cascade,
  produto_id uuid not null,
  nome text not null check (length(trim(nome)) between 1 and 30),
  hex text not null check (hex ~ '^#[0-9a-f]{6}$'),
  ordem integer not null default 0,
  unique (id, loja_id),
  foreign key (produto_id, loja_id) references public.produtos (id, loja_id) on delete cascade
);

create table public.fotos (
  id uuid primary key default gen_random_uuid(),
  loja_id uuid not null references public.lojas on delete cascade,
  cor_id uuid not null,
  caminho text not null,
  ordem smallint not null check (ordem between 0 and 4),
  unique (id, loja_id),
  unique (cor_id, ordem), -- garante o máximo de 5 fotos por cor
  foreign key (cor_id, loja_id) references public.cores (id, loja_id) on delete cascade
);

create table public.variantes (
  id uuid primary key default gen_random_uuid(),
  loja_id uuid not null references public.lojas on delete cascade,
  cor_id uuid not null,
  tamanho text not null check (length(trim(tamanho)) between 1 and 10),
  estoque integer not null default 0 check (estoque >= 0),
  volta_em_breve boolean not null default false,
  ordem integer not null default 0,
  unique (id, loja_id),
  unique (cor_id, tamanho),
  foreign key (cor_id, loja_id) references public.cores (id, loja_id) on delete cascade
);

-- Triggers
create function public.variantes_zerar_volta_em_breve() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.estoque > 0 then
    new.volta_em_breve := false;
  end if;
  return new;
end;
$$;

create trigger variantes_zerar_volta_em_breve
  before insert or update on public.variantes
  for each row execute function public.variantes_zerar_volta_em_breve();

create function public.produtos_definir_publicado_em() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.status = 'publicado' and new.publicado_em is null then
    new.publicado_em := now();
  end if;
  return new;
end;
$$;

create trigger produtos_definir_publicado_em
  before insert or update on public.produtos
  for each row execute function public.produtos_definir_publicado_em();

revoke execute on function public.variantes_zerar_volta_em_breve() from public, anon;
revoke execute on function public.produtos_definir_publicado_em() from public, anon;

-- RLS, grants e políticas (o Supabase concede tudo por padrão: zerar primeiro)
alter table public.categorias enable row level security;
alter table public.produtos enable row level security;
alter table public.cores enable row level security;
alter table public.fotos enable row level security;
alter table public.variantes enable row level security;

revoke all on public.categorias from anon, authenticated;
revoke all on public.produtos from anon, authenticated;
revoke all on public.cores from anon, authenticated;
revoke all on public.fotos from anon, authenticated;
revoke all on public.variantes from anon, authenticated;

grant select, insert, update, delete on public.categorias to authenticated;
grant select, insert, update, delete on public.produtos to authenticated;
grant select, insert, update, delete on public.cores to authenticated;
grant select, insert, update, delete on public.fotos to authenticated;
grant select, insert, update, delete on public.variantes to authenticated;

-- eh_dono depende da linha, então não cabe o wrapper (select ...) de initPlan.
create policy categorias_dono on public.categorias for all to authenticated
  using (public.eh_dono(loja_id)) with check (public.eh_dono(loja_id));
create policy produtos_dono on public.produtos for all to authenticated
  using (public.eh_dono(loja_id)) with check (public.eh_dono(loja_id));
create policy cores_dono on public.cores for all to authenticated
  using (public.eh_dono(loja_id)) with check (public.eh_dono(loja_id));
create policy fotos_dono on public.fotos for all to authenticated
  using (public.eh_dono(loja_id)) with check (public.eh_dono(loja_id));
create policy variantes_dono on public.variantes for all to authenticated
  using (public.eh_dono(loja_id)) with check (public.eh_dono(loja_id));
