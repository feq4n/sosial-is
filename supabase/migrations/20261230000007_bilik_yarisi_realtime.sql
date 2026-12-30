-- Broadcast race state changes without exposing race tables to clients.
-- Clients subscribe to race:<six-character-room-code> and still fetch the
-- authoritative snapshot through race_state().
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
    room_code := coalesce(new.code, old.code);
  else
    room_id := coalesce(new.room_id, old.room_id);
    select code into room_code from public.race_rooms where id = room_id;
  end if;

  if room_code is not null then
    perform realtime.broadcast_changes(
      'race:' || room_code,
      'race-change',
      tg_op,
      tg_table_name,
      tg_table_schema,
      new,
      old
    );
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

revoke all on function public.broadcast_race_change() from public, anon, authenticated;

drop trigger if exists race_rooms_broadcast on public.race_rooms;
create trigger race_rooms_broadcast
after insert or update or delete on public.race_rooms
for each row execute function public.broadcast_race_change();

drop trigger if exists race_players_broadcast on public.race_players;
create trigger race_players_broadcast
after insert or update or delete on public.race_players
for each row execute function public.broadcast_race_change();

notify pgrst, 'reload schema';
