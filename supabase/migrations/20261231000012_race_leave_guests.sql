-- Sahib çıxanda otaqda yalnız qonaqlar qalıbsa, otaq silinməsin.
create or replace function public.race_leave(p_code text) returns void language plpgsql security definer set search_path='' as $$
declare r public.race_rooms; uid uuid:=public._race_uid(); heir uuid;
begin
  select * into r from public.race_rooms where code=upper(trim(p_code)) for update;
  if not found then return; end if;
  if r.status='lobby' and r.host=uid then delete from public.race_rooms where id=r.id; return; end if;
  delete from public.race_players where room_id=r.id and user_id=uid;
  if r.host=uid then
    select p.user_id into heir from public.race_players p join auth.users u on u.id=p.user_id where p.room_id=r.id order by p.joined_at limit 1;
    if not exists(select 1 from public.race_players where room_id=r.id) then delete from public.race_rooms where id=r.id;
    elsif heir is not null then update public.race_rooms set host=heir where id=r.id; end if;
  end if;
end $$;
notify pgrst,'reload schema';
