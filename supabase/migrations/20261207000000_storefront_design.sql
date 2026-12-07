alter table public.settings
  add column if not exists design jsonb not null default '{}'::jsonb;
