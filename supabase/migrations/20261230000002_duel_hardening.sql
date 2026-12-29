-- Bilik ruleti: cavab indeksini serverdə yoxla və çox uzun oyunlarda süni heç-heçə yaratma.
create or replace function public.duel_answer(p_code text, p_round int, p_pick int) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.duel_rooms; q jsonb; option_count int; changed int;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  select * into r from public.duel_rooms where code = upper(trim(p_code));
  if not found or r.status <> 'question' or r.round <> p_round or now() > r.deadline then
    raise exception 'Bu sual artıq cavab qəbul etmir';
  end if;
  if not exists (select 1 from public.duel_players where room_id = r.id and user_id = auth.uid() and lives > 0 and answer is null) then
    raise exception 'Cavab artıq göndərilib və ya oyunçu oyunda deyil';
  end if;
  q := r.questions->((r.round - 1) % jsonb_array_length(r.questions));
  option_count := jsonb_array_length(q->'o');
  if p_pick is null or p_pick < 0 or p_pick >= option_count then
    raise exception 'Cavab variantı etibarsızdır';
  end if;
  update public.duel_players set answer = p_pick, answered_at = clock_timestamp()
    where room_id = r.id and user_id = auth.uid() and lives > 0 and answer is null;
  get diagnostics changed = row_count;
  if changed = 0 then raise exception 'Cavab qeydə alınmadı'; end if;
end $$;

-- Qəfil ölüm mexanikası 30-cu raunddan sonra aktivdir. Raund limiti götürülür ki,
-- bir neçə sağ qalan oyunçu ilə oyun qalibsiz bağlanmasın.
create or replace function public._duel_tick(p_room uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.duel_rooms; correct int; alive int; dying int; w uuid; prize int; n int;
begin
  select * into r from public.duel_rooms where id = p_room for update;
  if r.status = 'question' then
    if now() < r.deadline and exists (select 1 from public.duel_players where room_id = r.id and lives > 0 and answer is null) then return; end if;
    correct := (r.questions->((r.round - 1) % jsonb_array_length(r.questions))->>'c')::int;
    update public.duel_players set hit = lives > 0 and answer is distinct from correct where room_id = r.id;
    if r.round > 30 then
      update public.duel_players set hit = true where room_id = r.id and user_id = (
        select user_id from public.duel_players where room_id = r.id and lives > 0 and answer = correct
          and (select count(*) from public.duel_players where room_id = r.id and lives > 0 and answer = correct) > 1
        order by answered_at desc nulls last limit 1);
    end if;
    select count(*) filter (where lives > 0), count(*) filter (where lives > 0 and hit and lives = 1)
      into alive, dying from public.duel_players where room_id = r.id;
    if alive = dying then update public.duel_players set hit = false where room_id = r.id; end if;
    update public.duel_players set lives = lives - 1 where room_id = r.id and hit;
    update public.duel_rooms set status = 'reveal', deadline = now() + interval '4 seconds' where id = r.id;
  elsif r.status = 'reveal' and now() >= r.deadline then
    select count(*) into alive from public.duel_players where room_id = r.id and lives > 0;
    if alive > 1 then
      update public.duel_players set answer = null, answered_at = null, hit = false where room_id = r.id;
      update public.duel_rooms set status = 'question', round = round + 1, deadline = now() + interval '20 seconds' where id = r.id;
      return;
    end if;
    if alive = 1 then
      select user_id into w from public.duel_players where room_id = r.id and lives > 0;
      select count(*) into n from public.duel_players where room_id = r.id;
      prize := case when (select count(*) from public.duel_wins where user_id = w
          and (created_at at time zone 'Asia/Baku')::date = (now() at time zone 'Asia/Baku')::date) < 5
        then (n - 1) * 10 else 0 end;
      if prize > 0 then insert into public.duel_wins (room_id, user_id, xp) values (r.id, w, prize); end if;
    end if;
    update public.duel_rooms set status = 'done', winner = w, xp = coalesce(prize, 0), deadline = null where id = r.id;
  end if;
end $$;
revoke all on function public._duel_tick(uuid) from public, anon, authenticated;
notify pgrst, 'reload schema';
