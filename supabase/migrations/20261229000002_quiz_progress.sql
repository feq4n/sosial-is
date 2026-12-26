-- Test statistikası və interval təkrarı. Yazma yalnız RPC ilə.
create table public.quiz_progress (
  user_id uuid not null references auth.users(id) on delete cascade,
  bank_id uuid not null references public.quiz_banks(id) on delete cascade,
  question_id text not null,
  box int not null default 0,
  due_at timestamptz not null,
  correct_count int not null default 0,
  wrong_count int not null default 0,
  answered_at timestamptz not null,
  primary key (user_id, bank_id, question_id)
);
create table public.quiz_events (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade
);
alter table public.quiz_progress enable row level security;
alter table public.quiz_events enable row level security;
revoke all on public.quiz_progress, public.quiz_events from anon, authenticated;
grant select on public.quiz_progress to authenticated;
create policy quiz_progress_own on public.quiz_progress for select to authenticated using (user_id = auth.uid());

create or replace function public.quiz_sync(p_bank uuid, p_events jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare e jsonb; uid uuid := auth.uid(); ok boolean; at timestamptz; n int;
begin
  if uid is null then raise exception 'not authenticated'; end if;
  if jsonb_typeof(p_events) <> 'array' or jsonb_array_length(p_events) > 500 then raise exception 'invalid events'; end if;
  for e in select value from jsonb_array_elements(p_events) loop
    if not exists (select 1 from public.quiz_banks b, jsonb_array_elements(b.questions) q
                   where b.id = p_bank and q->>'id' = e->>'q') then continue; end if;
    insert into public.quiz_events values ((e->>'id')::uuid, uid) on conflict do nothing;
    get diagnostics n = row_count;
    if n = 0 then continue; end if;
    ok := (e->>'ok')::boolean;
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
revoke all on function public.quiz_sync(uuid, jsonb) from public, anon;
grant execute on function public.quiz_sync(uuid, jsonb) to authenticated;
