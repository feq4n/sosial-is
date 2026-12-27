create table public.ai_provider_stats (
  id text primary key,
  day date not null default (now() at time zone 'Asia/Baku')::date,
  ok_today int not null default 0,
  errors_today int not null default 0,
  last_ok_at timestamptz,
  last_error_at timestamptz,
  last_status int,
  cooling_until timestamptz,
  model text not null default '',
  remaining_requests int,
  remaining_tokens int
);
alter table public.ai_provider_stats enable row level security;
revoke all on public.ai_provider_stats from anon, authenticated;
grant select on public.ai_provider_stats to service_role;

create function public.ai_provider_mark(p_id text, p_ok boolean, p_status int, p_model text, p_cool int, p_requests int, p_tokens int)
returns void language plpgsql security definer set search_path = '' as $$
declare today date := (now() at time zone 'Asia/Baku')::date;
begin
  insert into public.ai_provider_stats as s (id, day, ok_today, errors_today, last_ok_at, last_error_at, last_status, cooling_until, model, remaining_requests, remaining_tokens)
  values (p_id, today, p_ok::int, (not p_ok)::int, case when p_ok then now() end, case when not p_ok then now() end, p_status,
          case when p_cool > 0 then now() + make_interval(secs => p_cool) end, left(p_model, 100), p_requests, p_tokens)
  on conflict (id) do update set
    day = today,
    ok_today = case when s.day = today then s.ok_today else 0 end + p_ok::int,
    errors_today = case when s.day = today then s.errors_today else 0 end + (not p_ok)::int,
    last_ok_at = coalesce(excluded.last_ok_at, s.last_ok_at),
    last_error_at = coalesce(excluded.last_error_at, s.last_error_at),
    last_status = excluded.last_status,
    cooling_until = excluded.cooling_until,
    model = coalesce(nullif(excluded.model, ''), s.model),
    remaining_requests = excluded.remaining_requests,
    remaining_tokens = excluded.remaining_tokens;
end $$;
revoke all on function public.ai_provider_mark(text,boolean,int,text,int,int,int) from public, anon, authenticated;
grant execute on function public.ai_provider_mark(text,boolean,int,text,int,int,int) to service_role;

create function public.ai_provider_status() returns setof public.ai_provider_stats
language plpgsql security definer set search_path = '' as $$
begin
  if not coalesce(public.is_super_admin_id(auth.uid()), false) then raise exception 'forbidden'; end if;
  return query select * from public.ai_provider_stats;
end $$;

create function public.ai_provider_toggle(p_id uuid, p_enabled boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not coalesce(public.is_super_admin_id(auth.uid()), false) then raise exception 'forbidden'; end if;
  update public.ai_providers set enabled = p_enabled where id = p_id;
end $$;

create function public.ai_provider_reset(p_id text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not coalesce(public.is_super_admin_id(auth.uid()), false) then raise exception 'forbidden'; end if;
  update public.ai_provider_stats set cooling_until = null, last_status = null where id = p_id;
end $$;
revoke all on function public.ai_provider_status(), public.ai_provider_toggle(uuid, boolean), public.ai_provider_reset(text) from public, anon;
grant execute on function public.ai_provider_status(), public.ai_provider_toggle(uuid, boolean), public.ai_provider_reset(text) to authenticated;
