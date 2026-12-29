-- Bilik ruleti: 2–16 nəfər, eyni sual, səhv cavab = -1 can. Bütün qaydalar serverdədir.
create table public.duel_rooms (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  host uuid not null references auth.users(id) on delete cascade,
  bank_id uuid not null references public.quiz_banks(id) on delete cascade,
  max_lives int not null check (max_lives between 1 and 5),
  status text not null default 'lobby' check (status in ('lobby','question','reveal','done')),
  questions jsonb not null default '[]',
  round int not null default 0,
  deadline timestamptz,
  winner uuid,
  xp int not null default 0,
  created_at timestamptz not null default now()
);
create table public.duel_players (
  room_id uuid not null references public.duel_rooms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  lives int not null,
  joined_at timestamptz not null default now(),
  answer int,
  answered_at timestamptz,
  hit boolean not null default false,
  primary key (room_id, user_id)
);
create table public.duel_wins (
  room_id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  xp int not null,
  created_at timestamptz not null default now()
);
alter table public.duel_rooms enable row level security;
alter table public.duel_players enable row level security;
alter table public.duel_wins enable row level security;
revoke all on public.duel_rooms, public.duel_players, public.duel_wins from anon, authenticated;

create function public.duel_join(p_code text) returns text
language plpgsql security definer set search_path = '' as $$
declare r public.duel_rooms; uid uuid := auth.uid(); nm text;
begin
  if uid is null then raise exception 'not authenticated'; end if;
  select * into r from public.duel_rooms where code = upper(trim(p_code)) for update;
  if not found then raise exception 'Belə lobbi yoxdur'; end if;
  if exists (select 1 from public.duel_players where room_id = r.id and user_id = uid) then return r.code; end if;
  if r.status <> 'lobby' then raise exception 'Oyun artıq başlayıb'; end if;
  if (select count(*) from public.duel_players where room_id = r.id) >= 16 then raise exception 'Lobbi doludur (16/16)'; end if;
  select first_name || ' ' || left(last_name, 1) || '.' into nm from public.profiles where id = uid;
  insert into public.duel_players (room_id, user_id, name, lives) values (r.id, uid, coalesce(nm, 'Oyunçu'), r.max_lives);
  return r.code;
end $$;

create function public.duel_create(p_bank uuid, p_lives int) returns text
language plpgsql security definer set search_path = '' as $$
declare c text;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if not exists (select 1 from public.quiz_banks where id = p_bank and jsonb_array_length(questions) > 0) then
    raise exception 'Bu bankda sual yoxdur'; end if;
  delete from public.duel_rooms where created_at < now() - interval '1 day';
  c := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
  insert into public.duel_rooms (code, host, bank_id, max_lives) values (c, auth.uid(), p_bank, p_lives);
  return public.duel_join(c);
end $$;

create function public.duel_start(p_code text) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.duel_rooms; qs jsonb;
begin
  select * into r from public.duel_rooms where code = p_code for update;
  if r.host is distinct from auth.uid() or r.status <> 'lobby' then raise exception 'Oyunu yalnız lobbini yaradan başlada bilər'; end if;
  if (select count(*) from public.duel_players where room_id = r.id) < 2 then raise exception 'Ən azı 2 oyunçu lazımdır'; end if;
  -- Sualların və variantların sırası qarışdırılır ("A və B" tipli variantlarda sıra saxlanır)
  select jsonb_agg(z.item order by random()) into qs from (
    select jsonb_build_object('q', q.value->>'q',
        'o', jsonb_agg(o.v order by o.k, o.i),
        'c', (array_position(array_agg(o.i order by o.k, o.i), (q.value->>'c')::int) - 1)) as item
    from public.quiz_banks b
      cross join lateral jsonb_array_elements(b.questions) with ordinality as q(value, n)
      cross join lateral (select t.v, t.i::int - 1 as i,
          case when (q.value->'o')::text ~ '[A-H] *(və|,|-) *[A-H]|Hamısı|Heç bir' then t.i::float else random() end as k
        from jsonb_array_elements(q.value->'o') with ordinality as t(v, i)) o
    where b.id = r.bank_id group by q.n, q.value) z;
  update public.duel_rooms set questions = qs, status = 'question', round = 1,
    deadline = now() + interval '20 seconds' where id = r.id;
