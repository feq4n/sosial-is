alter table public.duel_players
  add column power text check (power in ('hint','time','risk','shield')),
  add column used text[] not null default '{}',
  add column bonus int not null default 0;
alter table public.duel_wins add column win boolean not null default true;
alter table public.duel_wins drop constraint duel_wins_pkey, add primary key (room_id, user_id);

create function public.duel_use(p_code text, p_round int, p_power text) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.duel_rooms; changed int;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if p_power is null or p_power not in ('hint','time','risk','shield') then raise exception 'Belə gücləndirici yoxdur'; end if;
  select * into r from public.duel_rooms where code = upper(trim(p_code)) for share;
  if not found or r.status <> 'question' or r.round <> p_round or now() > r.deadline then
    raise exception 'Gücləndirici üçün vaxt bitib';
  end if;
  update public.duel_players set power = p_power, used = used || p_power
    where room_id = r.id and user_id = auth.uid() and lives > 0 and answer is null and power is null
      and not (p_power = any(used));
  get diagnostics changed = row_count;
  if changed = 0 then raise exception 'Bu gücləndiricini indi istifadə etmək olmur'; end if;
end $$;
revoke all on function public.duel_use(text,int,text) from public, anon;
grant execute on function public.duel_use(text,int,text) to authenticated;

create or replace function public.duel_answer(p_code text, p_round int, p_pick int) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.duel_rooms; p public.duel_players; q jsonb;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  select * into r from public.duel_rooms where code = upper(trim(p_code)) for share;
  if not found or r.status <> 'question' or r.round <> p_round then raise exception 'Bu sual artıq cavab qəbul etmir'; end if;
  select * into p from public.duel_players where room_id = r.id and user_id = auth.uid() for update;
  if not found or p.lives <= 0 or p.answer is not null then
    raise exception 'Cavab artıq göndərilib və ya oyunçu oyunda deyil';
  end if;
  if now() > (r.deadline + case when p.power = 'time' then interval '10 seconds' else interval '0' end) then
    raise exception 'Bu sual artıq cavab qəbul etmir';
  end if;
  q := r.questions->((r.round - 1) % jsonb_array_length(r.questions));
  if p_pick is null or p_pick < 0 or p_pick >= jsonb_array_length(q->'o') then
    raise exception 'Cavab variantı etibarsızdır';
  end if;
  update public.duel_players set answer = p_pick, answered_at = clock_timestamp()
    where room_id = r.id and user_id = auth.uid();
end $$;

