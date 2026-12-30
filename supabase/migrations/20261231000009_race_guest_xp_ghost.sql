alter table public.race_players drop constraint if exists race_players_user_id_fkey, add column if not exists trail int[] not null default '{}';
create table if not exists public.race_xp(user_id uuid primary key references auth.users(id) on delete cascade, xp int not null default 0);
create table if not exists public.race_best(user_id uuid references auth.users(id) on delete cascade, bank_id uuid, total int, trail int[] not null, distance int not null, primary key(user_id,bank_id,total));
alter table public.race_xp enable row level security; alter table public.race_best enable row level security;
revoke all on public.race_xp,public.race_best from anon,authenticated;

create or replace function public._race_uid() returns uuid language sql stable set search_path='' as $$
  select coalesce(auth.uid(), nullif(current_setting('race.guest',true),'')::uuid) $$;

create or replace function public.race_set_car(p_code text,p_car int) returns void language plpgsql security definer set search_path='' as $$
begin
  if p_car is null or p_car not between 0 and 4 then raise exception 'Maşın tapılmadı'; end if;
  if coalesce((select xp from public.race_xp where user_id=auth.uid()),0) < (array[0,0,300,1000,2500])[p_car+1] then raise exception 'Bu maşın hələ açılmayıb'; end if;
  update public.race_players p set avatar=p_car::text from public.race_rooms r
   where r.id=p.room_id and r.code=upper(trim(p_code)) and r.status='lobby' and p.user_id=public._race_uid();
  if not found then raise exception 'Maşın yalnız lobbidə seçilir'; end if;
end $$;

do $$
declare f text; d text;
begin
  foreach f in array array['race_join(text)','race_state(text)','race_answer(text,int,int)','race_nitro(text)','race_leave(text)','race_power(text,text)','race_react(text,text)','race_extra(text)'] loop
    d:=replace(pg_get_functiondef(('public.'||f)::regprocedure),'auth.uid()','public._race_uid()');
    if f='race_join(text)' then d:=replace(d,'coalesce(nm,''Oyunçu'')','coalesce(nm,nullif(current_setting(''race.name'',true),''''),''Oyunçu'')'); end if;
    execute d;
  end loop;
  d:=pg_get_functiondef('public.race_start(text)'::regprocedure);
  execute replace(d,'not watch)<2','not watch)<1');
end $$;

create or replace function public.race_guest(p_key uuid,p_fn text,p_args jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare nm text:=left(trim(regexp_replace(coalesce(p_args->>'name',''),'[[:cntrl:][:space:]]+',' ','g')),20); c text:=p_args->>'p_code'; res jsonb:='null';
begin
  if p_key is null or auth.uid() is not null then raise exception 'Qonaq girişi mümkün deyil'; end if;
  perform set_config('race.guest',md5('race:'||p_key)::uuid::text,true);
  if p_fn='race_join' then
    if char_length(nm)<2 then raise exception 'Ad ən azı 2 hərf olmalıdır'; end if;
    perform set_config('race.name',nm||' (qonaq)',true); res:=to_jsonb(public.race_join(c));
  elsif p_fn='race_state' then res:=public.race_state(c);
  elsif p_fn='race_extra' then res:=public.race_extra(c);
  elsif p_fn='race_answer' then perform public.race_answer(c,(p_args->>'p_round')::int,(p_args->>'p_pick')::int);
  elsif p_fn='race_nitro' then perform public.race_nitro(c);
  elsif p_fn='race_power' then res:=public.race_power(c,p_args->>'p_kind');
  elsif p_fn='race_react' then perform public.race_react(c,p_args->>'p_emoji');
  elsif p_fn='race_set_car' then perform public.race_set_car(c,(p_args->>'p_car')::int);
  elsif p_fn='race_leave' then perform public.race_leave(c);
  else raise exception 'Naməlum əməliyyat'; end if;
  return res;
end $$;

create or replace function public._race_record() returns trigger language plpgsql security definer set search_path='' as $$
declare n int; top int;
begin
  if old.status='lobby' and new.status='question' then update public.race_players set trail='{}' where room_id=new.id;
  elsif old.status='question' and new.status in ('reveal','done') then update public.race_players set trail=array_append(trail,distance) where room_id=new.id;
  end if;
  if old.status<>'done' and new.status='done' then
    select count(*),max(distance) into n,top from public.race_players where room_id=new.id and not watch;
    if n>=2 then
      insert into public.race_xp as x(user_id,xp) select p.user_id,p.correct*10+case when p.distance=top and top>0 then 50 else 0 end
        from public.race_players p join auth.users u on u.id=p.user_id where p.room_id=new.id and not p.watch
        on conflict(user_id) do update set xp=x.xp+excluded.xp;
    end if;
    insert into public.race_best as b select p.user_id,new.bank_id,new.total,p.trail,p.distance
      from public.race_players p join auth.users u on u.id=p.user_id where p.room_id=new.id and not p.watch
      on conflict(user_id,bank_id,total) do update set trail=excluded.trail,distance=excluded.distance where excluded.distance>b.distance;
  end if;
  return null;
end $$;
drop trigger if exists race_record on public.race_rooms;
create trigger race_record after update of status on public.race_rooms for each row execute function public._race_record();

create or replace function public.race_me(p_code text) returns jsonb language sql security definer set search_path='' as $$
  select jsonb_build_object('xp',coalesce((select xp from public.race_xp where user_id=auth.uid()),0),
    'ghost',(select to_jsonb(b.trail) from public.race_best b join public.race_rooms r on r.bank_id=b.bank_id and r.total=b.total
             where r.code=upper(trim(p_code)) and b.user_id=auth.uid())) $$;

revoke all on function public._race_record(),public._race_uid(),public.race_guest(uuid,text,jsonb),public.race_me(text) from public,anon,authenticated;
grant execute on function public.race_me(text) to authenticated;
grant execute on function public.race_guest(uuid,text,jsonb) to anon;
notify pgrst,'reload schema';
