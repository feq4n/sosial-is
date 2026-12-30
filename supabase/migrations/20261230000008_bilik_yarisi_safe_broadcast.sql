-- V4: publish only an invalidation signal, never raw race table rows.
-- The room code is already the join key; the broadcast contains no player,
-- answer, profile, or question data. Authoritative state remains behind RPCs.
create or replace function public.broadcast_race_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  room_code text;
  room_id uuid;
begin
  if tg_table_name = 'race_rooms' then
    if tg_op = 'DELETE' then
      room_code := old.code;
    else
      room_code := new.code;
    end if;
  else
    if tg_op = 'DELETE' then
      room_id := old.room_id;
    else
      room_id := new.room_id;
    end if;
    select code into room_code
      from public.race_rooms
      where id = room_id;
  end if;

  if room_code is not null then
    perform realtime.send(
      payload => jsonb_build_object('kind', 'invalidate'),
      event => 'race-change',
      topic => 'race:' || room_code,
      private => false
    );
  end if;

  return null;
end;
$$;

revoke all on function public.broadcast_race_change() from public, anon, authenticated;

notify pgrst, 'reload schema';
