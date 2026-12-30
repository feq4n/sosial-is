-- Lobbidə maşın seçimi (avatar sütununda '0'..'4').
create or replace function public.race_set_car(p_code text, p_car int) returns void
language plpgsql security definer set search_path='' as $$
begin
  if p_car is null or p_car not between 0 and 4 then raise exception 'Maşın tapılmadı'; end if;
  update public.race_players p set avatar=p_car::text
    from public.race_rooms r
   where r.id=p.room_id and r.code=upper(trim(p_code)) and r.status='lobby' and p.user_id=auth.uid();
  if not found then raise exception 'Maşın yalnız lobbidə seçilir'; end if;
end $$;
revoke all on function public.race_set_car(text,int) from public,anon;
grant execute on function public.race_set_car(text,int) to authenticated;
