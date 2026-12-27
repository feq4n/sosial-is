alter table public.quiz_events
  add column bank_id uuid,
  add column question_id text,
  add column pick text;
create index quiz_events_item on public.quiz_events (bank_id, question_id);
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
    insert into public.quiz_events (id, user_id, ok, verified, bank_id, question_id, pick)
    values ((e->>'id')::uuid, uid, ok, checked, p_bank, e->>'q', case when checked then left(e->>'pick', 2000) end) on conflict do nothing;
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

create or replace function public.quiz_item_analysis(p_bank uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  return (
    with keys as (
      select q->>'id' as qid, q->'o'->>((q->>'c')::int) as answer
      from public.quiz_banks b, jsonb_array_elements(b.questions) q where b.id = p_bank
    ), firsts as (
      select distinct on (e.user_id, e.question_id) e.user_id, e.question_id as qid, e.pick, (e.pick = k.answer)::int as ok
      from public.quiz_events e
      join keys k on k.qid = e.question_id
      join public.profiles p on p.id = e.user_id and p.role = 'student'
      where e.bank_id = p_bank and e.pick is not null
      order by e.user_id, e.question_id, e.created_at, e.id
    ), totals as (
      select user_id, sum(ok) as right_all, count(*) as n_all from firsts group by user_id
    ), ranked as (
      select f.qid, f.ok,
             row_number() over w as pos,
             count(*) over (partition by f.qid) as n
      from firsts f join totals t using (user_id)
      where t.n_all > 1
      window w as (partition by f.qid order by (t.right_all - f.ok)::numeric / (t.n_all - 1), f.user_id)
    ), groups as (
      select qid,
             max(ceil(n * 0.27))::int as size,
             (sum(ok) filter (where pos <= ceil(n * 0.27)))::int as low,
             (sum(ok) filter (where pos > n - ceil(n * 0.27)))::int as high,
             max(n)::int as ranked
      from ranked group by qid
    ), picks as (
      select qid, sum(c)::int as students, jsonb_object_agg(pick, c) as picks
      from (select qid, pick, count(*) as c from firsts group by qid, pick) x group by qid
    )
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', p.qid, 'students', p.students, 'picks', p.picks,
      'ranked', coalesce(g.ranked, 0), 'size', coalesce(g.size, 0), 'low', coalesce(g.low, 0), 'high', coalesce(g.high, 0))), '[]'::jsonb)
    from picks p left join groups g using (qid)
  );
end $$;
revoke all on function public.quiz_item_analysis(uuid) from public, anon;
grant execute on function public.quiz_item_analysis(uuid) to authenticated;
