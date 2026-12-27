-- AI izahlarının yaddaşı. Yalnız server oxuyur və yazır.
create table public.ai_cache (
  key text primary key,
  response jsonb not null,
  created_at timestamptz not null default now()
);
alter table public.ai_cache enable row level security;
revoke all on public.ai_cache from anon, authenticated;
grant select, insert on public.ai_cache to service_role;
