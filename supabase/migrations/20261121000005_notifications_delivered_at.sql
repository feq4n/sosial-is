alter table public.notifications
  add column if not exists delivered_at timestamptz;

update public.notifications set delivered_at = created_at where delivered_at is null;
