-- Promove um usuário já cadastrado (e com e-mail confirmado) a admin da plataforma.
-- Uso (local): psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" -v email=pessoa@exemplo.com -f supabase/scripts/promover-admin.sql
insert into public.admins (user_id) select id from auth.users where email = :'email' on conflict do nothing;
