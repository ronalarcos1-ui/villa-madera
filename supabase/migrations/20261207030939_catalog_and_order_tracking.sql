alter table public.products
  add column materials text,
  add column stock_quantity integer check (stock_quantity >= 0);

create table public.order_tracking (
  id uuid primary key,
  customer text not null check (char_length(btrim(customer)) between 1 and 140),
  contact text check (char_length(contact) <= 140),
  details text not null check (char_length(btrim(details)) between 1 and 3000),
  status text not null default 'quote'
    check (status in ('quote', 'confirmed', 'production', 'delivered', 'cancelled')),
  total numeric(14, 2) check (total between 0 and 999999999999.99),
  paid numeric(14, 2) not null default 0 check (paid between 0 and 999999999999.99),
  created_at timestamptz not null default now(),
  check (total is null or paid <= total)
);

alter table public.order_tracking enable row level security;
revoke all on public.order_tracking from public, anon, authenticated;
grant select, insert, update on public.order_tracking to authenticated;

create policy "Villa Madera admins manage order tracking"
on public.order_tracking for all to authenticated
using (exists (select 1 from public.vm_admins where user_id = (select auth.uid())))
with check (exists (select 1 from public.vm_admins where user_id = (select auth.uid())));

create index order_tracking_created_id_idx on public.order_tracking (created_at desc, id desc);
