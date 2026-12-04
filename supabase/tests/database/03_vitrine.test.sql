begin;
create extension if not exists pgtap with schema extensions;
select plan(30);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a3', 'a3@teste.com'),
  ('00000000-0000-0000-0000-0000000000b3', 'b3@teste.com'),
  ('00000000-0000-0000-0000-0000000000c3', 'c3@teste.com');

-- Setup como postgres: X aprovada, Y pendente, Z aprovada e depois suspensa
insert into public.lojas (id, dono_id, nome, slug, whatsapp, status) values
  ('10000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000a3', 'Loja X', 'loja-x3', '5511988887777', 'aprovada'),
  ('10000000-0000-0000-0000-0000000000b3', '00000000-0000-0000-0000-0000000000b3', 'Loja Y', 'loja-y3', '5511988887777', 'pendente'),
  ('10000000-0000-0000-0000-0000000000c3', '00000000-0000-0000-0000-0000000000c3', 'Loja Z', 'loja-z3', '5511988887777', 'aprovada');

insert into public.categorias (id, loja_id, nome) values
  ('20000000-0000-0000-0000-0000000000a3', '10000000-0000-0000-0000-0000000000a3', 'Vestidos X'),
  ('20000000-0000-0000-0000-0000000000b3', '10000000-0000-0000-0000-0000000000b3', 'Vestidos Y'),
  ('20000000-0000-0000-0000-0000000000c3', '10000000-0000-0000-0000-0000000000c3', 'Vestidos Z');

insert into public.produtos (id, loja_id, categoria_id, nome, preco_centavos, status, publicado_em) values
  ('30000000-0000-0000-0000-0000000000a3', '10000000-0000-0000-0000-0000000000a3', '20000000-0000-0000-0000-0000000000a3', 'Vestido X', 10000, 'publicado', now() - interval '15 days'),
  ('30000000-0000-0000-0000-0000000000a4', '10000000-0000-0000-0000-0000000000a3', '20000000-0000-0000-0000-0000000000a3', 'Rascunho X', 10000, 'rascunho', null),
  ('30000000-0000-0000-0000-0000000000a5', '10000000-0000-0000-0000-0000000000a3', '20000000-0000-0000-0000-0000000000a3', 'Novo X', 10000, 'publicado', now() - interval '13 days'),
  ('30000000-0000-0000-0000-0000000000b3', '10000000-0000-0000-0000-0000000000b3', '20000000-0000-0000-0000-0000000000b3', 'Vestido Y', 10000, 'publicado', now()),
  ('30000000-0000-0000-0000-0000000000c3', '10000000-0000-0000-0000-0000000000c3', '20000000-0000-0000-0000-0000000000c3', 'Vestido Z', 10000, 'publicado', now());

insert into public.cores (id, loja_id, produto_id, nome, hex) values
  ('40000000-0000-0000-0000-0000000000a3', '10000000-0000-0000-0000-0000000000a3', '30000000-0000-0000-0000-0000000000a3', 'Preto', '#000000'),
  ('40000000-0000-0000-0000-0000000000a4', '10000000-0000-0000-0000-0000000000a3', '30000000-0000-0000-0000-0000000000a4', 'Rascunho', '#111111'),
  ('40000000-0000-0000-0000-0000000000b3', '10000000-0000-0000-0000-0000000000b3', '30000000-0000-0000-0000-0000000000b3', 'Azul Y', '#0000ff'),
  ('40000000-0000-0000-0000-0000000000c3', '10000000-0000-0000-0000-0000000000c3', '30000000-0000-0000-0000-0000000000c3', 'Verde Z', '#00ff00');

