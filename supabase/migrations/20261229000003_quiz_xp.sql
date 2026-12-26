-- XP yalnız serverdə yoxlanmış düz cavaba: hər sual üçün gündə bir dəfə 10 XP.
alter table public.quiz_events
  add column ok boolean,
  add column verified boolean not null default false,
  add column created_at timestamptz not null default now();
create index quiz_events_user on public.quiz_events (user_id);
create table public.quiz_xp (
  user_id uuid not null references auth.users(id) on delete cascade,
  question_id text not null,
  day date not null,
  primary key (user_id, question_id, day)
);
alter table public.quiz_xp enable row level security;
revoke all on public.quiz_xp from anon, authenticated;
create or replace function public.quiz_sync(p_bank uuid, p_events jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare e jsonb; uid uuid := auth.uid(); ok boolean; at timestamptz; n int; qu jsonb; checked boolean;
begin
  if uid is null then raise exception 'not authenticated'; end if;
  if jsonb_typeof(p_events) <> 'array' or jsonb_array_length(p_events) > 500 then raise exception 'invalid events'; end if;
  for e in select value from jsonb_array_elements(p_events) loop
    select q into qu from public.quiz_banks bk, jsonb_array_elements(bk.questions) q
      where bk.id = p_bank and q->>'id' = e->>'q' limit 1;
    if qu is null then continue; end if;
    -- Variant göndərilibsə düzgünlüyü server müəyyən edir
    checked := coalesce(e->>'pick', '') <> '';
    ok := case when checked then coalesce(e->>'pick' = qu->'o'->>((qu->>'c')::int), false)
               else coalesce((e->>'ok')::boolean, false) end;
    insert into public.quiz_events (id, user_id, ok, verified) values ((e->>'id')::uuid, uid, ok, checked) on conflict do nothing;
    get diagnostics n = row_count;
    if n = 0 then continue; end if;
    if ok and checked then
      insert into public.quiz_xp values (uid, e->>'q', (now() at time zone 'Asia/Baku')::date) on conflict do nothing;
    end if;
    at := least(to_timestamp((e->>'at')::bigint / 1000.0), now());
    insert into public.quiz_progress as p values (uid, p_bank, e->>'q', ok::int,
      at + case when ok then interval '1 day' else interval '10 minutes' end, ok::int, (not ok)::int, at)
    on conflict (user_id, bank_id, question_id) do update set
      box = case when ok then p.box + 1 else 0 end,
      due_at = at + case when not ok then interval '10 minutes'
        else (array[interval '1 day', interval '3 days', interval '7 days', interval '14 days'])[least(p.box + 1, 4)] end,
      correct_count = p.correct_count + ok::int,
      wrong_count = p.wrong_count + (not ok)::int,
      answered_at = at
    where at >= p.answered_at;
  end loop;
end $$;
create or replace function public.quiz_me() returns jsonb
language sql stable security definer set search_path = '' as $$
  with days as (
    select distinct (created_at at time zone 'Asia/Baku')::date d from public.quiz_events where user_id = auth.uid() and verified
  ), runs as (select d, d - (row_number() over (order by d))::int g from days)
  select jsonb_build_object(
    'xp', (select count(*) * 10 from public.quiz_xp where user_id = auth.uid()),
    'answered', (select count(*) from public.quiz_events where user_id = auth.uid() and verified),
    'correct', (select count(*) from public.quiz_events where user_id = auth.uid() and verified and ok),
    'best_streak', coalesce((select max(c) from (select count(*) c from runs group by g) r), 0))
$$;
revoke all on function public.quiz_me() from public, anon;
grant execute on function public.quiz_me() to authenticated;
