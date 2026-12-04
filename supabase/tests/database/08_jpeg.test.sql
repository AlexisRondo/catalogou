begin;
select plan(1);

select is(
  (select allowed_mime_types from storage.buckets where id = 'fotos'),
  array['image/webp', 'image/jpeg'],
  'bucket fotos aceita WebP e JPEG');

select * from finish();
rollback;
