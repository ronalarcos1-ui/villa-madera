create table public.product_plan_models (
  product_id uuid primary key references public.products(id) on delete cascade,
  model jsonb not null check (jsonb_typeof(model) = 'object')
);
alter table public.product_plan_models enable row level security;
revoke all on public.product_plan_models from public, anon, authenticated;
grant select, insert, update on public.product_plan_models to authenticated;
create policy "Villa Madera admins manage product plan models"
on public.product_plan_models for all to authenticated
using (exists (select 1 from public.vm_admins where user_id = (select auth.uid())))
with check (exists (select 1 from public.vm_admins where user_id = (select auth.uid())));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('villa-ficha-plans', 'villa-ficha-plans', false, 20971520,
  array['application/pdf', 'image/jpeg', 'image/png', 'image/webp']);

create policy "Villa Madera admins read product plans"
on storage.objects for select to authenticated
using (bucket_id = 'villa-ficha-plans'
  and exists (select 1 from public.vm_admins where user_id = (select auth.uid()))
  and exists (select 1 from public.products p where p.id::text = (storage.foldername(name))[1]));

create policy "Villa Madera admins upload product plans"
on storage.objects for insert to authenticated
with check (bucket_id = 'villa-ficha-plans'
  and exists (select 1 from public.vm_admins where user_id = (select auth.uid()))
  and exists (select 1 from public.products p where p.id::text = (storage.foldername(name))[1]));

create policy "Villa Madera admins retry product plan uploads"
on storage.objects for update to authenticated
using (bucket_id = 'villa-ficha-plans'
  and exists (select 1 from public.vm_admins where user_id = (select auth.uid()))
  and exists (select 1 from public.products p where p.id::text = (storage.foldername(name))[1]))
with check (bucket_id = 'villa-ficha-plans'
  and exists (select 1 from public.vm_admins where user_id = (select auth.uid()))
  and exists (select 1 from public.products p where p.id::text = (storage.foldername(name))[1]));
