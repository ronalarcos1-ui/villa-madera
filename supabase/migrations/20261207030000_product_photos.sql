insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'villa-product-photos', 'villa-product-photos', true, 5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do nothing;

create policy "Villa Madera admins upload product photos"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'villa-product-photos'
  and exists (
    select 1 from public.vm_admins where user_id = (select auth.uid())
  )
);