end $$;

create function public.duel_answer(p_code text, p_round int, p_pick int) returns void
language sql security definer set search_path = '' as $$
  update public.duel_players p set answer = p_pick, answered_at = clock_timestamp()
  from public.duel_rooms r
  where r.code = p_code and p.room_id = r.id and p.user_id = auth.uid() and p.lives > 0 and p.answer is null
    and r.status = 'question' and r.round = p_round and now() <= r.deadline
$$;

-- Vaxtı çatıbsa oyunu bir addım irəli aparır. Otaq sətri kilidləndiyi üçün yalnız bir dəfə icra olunur.
create function public._duel_tick(p_room uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.duel_rooms; correct int; alive int; dying int; w uuid; prize int; n int;
begin
  select * into r from public.duel_rooms where id = p_room for update;
  if r.status = 'question' then
    if now() < r.deadline and exists (select 1 from public.duel_players where room_id = r.id and lives > 0 and answer is null) then return; end if;
    correct := (r.questions->((r.round - 1) % jsonb_array_length(r.questions))->>'c')::int;
    update public.duel_players set hit = lives > 0 and answer is distinct from correct where room_id = r.id;
    -- 30-cu raunddan sonra "qəfil ölüm": düz cavab verənlərdən ən ləngi də can itirir
    if r.round > 30 then
      update public.duel_players set hit = true where room_id = r.id and user_id = (
        select user_id from public.duel_players where room_id = r.id and lives > 0 and answer = correct
          and (select count(*) from public.duel_players where room_id = r.id and lives > 0 and answer = correct) > 1
        order by answered_at desc limit 1);
    end if;
    select count(*) filter (where lives > 0), count(*) filter (where lives > 0 and hit and lives = 1)
      into alive, dying from public.duel_players where room_id = r.id;
    -- Hamı eyni anda uduzacaqsa, raund sayılmır: qalib mütləq olmalıdır
    if alive = dying then update public.duel_players set hit = false where room_id = r.id; end if;
    update public.duel_players set lives = lives - 1 where room_id = r.id and hit;
    update public.duel_rooms set status = 'reveal', deadline = now() + interval '4 seconds' where id = r.id;
  elsif r.status = 'reveal' and now() >= r.deadline then
    select count(*) into alive from public.duel_players where room_id = r.id and lives > 0;
    if alive > 1 and r.round < 60 then
      update public.duel_players set answer = null, answered_at = null, hit = false where room_id = r.id;
      update public.duel_rooms set status = 'question', round = round + 1, deadline = now() + interval '20 seconds' where id = r.id;
      return;
    end if;
    if alive = 1 then
      select user_id into w from public.duel_players where room_id = r.id and lives > 0;
      select count(*) into n from public.duel_players where room_id = r.id;
      -- Rəqib başına 10 XP; XP-ni süni yığmamaq üçün gündə ən çox 5 qələbə sayılır
      prize := case when (select count(*) from public.duel_wins where user_id = w
          and (created_at at time zone 'Asia/Baku')::date = (now() at time zone 'Asia/Baku')::date) < 5
        then (n - 1) * 10 else 0 end;
      if prize > 0 then insert into public.duel_wins (room_id, user_id, xp) values (r.id, w, prize); end if;
    end if;
    update public.duel_rooms set status = 'done', winner = w, xp = coalesce(prize, 0), deadline = null where id = r.id;
  end if;
end $$;
revoke all on function public._duel_tick(uuid) from public, anon, authenticated;

create function public.duel_state(p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r public.duel_rooms; uid uuid := auth.uid(); q jsonb;
begin
  select * into r from public.duel_rooms where code = upper(trim(p_code));
  if not found or not exists (select 1 from public.duel_players where room_id = r.id and user_id = uid) then
    raise exception 'Lobbi tapılmadı'; end if;
  perform public._duel_tick(r.id);
  select * into r from public.duel_rooms where id = r.id;
  if r.status in ('question', 'reveal') then q := r.questions->((r.round - 1) % jsonb_array_length(r.questions)); end if;
  return jsonb_build_object('code', r.code, 'status', r.status, 'round', r.round, 'maxLives', r.max_lives,
    'host', r.host = uid, 'xp', r.xp,
    'left', greatest(0, ceil(extract(epoch from r.deadline - now()))),
    'question', case when q is not null then jsonb_build_object('q', q->'q', 'o', q->'o',
      'c', case when r.status = 'reveal' then q->'c' end) end,
    'players', (select jsonb_agg(jsonb_build_object('name', p.name, 'lives', p.lives, 'me', p.user_id = uid,
        'answered', p.answer is not null, 'hit', r.status = 'reveal' and p.hit,
        'pick', case when p.user_id = uid then p.answer end, 'winner', p.user_id is not distinct from r.winner)
      order by p.joined_at) from public.duel_players p where p.room_id = r.id));
end $$;

create function public.duel_leave(p_code text) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.duel_rooms;
begin
  select * into r from public.duel_rooms where code = p_code for update;
  if r.status = 'lobby' then
    if r.host = auth.uid() then delete from public.duel_rooms where id = r.id;
    else delete from public.duel_players where room_id = r.id and user_id = auth.uid(); end if;
  else update public.duel_players set lives = 0 where room_id = r.id and user_id = auth.uid();
  end if;
end $$;

do $$ declare f text; begin
  foreach f in array array['duel_join(text)','duel_create(uuid,int)','duel_start(text)','duel_answer(text,int,int)','duel_state(text)','duel_leave(text)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- Qələbə XP-si profil statistikasına və reytinqə əlavə olunur
create or replace function public.quiz_me() returns jsonb
language sql stable security definer set search_path = '' as $$
  with days as (
    select distinct (created_at at time zone 'Asia/Baku')::date d from public.quiz_events where user_id = auth.uid() and verified
  ), runs as (select d, d - (row_number() over (order by d))::int g from days)
  select jsonb_build_object(
    'xp', (select count(*) * 10 from public.quiz_xp where user_id = auth.uid())
      + (select coalesce(sum(w.xp), 0) from public.duel_wins w where w.user_id = auth.uid()),
    'answered', (select count(*) from public.quiz_events where user_id = auth.uid() and verified),
    'correct', (select count(*) from public.quiz_events where user_id = auth.uid() and verified and ok),
    'best_streak', coalesce((select max(c) from (select count(*) c from runs group by g) r), 0))
$$;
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
      (select count(*) * 10 from public.quiz_xp x where x.user_id = p.id and x.day >= t::date)
        + (select coalesce(sum(w.xp), 0) from public.duel_wins w where w.user_id = p.id and w.created_at >= t at time zone 'Asia/Baku') as xp,
      count(e.id) as solved, count(e.id) filter (where e.ok) as correct
    from public.profiles p left join public.quiz_events e on e.user_id = p.id and e.verified and e.created_at >= t at time zone 'Asia/Baku'
    where p.role = 'student' group by p.id, p.first_name, p.last_name
    having count(e.id) > 0 or exists (select 1 from public.duel_wins w where w.user_id = p.id and w.created_at >= t at time zone 'Asia/Baku')
    union all
    -- Eyni adlı qonaq qeydləri (yeni telefon/brauzer) bir sətirdə birləşir
    select (array_agg(g.id order by coalesce(g.id = p_guest, false) desc))[1], (array_agg(g.name order by g.created_at desc))[1],
      count(distinct (e.question_id, (e.created_at at time zone 'Asia/Baku')::date)) filter (where e.ok) * 10,
      count(*), count(*) filter (where e.ok)
    from public.quiz_guests g join public.quiz_guest_events e on e.guest_id = g.id and e.created_at >= t at time zone 'Asia/Baku'
    group by regexp_replace(lower(g.name), '[[:space:].]+', '', 'g')),
  r as (select rank() over (order by s.xp desc) as place, s.name, coalesce(s.id = coalesce(auth.uid(), p_guest), false) as me,
      s.xp, s.solved, coalesce(round(100.0 * s.correct / nullif(s.solved, 0)), 0)::int as accuracy from s)
  -- İlk 50 və öz yeriniz
  select q.place, q.name, q.me, q.xp, q.solved, q.accuracy from (select r.*, row_number() over (order by r.place, r.name) as n from r) q
  where q.n <= 50 or q.me order by q.n;
end $$;
notify pgrst, 'reload schema';
