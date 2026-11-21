alter table public.notifications
  add column if not exists processing_until timestamptz;

create index if not exists notifications_pending_delivery_idx
  on public.notifications (processing_until)
  where delivered_at is null;