insert into public.fotos (id, loja_id, cor_id, caminho, ordem) values
  ('60000000-0000-0000-0000-0000000000a3', '10000000-0000-0000-0000-0000000000a3', '40000000-0000-0000-0000-0000000000a3', '10000000-0000-0000-0000-0000000000a3/30000000-0000-0000-0000-0000000000a3/40000000-0000-0000-0000-0000000000a3/70000000-0000-0000-0000-0000000000a3.jpg', 0),
  ('60000000-0000-0000-0000-0000000000a4', '10000000-0000-0000-0000-0000000000a3', '40000000-0000-0000-0000-0000000000a4', '10000000-0000-0000-0000-0000000000a3/30000000-0000-0000-0000-0000000000a4/40000000-0000-0000-0000-0000000000a4/70000001-0000-0000-0000-0000000000a3.jpg', 0),
  ('60000000-0000-0000-0000-0000000000b3', '10000000-0000-0000-0000-0000000000b3', '40000000-0000-0000-0000-0000000000b3', '10000000-0000-0000-0000-0000000000b3/30000000-0000-0000-0000-0000000000b3/40000000-0000-0000-0000-0000000000b3/70000000-0000-0000-0000-0000000000b3.jpg', 0),
  ('60000000-0000-0000-0000-0000000000c3', '10000000-0000-0000-0000-0000000000c3', '40000000-0000-0000-0000-0000000000c3', '10000000-0000-0000-0000-0000000000c3/30000000-0000-0000-0000-0000000000c3/40000000-0000-0000-0000-0000000000c3/70000000-0000-0000-0000-0000000000c3.jpg', 0);

insert into public.variantes (loja_id, cor_id, tamanho, estoque, volta_em_breve, ordem) values
  ('10000000-0000-0000-0000-0000000000a3', '40000000-0000-0000-0000-0000000000a3', 'P',  0,  false, 1),
  ('10000000-0000-0000-0000-0000000000a3', '40000000-0000-0000-0000-0000000000a3', 'M',  0,  true,  2),
  ('10000000-0000-0000-0000-0000000000a3', '40000000-0000-0000-0000-0000000000a3', 'G',  3,  false, 3),
  ('10000000-0000-0000-0000-0000000000a3', '40000000-0000-0000-0000-0000000000a3', 'GG', 4,  false, 4),
  ('10000000-0000-0000-0000-0000000000a3', '40000000-0000-0000-0000-0000000000a3', 'XG', 5,  false, 5),
  ('10000000-0000-0000-0000-0000000000a3', '40000000-0000-0000-0000-0000000000a3', 'U',  37, false, 6),
  ('10000000-0000-0000-0000-0000000000a3', '40000000-0000-0000-0000-0000000000a4', 'M',  2,  false, 1),
  ('10000000-0000-0000-0000-0000000000b3', '40000000-0000-0000-0000-0000000000b3', 'M',  9,  false, 1),
  ('10000000-0000-0000-0000-0000000000c3', '40000000-0000-0000-0000-0000000000c3', 'M',  9,  false, 1);

-- Z é suspensa depois de publicar
update public.lojas set status = 'suspensa' where id = '10000000-0000-0000-0000-0000000000c3';

set local role anon;

-- status_publico
select is(public.status_publico(37, false), 'disponivel', '37 -> disponivel');
select is(public.status_publico(5, false), 'disponivel', '5 -> disponivel');
select is(public.status_publico(4, false), 'ultimas', '4 -> ultimas');
select is(public.status_publico(1, false), 'ultimas', '1 -> ultimas');
select is(public.status_publico(0, false), 'esgotado', '0 -> esgotado');
select is(public.status_publico(0, true), 'volta_em_breve', '0 + volta -> volta_em_breve');

-- quantidades e colunas
select results_eq(
  $$select quantidade from public.vitrine_variantes where cor_id = '40000000-0000-0000-0000-0000000000a3' order by ordem$$,
  $$values (null::integer), (null), (3), (4), (null), (null)$$,
  'quantidade só aparece de 1 a 4');
select results_eq(
  $$select tamanho, status, quantidade from public.vitrine_variantes where cor_id = '40000000-0000-0000-0000-0000000000a3' order by ordem$$,
  $$values ('P', 'esgotado', null::integer), ('M', 'volta_em_breve', null), ('G', 'ultimas', 3), ('GG', 'ultimas', 4), ('XG', 'disponivel', null), ('U', 'disponivel', null)$$,
  'status e quantidade corretos em vitrine_variantes');
