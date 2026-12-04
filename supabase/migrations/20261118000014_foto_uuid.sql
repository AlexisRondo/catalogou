-- Caminhos de foto/logo no formato uuid 8-4-4-4-12 (antes: 36 caracteres de [0-9a-f-] em qualquer posição).
-- Os caminhos gerados pelo app (crypto.randomUUID) já seguem esse formato.

alter table public.fotos drop constraint fotos_caminho_loja;
alter table public.fotos add constraint fotos_caminho_loja
  check (caminho ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(webp|jpg)$'
         and starts_with(caminho, loja_id::text || '/'));

alter table public.lojas drop constraint lojas_logo_caminho;
alter table public.lojas add constraint lojas_logo_caminho
  check (logo_caminho is null
         or (logo_caminho ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/logo/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(webp|jpg)$'
             and starts_with(logo_caminho, id::text || '/logo/')));