create or replace function public._duel_tick(p_room uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.duel_rooms; correct int; alive int; dying int; w uuid; prize int; n int;
begin
  select * into r from public.duel_rooms where id = p_room for update;
  if r.status = 'question' then
    if exists (select 1 from public.duel_players where room_id = r.id and lives > 0 and answer is null
        and now() < r.deadline + case when power = 'time' then interval '10 seconds' else interval '0' end) then return; end if;
    correct := (r.questions->((r.round - 1) % jsonb_array_length(r.questions))->>'c')::int;
    update public.duel_players set hit = lives > 0 and answer is distinct from correct and power is distinct from 'shield'
      where room_id = r.id;
    if r.round > 30 then
      update public.duel_players set hit = true where room_id = r.id and power is distinct from 'shield' and user_id = (
        select user_id from public.duel_players where room_id = r.id and lives > 0 and answer = correct
          and (select count(*) from public.duel_players where room_id = r.id and lives > 0 and answer = correct) > 1
        order by answered_at desc nulls last limit 1);
    end if;
    select count(*) filter (where lives > 0),
        count(*) filter (where lives > 0 and hit and lives <= case when power = 'risk' then 2 else 1 end)
      into alive, dying from public.duel_players where room_id = r.id;
    if alive = dying then
      update public.duel_players set hit = false where room_id = r.id;
    else
      update public.duel_players set bonus = bonus + 10
        where room_id = r.id and lives > 0 and power = 'risk' and answer = correct and not hit;
    end if;
    update public.duel_players set lives = greatest(0, lives - case when power = 'risk' then 2 else 1 end)
      where room_id = r.id and hit;
    update public.duel_rooms set status = 'reveal', deadline = now() + interval '4 seconds' where id = r.id;
  elsif r.status = 'reveal' and now() >= r.deadline then
    select count(*) into alive from public.duel_players where room_id = r.id and lives > 0;
    if alive > 1 then
      update public.duel_players set answer = null, answered_at = null, hit = false, power = null where room_id = r.id;
      update public.duel_rooms set status = 'question', round = round + 1, deadline = now() + interval '20 seconds' where id = r.id;
      return;
    end if;
    if alive = 1 then
      select user_id into w from public.duel_players where room_id = r.id and lives > 0;
      select count(*) into n from public.duel_players where room_id = r.id;
      prize := case when (select count(*) from public.duel_wins where user_id = w and win
          and (created_at at time zone 'Asia/Baku')::date = (now() at time zone 'Asia/Baku')::date) < 5
        then (n - 1) * 10 else 0 end;
    end if;
    update public.duel_players p set bonus = 0 where p.room_id = r.id and p.bonus > 0 and (
      select count(*) from public.duel_wins d where d.user_id = p.user_id and not d.win
        and (d.created_at at time zone 'Asia/Baku')::date = (now() at time zone 'Asia/Baku')::date) >= 5;
    insert into public.duel_wins (room_id, user_id, xp) select r.id, w, prize where prize > 0;
    insert into public.duel_wins as d (room_id, user_id, xp, win)
      select r.id, user_id, bonus, false from public.duel_players where room_id = r.id and bonus > 0
      on conflict (room_id, user_id) do update set xp = d.xp + excluded.xp;
    update public.duel_rooms set status = 'done', winner = w, xp = coalesce(prize, 0), deadline = null where id = r.id;
  end if;
end $$;
revoke all on function public._duel_tick(uuid) from public, anon, authenticated;

create or replace function public.duel_state(p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r public.duel_rooms; me public.duel_players; uid uuid := auth.uid(); q jsonb; hint jsonb;
begin
  select * into r from public.duel_rooms where code = upper(trim(p_code));
  if not found or not exists (select 1 from public.duel_players where room_id = r.id and user_id = uid) then
    raise exception 'Lobbi tapılmadı'; end if;
  perform public._duel_tick(r.id);
  select * into r from public.duel_rooms where id = r.id;
  select * into me from public.duel_players where room_id = r.id and user_id = uid;
  if r.status in ('question', 'reveal') then q := r.questions->((r.round - 1) % jsonb_array_length(r.questions)); end if;
  if r.status = 'question' and me.power = 'hint' then
    select jsonb_agg((select count(*) from public.duel_players p where p.room_id = r.id and p.user_id <> uid and p.lives > 0 and p.answer = i) order by i)
      into hint from generate_series(0, jsonb_array_length(q->'o') - 1) i;
  end if;
  return jsonb_build_object('code', r.code, 'status', r.status, 'round', r.round, 'maxLives', r.max_lives,
    'host', r.host = uid, 'xp', r.xp, 'bonus', me.bonus, 'used', to_jsonb(me.used), 'hint', hint,
    'left', greatest(0, ceil(extract(epoch from r.deadline - now())
      + case when r.status = 'question' and me.power = 'time' then 10 else 0 end)),
    'question', case when q is not null then jsonb_build_object('q', q->'q', 'o', q->'o',
      'c', case when r.status = 'reveal' then q->'c' end) end,
    'players', (select jsonb_agg(jsonb_build_object('name', p.name, 'lives', p.lives, 'me', p.user_id = uid,
        'answered', p.answer is not null, 'hit', r.status = 'reveal' and p.hit,
        'power', case when p.user_id = uid or r.status = 'reveal' or p.power = 'risk' then p.power end,
        'pick', case when p.user_id = uid then p.answer end, 'winner', p.user_id is not distinct from r.winner)
      order by p.joined_at) from public.duel_players p where p.room_id = r.id));
end $$;
notify pgrst, 'reload schema';
