-- Liderlər cədvəli: tək fayl, istənilən qədər işə salmaq olar.
-- Linklə gələn qonaqlar: ad bir dəfə yazılır. Tələbə reytinqinə və XP-sinə toxunmur.
create table if not exists public.quiz_guests (id uuid primary key, name text not null check (char_length(name) between 2 and 40), created_at timestamptz not null default now());
create table if not exists public.quiz_guest_events (id uuid primary key, guest_id uuid not null references public.quiz_guests on delete cascade, question_id text not null, ok boolean not null, created_at timestamptz not null default now());
create index if not exists quiz_guest_events_i on public.quiz_guest_events (guest_id, created_at);
alter table public.quiz_guests enable row level security;
alter table public.quiz_guest_events enable row level security;
revoke all on public.quiz_guests, public.quiz_guest_events from anon, authenticated;

create or replace function public.quiz_guest_sync(p_token uuid, p_guest uuid, p_name text, p_bank uuid, p_events jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare e jsonb; qu jsonb;
begin
  perform public._guest_check('tests', p_token);
  if jsonb_typeof(p_events) <> 'array' or jsonb_array_length(p_events) > 500 then raise exception 'invalid events'; end if;
  if not exists (select 1 from public.quiz_guests where id = p_guest) then
    -- Spam qarşısı: gündə ən çox 300 yeni qonaq
    if (select count(*) from public.quiz_guests where created_at > now() - interval '1 day') >= 300 then raise exception 'too-many'; end if;
    insert into public.quiz_guests (id, name) values (p_guest, left(btrim(p_name), 40)) on conflict do nothing;
  end if;
  for e in select value from jsonb_array_elements(p_events) loop
    if coalesce(e->>'pick', '') = '' then continue; end if;
    select q into qu from public.quiz_banks b, jsonb_array_elements(b.questions) q where b.id = p_bank and q->>'id' = e->>'q' limit 1;
    if qu is null then continue; end if;
    insert into public.quiz_guest_events (id, guest_id, question_id, ok)
    values ((e->>'id')::uuid, p_guest, e->>'q', coalesce(e->>'pick' = qu->'o'->>((qu->>'c')::int), false)) on conflict do nothing;
  end loop;
  return (with mine as (select *, (created_at at time zone 'Asia/Baku')::date d from public.quiz_guest_events where guest_id = p_guest),
    runs as (select d, d - (row_number() over (order by d))::int g from (select distinct d from mine) x)
    select jsonb_build_object('xp', (select count(distinct (question_id, d)) * 10 from mine where ok),
      'answered', (select count(*) from mine), 'correct', (select count(*) from mine where ok),
      'best_streak', coalesce((select max(c) from (select count(*) c from runs group by g) r), 0)));
end $$;

create or replace function public.quiz_guest_leaderboard(p_token uuid, p_guest uuid, p_period text)
returns table (place bigint, name text, me boolean, xp bigint, solved bigint, accuracy int)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  perform public._guest_check('tests', p_token);
  if not exists (select 1 from public.quiz_settings where leaderboard) then return; end if;
  return query
  with s as (
    select g.id, g.name, count(distinct (e.question_id, (e.created_at at time zone 'Asia/Baku')::date)) filter (where e.ok) * 10 as xp,
      count(*) as solved, count(*) filter (where e.ok) as correct
    from public.quiz_guests g join public.quiz_guest_events e on e.guest_id = g.id
    where e.created_at >= date_trunc(case when p_period = 'month' then 'month' else 'week' end, now() at time zone 'Asia/Baku') at time zone 'Asia/Baku'
    group by g.id, g.name)
  select rank() over (order by s.xp desc), s.name, s.id = p_guest, s.xp, s.solved, round(100.0 * s.correct / s.solved)::int
  from s order by 1, 2 limit 50;
end $$;
revoke all on function public.quiz_guest_sync(uuid, uuid, text, uuid, jsonb), public.quiz_guest_leaderboard(uuid, uuid, text) from public;
grant execute on function public.quiz_guest_sync(uuid, uuid, text, uuid, jsonb), public.quiz_guest_leaderboard(uuid, uuid, text) to anon, authenticated;
-- Ortaq reytinq: bütün tələbələr və linklə gələn qonaqlar bir cədvəldə.
create or replace function public.quiz_combined_leaderboard(p_token uuid, p_guest uuid, p_period text)
returns table (place bigint, name text, me boolean, xp bigint, solved bigint, accuracy int)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare t timestamp := date_trunc(case when p_period = 'month' then 'month' else 'week' end, now() at time zone 'Asia/Baku');
begin
  -- Daxil olmayan yalnız etibarlı test linki ilə görə bilər
  if auth.uid() is null then perform public._guest_check('tests', p_token); end if;
  if not exists (select 1 from public.quiz_settings where leaderboard) then return; end if;
  return query
  with s as (
    select p.id, p.first_name || ' ' || left(p.last_name, 1) || '.' as name,
      (select count(*) * 10 from public.quiz_xp x where x.user_id = p.id and x.day >= t::date) as xp,
      count(*) as solved, count(*) filter (where e.ok) as correct
    from public.profiles p join public.quiz_events e on e.user_id = p.id and e.verified and e.created_at >= t at time zone 'Asia/Baku'
    where p.role = 'student' group by p.id, p.first_name, p.last_name
    union all
    -- Eyni adlı qonaq qeydləri (yeni telefon/brauzer) bir sətirdə birləşir
    select (array_agg(g.id order by coalesce(g.id = p_guest, false) desc))[1], (array_agg(g.name order by g.created_at desc))[1],
      count(distinct (e.question_id, (e.created_at at time zone 'Asia/Baku')::date)) filter (where e.ok) * 10,
      count(*), count(*) filter (where e.ok)
    from public.quiz_guests g join public.quiz_guest_events e on e.guest_id = g.id and e.created_at >= t at time zone 'Asia/Baku'
    group by regexp_replace(lower(g.name), '[[:space:].]+', '', 'g')),
  r as (select rank() over (order by s.xp desc) as place, s.name, coalesce(s.id = coalesce(auth.uid(), p_guest), false) as me,
      s.xp, s.solved, round(100.0 * s.correct / s.solved)::int as accuracy from s)
  -- İlk 50 və öz yeriniz
  select q.place, q.name, q.me, q.xp, q.solved, q.accuracy from (select r.*, row_number() over (order by r.place, r.name) as n from r) q
  where q.n <= 50 or q.me order by q.n;
end $$;
revoke all on function public.quiz_combined_leaderboard(uuid, uuid, text) from public;
grant execute on function public.quiz_combined_leaderboard(uuid, uuid, text) to anon, authenticated;
update public.quiz_settings set leaderboard = true;
notify pgrst, 'reload schema';
