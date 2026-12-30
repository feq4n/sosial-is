alter table public.race_players add column if not exists neon int not null default 0;
create or replace function public.race_set_neon(p_code text,p_neon int) returns void language plpgsql security definer set search_path='' as $$
begin
  if p_neon is null or p_neon not between 0 and 3 then raise exception 'Rəng tapılmadı'; end if;
  if coalesce((select xp from public.race_xp where user_id=auth.uid()),0) < (array[0,150,600,1500])[p_neon+1] then raise exception 'Bu neon hələ açılmayıb'; end if;
  update public.race_players p set neon=p_neon from public.race_rooms r
   where r.id=p.room_id and r.code=upper(trim(p_code)) and r.status='lobby' and p.user_id=auth.uid();
end $$;
do $$
declare d text:=pg_get_functiondef('public.race_extra(text)'::regprocedure);
begin
  if position('''watch'',p.watch,' in d)=0 then raise exception 'race_extra dəyişib'; end if;
  execute replace(d,'''watch'',p.watch,','''neon'',p.neon,''watch'',p.watch,');
end $$;
revoke all on function public.race_set_neon(text,int) from public,anon;
grant execute on function public.race_set_neon(text,int) to authenticated;
notify pgrst,'reload schema';
