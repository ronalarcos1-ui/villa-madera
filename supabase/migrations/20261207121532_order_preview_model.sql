alter table public.order_tracking
  add column preview_model jsonb
  check (preview_model is null or jsonb_typeof(preview_model) = 'object');
