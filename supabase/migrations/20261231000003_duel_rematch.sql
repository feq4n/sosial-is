-- Bilik ruleti: eyni otaqda (eyni kod, eyni adamlar) yeni oyun.
alter table public.duel_players
  add column gone boolean not null default false,  -- "Oyundan çıx" basıb
  add column wins int not null default 0;          -- bu otaqdakı qələbələr

-- Köhnə oyun silinib eyni kodla yenisi yaradılır: yeni room_id olduğu üçün
-- duel_wins açarı və mövcud XP məntiqi dəyişmədən işləyir.
create function public.duel_rematch(p_code text) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.duel_rooms; new_id uuid := gen_random_uuid();
begin
  select * into r from public.duel_rooms where code = upper(trim(p_code)) for update;
  if not found or r.host is distinct from auth.uid() then raise exception 'Yeni oyunu yalnız otaq sahibi aça bilər'; end if;
  if r.status = 'lobby' then return; end if;
  if r.status <> 'done' then raise exception 'Oyun hələ bitməyib'; end if;
  update public.duel_rooms set code = r.code || '~' where id = r.id;
  insert into public.duel_rooms (id, code, host, bank_id, max_lives) values (new_id, r.code, r.host, r.bank_id, r.max_lives);
  insert into public.duel_players (room_id, user_id, name, lives, joined_at, avatar, wins)
    select new_id, user_id, name, r.max_lives, joined_at, avatar, wins + case when user_id is not distinct from r.winner then 1 else 0 end
    from public.duel_players where room_id = r.id and not gone;
  delete from public.duel_rooms where id = r.id;
end $$;
revoke all on function public.duel_rematch(text) from public, anon;
grant execute on function public.duel_rematch(text) to authenticated;

-- Çıxan oyunçu növbəti oyuna keçmir; sahib çıxsa, otaq hesabı olan başqa oyunçuya keçir.
create or replace function public.duel_leave(p_code text) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.duel_rooms; uid uuid := public._duel_uid(); heir uuid;
begin
  if uid is null then raise exception 'not authenticated'; end if;
  select * into r from public.duel_rooms where code = upper(trim(p_code)) for update;
  if not found or not exists (select 1 from public.duel_players where room_id = r.id and user_id = uid) then return; end if;
  if r.status = 'lobby' then
    delete from public.duel_players where room_id = r.id and user_id = uid;
  else
    update public.duel_players set gone = true, lives = case when r.status = 'done' then lives else 0 end
      where room_id = r.id and user_id = uid;
  end if;
  if r.host = uid then
    select p.user_id into heir from public.duel_players p join auth.users u on u.id = p.user_id
      where p.room_id = r.id and p.user_id <> uid and not p.gone order by p.joined_at limit 1;
    if heir is not null then update public.duel_rooms set host = heir where id = r.id;
    elsif r.status = 'lobby' then delete from public.duel_rooms where id = r.id;
    end if;
  end if;
end $$;

do $$
declare d text; a text;
begin
  d := pg_get_functiondef('public.duel_join(text)'::regprocedure);
  a := 'then return r.code; end if;';
  if position(a in d) = 0 then raise exception 'duel_join dəyişib'; end if;
  execute replace(d, a, 'then update public.duel_players set gone = false where room_id = r.id and user_id = uid; return r.code; end if;');

  d := pg_get_functiondef('public.duel_state(text)'::regprocedure);
  a := '''avatar'', p.avatar, ';
  if position(a in d) = 0 then raise exception 'duel_state dəyişib'; end if;
  execute replace(d, a, a || '''wins'', p.wins, ');
end $$;
notify pgrst, 'reload schema';
