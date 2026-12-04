-- Navegadores sem codificação WebP no canvas (ex.: iOS Safari antigo) enviam JPEG comprimido.
update storage.buckets set allowed_mime_types = '{image/webp,image/jpeg}' where id = 'fotos';
