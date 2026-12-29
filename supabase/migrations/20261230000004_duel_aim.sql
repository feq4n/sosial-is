-- Bilik ruleti: "Nişan" gücləndiricisi — rəqibin davranışını təxmin etmək üçün.
alter table public.duel_players
  add column target uuid,
  add column dmg int not null default 0,
  alter column joined_at set default clock_timestamp(),
  drop constraint duel_players_power_check,
  add constraint duel_players_power_check check (power in ('hint','time','risk','shield','aim'));

drop function public.duel_use(text,int,text);
create function public.duel_use(p_code text, p_round int, p_power text, p_target int default null) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.duel_rooms; tgt uuid; changed int;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if p_power is null or p_power not in ('hint','time','risk','shield','aim') then raise exception 'Belə gücləndirici yoxdur'; end if;
  select * into r from public.duel_rooms where code = upper(trim(p_code)) for share;
  if not found or r.status <> 'question' or r.round <> p_round or now() > r.deadline then
    raise exception 'Gücləndirici üçün vaxt bitib';
  end if;
  if p_power = 'aim' then
    -- Hədəfin reaksiya verməyə vaxtı qalmalıdır
    if now() > r.deadline - interval '8 seconds' then raise exception 'Nişan üçün gecdir'; end if;
    select s.user_id into tgt from (select d.user_id, d.lives, d.answer,
        row_number() over (order by d.joined_at, d.user_id) as seat
      from public.duel_players d where d.room_id = r.id) s
      where s.seat = p_target and s.user_id <> auth.uid() and s.lives > 0 and s.answer is null;
    if tgt is null then raise exception 'Bu oyunçunu nişan almaq olmur'; end if;
  end if;
  update public.duel_players set power = p_power, target = tgt, used = used || p_power
    where room_id = r.id and user_id = auth.uid() and lives > 0 and answer is null and power is null
      and not (p_power = any(used));
  get diagnostics changed = row_count;
  if changed = 0 then raise exception 'Bu gücləndiricini indi istifadə etmək olmur'; end if;
end $$;
revoke all on function public.duel_use(text,int,text,int) from public, anon;
grant execute on function public.duel_use(text,int,text,int) to authenticated;

create or replace function public._duel_tick(p_room uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.duel_rooms; correct int; alive int; dying int; w uuid; prize int; n int;
begin
  select * into r from public.duel_rooms where id = p_room for update;
  if r.status = 'question' then
    if exists (select 1 from public.duel_players where room_id = r.id and lives > 0 and answer is null
        and now() < r.deadline + case when power = 'time' then interval '10 seconds' else interval '0' end) then return; end if;
    correct := (r.questions->((r.round - 1) % jsonb_array_length(r.questions))->>'c')::int;
    -- Öz səhvi (Risk: 2 can). Qorunma həm öz səhvindən, həm nişandan qoruyur.
    update public.duel_players set dmg = case when lives > 0 and answer is distinct from correct and power is distinct from 'shield'
        then case when power = 'risk' then 2 else 1 end else 0 end
      where room_id = r.id;
    if r.round > 30 then
      update public.duel_players set dmg = greatest(dmg, 1) where room_id = r.id and power is distinct from 'shield' and user_id = (
        select user_id from public.duel_players where room_id = r.id and lives > 0 and answer = correct
          and (select count(*) from public.duel_players where room_id = r.id and lives > 0 and answer = correct) > 1
        order by answered_at desc nulls last limit 1);
    end if;
    -- Nişan: hədəf səhv etsə +1 can itirir (neçə nəfər nişan alsa da bir dəfə)
    update public.duel_players t set dmg = t.dmg + 1
      where t.room_id = r.id and t.lives > 0 and t.answer is distinct from correct and t.power is distinct from 'shield'
        and exists (select 1 from public.duel_players a where a.room_id = r.id and a.power = 'aim' and a.target = t.user_id);
    -- Hədəf düz tapsa, nişan alan 1 can itirir
    update public.duel_players a set dmg = a.dmg + 1
      where a.room_id = r.id and a.lives > 0 and a.power = 'aim'
        and exists (select 1 from public.duel_players t where t.room_id = r.id and t.user_id = a.target and t.answer = correct);
    select count(*) filter (where lives > 0),
        count(*) filter (where lives > 0 and dmg >= lives)
      into alive, dying from public.duel_players where room_id = r.id;
    if alive = dying then
      update public.duel_players set dmg = 0 where room_id = r.id;
    else
      update public.duel_players set bonus = bonus + 10
        where room_id = r.id and lives > 0 and power = 'risk' and answer = correct and dmg = 0;
    end if;
    update public.duel_players set hit = dmg > 0, lives = greatest(0, lives - dmg)
      where room_id = r.id;
    update public.duel_rooms set status = 'reveal', deadline = now() + interval '4 seconds' where id = r.id;
  elsif r.status = 'reveal' and now() >= r.deadline then
    select count(*) into alive from public.duel_players where room_id = r.id and lives > 0;
    if alive > 1 then
      update public.duel_players set answer = null, answered_at = null, hit = false, power = null, target = null, dmg = 0 where room_id = r.id;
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
    'players', (select jsonb_agg(jsonb_build_object('seat', p.seat, 'aim', t.seat, 'lost', case when r.status = 'reveal' then p.dmg else 0 end, 'name', p.name, 'lives', p.lives, 'me', p.user_id = uid,
        'answered', p.answer is not null, 'hit', r.status = 'reveal' and p.hit,
        'power', case when p.user_id = uid or r.status = 'reveal' or p.power in ('risk','aim') then p.power end,
        'pick', case when p.user_id = uid then p.answer end, 'winner', p.user_id is not distinct from r.winner)
      order by p.seat)
      from (select d.*, (row_number() over (order by d.joined_at, d.user_id))::int as seat
          from public.duel_players d where d.room_id = r.id) p
      left join (select d.user_id, (row_number() over (order by d.joined_at, d.user_id))::int as seat
          from public.duel_players d where d.room_id = r.id) t on t.user_id = p.target));
end $$;
notify pgrst, 'reload schema';
