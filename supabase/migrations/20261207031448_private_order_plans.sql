insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('villa-order-plans', 'villa-order-plans', false, 20971520,
  array['application/pdf', 'image/jpeg', 'image/png', 'image/webp']);

create policy "Villa Madera admins read order plans"
on storage.objects for select to authenticated
using (bucket_id = 'villa-order-plans'
  and exists (
    select 1 from public.order_tracking as tracked
    where tracked.id::text = (storage.foldername(name))[1]
  )
  and exists (
    select 1 from public.vm_admins where user_id = (select auth.uid())
  ));

create policy "Villa Madera admins upload order plans"
on storage.objects for insert to authenticated
with check (bucket_id = 'villa-order-plans'
  and exists (
    select 1 from public.order_tracking as tracked
    where tracked.id::text = (storage.foldername(name))[1]
  )
  and exists (
    select 1 from public.vm_admins where user_id = (select auth.uid())
  ));

create policy "Villa Madera admins retry order plan uploads"
on storage.objects for update to authenticated
using (bucket_id = 'villa-order-plans'
  and exists (
    select 1 from public.order_tracking as tracked
    where tracked.id::text = (storage.foldername(name))[1]
  )
  and exists (
    select 1 from public.vm_admins where user_id = (select auth.uid())
  ))
with check (bucket_id = 'villa-order-plans'
  and exists (
    select 1 from public.order_tracking as tracked
    where tracked.id::text = (storage.foldername(name))[1]
  )
  and exists (
    select 1 from public.vm_admins where user_id = (select auth.uid())
  ));