select has_column('public', 'vitrine_lojas', 'logo_caminho', 'vitrine_lojas expõe logo_caminho');
select has_column('public', 'vitrine_cores', 'loja_id', 'vitrine_cores tem loja_id');
select has_column('public', 'vitrine_fotos', 'loja_id', 'vitrine_fotos tem loja_id');
select has_column('public', 'vitrine_fotos', 'produto_id', 'vitrine_fotos tem produto_id');
select has_column('public', 'vitrine_variantes', 'loja_id', 'vitrine_variantes tem loja_id');
select has_column('public', 'vitrine_variantes', 'produto_id', 'vitrine_variantes tem produto_id');
select hasnt_column('public', 'vitrine_variantes', 'estoque', 'vitrine_variantes não tem estoque');
select hasnt_column('public', 'vitrine_variantes', 'volta_em_breve', 'vitrine_variantes não tem volta_em_breve');

-- visibilidade
select is_empty($$select * from public.vitrine_lojas where slug = 'loja-y3'$$, 'loja pendente invisível');
select is_empty($$select * from public.vitrine_produtos where loja_id = '10000000-0000-0000-0000-0000000000b3'$$, 'produtos de loja pendente invisíveis');
select is_empty($$select * from public.vitrine_produtos where id = '30000000-0000-0000-0000-0000000000a4'$$, 'rascunho invisível');
select is_empty($$select * from public.vitrine_produtos where loja_id = '10000000-0000-0000-0000-0000000000c3'$$, 'produtos de loja suspensa invisíveis');
select is_empty(
  $$select 1 from public.vitrine_cores where produto_id in ('30000000-0000-0000-0000-0000000000a4','30000000-0000-0000-0000-0000000000b3','30000000-0000-0000-0000-0000000000c3')
    union all select 1 from public.vitrine_fotos where id in ('60000000-0000-0000-0000-0000000000a4','60000000-0000-0000-0000-0000000000b3','60000000-0000-0000-0000-0000000000c3')
    union all select 1 from public.vitrine_variantes where cor_id in ('40000000-0000-0000-0000-0000000000a4','40000000-0000-0000-0000-0000000000b3','40000000-0000-0000-0000-0000000000c3')$$,
  'cores, fotos e variantes de rascunho/pendente/suspensa invisíveis');

-- acesso direto às tabelas bloqueado
select throws_ok($$select estoque from public.variantes$$, '42501', null, 'anon não lê variantes');
select throws_ok($$select * from public.lojas$$, '42501', null, 'anon não lê lojas');
select throws_ok($$select * from public.produtos$$, '42501', null, 'anon não lê produtos');

-- views são somente leitura
select throws_ok($$update public.vitrine_lojas set nome = 'x'$$, '42501', null, 'anon não atualiza vitrine_lojas');
select throws_ok($$insert into public.vitrine_lojas (id, slug, nome, whatsapp) values (gen_random_uuid(), 'invasao', 'x', '5511988887777')$$, '42501', null, 'anon não insere em vitrine_lojas');

-- security_barrier: filtro da anon não pode vazar linhas ocultas por erro de cast
set local enable_nestloop = off;
set local enable_mergejoin = off;
select is_empty($$select * from public.vitrine_produtos where (case when nome = 'Vestido Y' then 1 / (length(nome) - 9) else 0 end) = 1$$, 'sem vazamento por erro em vitrine_produtos');
select is_empty($$select * from public.vitrine_categorias where (case when nome = 'Vestidos Y' then 1 / (length(nome) - 10) else 0 end) = 1$$, 'sem vazamento por erro em vitrine_categorias');
select is_empty($$select * from public.vitrine_variantes where (case when cor_id = '40000000-0000-0000-0000-0000000000b3' then 1 / (ordem - 1) else 0 end) = 1$$, 'sem vazamento por erro em vitrine_variantes');
set local enable_nestloop = on;
set local enable_mergejoin = on;

-- novidade
select results_eq(
  $$select id, novidade from public.vitrine_produtos where loja_id = '10000000-0000-0000-0000-0000000000a3' order by nome$$,
  $$values ('30000000-0000-0000-0000-0000000000a5'::uuid, true), ('30000000-0000-0000-0000-0000000000a3'::uuid, false)$$,
  'novidade: 13 dias sim, 15 dias não');

select * from finish();
rollback;
