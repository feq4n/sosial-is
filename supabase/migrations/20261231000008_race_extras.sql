alter table public.race_rooms add column if not exists total int not null default 20, add column if not exists secs int not null default 15;
alter table public.race_players add column if not exists used text[] not null default '{}', add column if not exists shield boolean not null default false,
  add column if not exists slowed boolean not null default false, add column if not exists watch boolean not null default false,
  add column if not exists react text, add column if not exists react_at timestamptz;

create or replace function public._race_room_hook() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.status='question' then new.deadline:=now()+make_interval(secs=>new.secs); end if;
  if new.status='lobby' and old.status<>'lobby' then
    update public.race_players set used='{}',shield=false,slowed=false where room_id=new.id;
  end if;
  return new;
end $$;
drop trigger if exists race_room_hook on public.race_rooms;
create trigger race_room_hook before update of status on public.race_rooms for each row execute function public._race_room_hook();

create or replace function public.race_setup(p_code text,p_total int,p_secs int,p_watch boolean) returns void language plpgsql security definer set search_path='' as $$
declare r public.race_rooms;
begin
  select * into r from public.race_rooms where code=upper(trim(p_code)) for update;
  if not found or r.host is distinct from auth.uid() or r.status<>'lobby' then raise exception 'Yalnız otaq sahibi lobbidə dəyişə bilər'; end if;
  if p_total not in (10,20,30) or p_secs not in (10,15,20) then raise exception 'Yanlış seçim'; end if;
  if (select jsonb_array_length(questions) from public.quiz_banks where id=r.bank_id)<p_total then raise exception 'Bankda kifayət qədər sual yoxdur'; end if;
  update public.race_rooms set total=p_total,secs=p_secs where id=r.id;
  update public.race_players set watch=p_watch where room_id=r.id and user_id=auth.uid();
end $$;

create or replace function public.race_start(p_code text) returns void language plpgsql security definer set search_path='' as $$
declare r public.race_rooms; qs jsonb;
begin
  select * into r from public.race_rooms where code=upper(trim(p_code)) for update;
  if not found or r.host is distinct from auth.uid() then raise exception 'Yalnız otaq sahibi başlada bilər'; end if;
  if r.status<>'lobby' then raise exception 'Yarış artıq başlayıb'; end if;
  if (select count(*) from public.race_players where room_id=r.id and not watch)<2 then raise exception 'Ən azı 2 yarışçı lazımdır'; end if;
  select jsonb_agg(item) into qs from (
    select jsonb_build_object('q',q.value->>'q','o',q.value->'o','c',(q.value->>'c')::int,'level',coalesce((q.value->>'level')::int,2)) item
    from public.quiz_banks b cross join lateral jsonb_array_elements(b.questions) q(value) where b.id=r.bank_id order by random() limit r.total) x;
  if coalesce(jsonb_array_length(qs),0)<>r.total then raise exception 'Kifayət qədər sual yoxdur'; end if;
  update public.race_rooms set questions=qs,status='question',round=1 where id=r.id;
end $$;

create or replace function public._race_tick(p_room uuid) returns void language plpgsql security definer set search_path='' as $$
declare r public.race_rooms; q jsonb; c int; base numeric; first_uid uuid; low int; high int;
begin
  select * into r from public.race_rooms where id=p_room for update;
  if r.status<>'question' then return; end if;
  if now()<r.deadline and exists(select 1 from public.race_players where room_id=r.id and answer is null and not watch) then return; end if;
  q:=r.questions->(r.round-1); c:=(q->>'c')::int;
  base:=case coalesce((q->>'level')::int,2) when 1 then 100 when 3 then 350 else 200 end;
  select user_id into first_uid from public.race_players where room_id=r.id and answer=c and not watch order by answered_at limit 1;
  select min(distance),max(distance) into low,high from public.race_players where room_id=r.id and not watch;
  update public.race_players set
    correct=correct+case when answer=c then 1 else 0 end,
    distance=distance+case when answer=c then round((base+case when user_id=first_uid then 25 else 0 end)
      *case when nitro_armed then 2 else 1 end*case when slowed then 0.5 else 1 end
      *case when distance=low and low<high then 1.5 else 1 end*20/r.total)::int else 0 end,
    streak=case when answer=c then streak+1 else 0 end,
    nitro_count=least(3,nitro_count+case when answer=c and (streak+1)%3=0 then 1 else 0 end),
    nitro_armed=case when answer=c then false else nitro_armed end,
    slowed=false,last_pick=answer,answer=null,answered_at=null
   where room_id=r.id;
  if r.round>=r.total then update public.race_rooms set status='done',deadline=null where id=r.id;
  else update public.race_rooms set status='reveal',deadline=now()+interval '4 seconds' where id=r.id; end if;
end $$;

create or replace function public.race_power(p_code text,p_kind text) returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.race_rooms; me public.race_players; t public.race_players; out jsonb:='null';
begin
  select * into r from public.race_rooms where code=upper(trim(p_code)) for update;
  select * into me from public.race_players where room_id=r.id and user_id=auth.uid() and not watch;
  if me.user_id is null or r.status<>'question' then raise exception 'İndi istifadə etmək olmaz'; end if;
  if p_kind not in ('shield','oil','half') or p_kind=any(me.used) then raise exception 'Artıq istifadə olunub'; end if;
  if p_kind='shield' then update public.race_players set shield=true where room_id=r.id and user_id=me.user_id;
  elsif p_kind='oil' then
    select * into t from public.race_players where room_id=r.id and user_id<>me.user_id and not watch order by distance desc limit 1;
    update public.race_players set slowed=not shield,shield=false where room_id=r.id and user_id=t.user_id;
  else
    select jsonb_agg(i) into out from (select i from generate_series(0,jsonb_array_length(r.questions->(r.round-1)->'o')-1) i
      where i<>(r.questions->(r.round-1)->>'c')::int order by random() limit 2) x;
  end if;
  update public.race_players set used=array_append(used,p_kind) where room_id=r.id and user_id=me.user_id;
  return out;
end $$;

create or replace function public.race_react(p_code text,p_emoji text) returns void language sql security definer set search_path='' as $$
  update public.race_players p set react=p_emoji,react_at=now() from public.race_rooms r
   where r.id=p.room_id and r.code=upper(trim(p_code)) and p.user_id=auth.uid() and p_emoji in ('😎','🔥','😭','👏')
     and (p.react_at is null or p.react_at<now()-interval '2 seconds');
$$;

create or replace function public.race_extra(p_code text) returns jsonb language sql security definer set search_path='' as $$
  select jsonb_build_object('total',r.total,'secs',r.secs,'players',(select jsonb_object_agg(p.user_id,jsonb_build_object(
    'watch',p.watch,'shield',p.shield,'slowed',p.slowed,'used',case when p.user_id=auth.uid() then p.used else '{}' end,
    'react',case when p.react_at>now()-interval '4 seconds' then p.react end)) from public.race_players p where p.room_id=r.id))
  from public.race_rooms r where r.code=upper(trim(p_code))
    and exists(select 1 from public.race_players where room_id=r.id and user_id=auth.uid());
$$;
revoke all on function public._race_room_hook(),public._race_tick(uuid),public.race_setup(text,int,int,boolean),public.race_power(text,text),public.race_react(text,text),public.race_extra(text) from public,anon,authenticated;
grant execute on function public.race_setup(text,int,int,boolean),public.race_power(text,text),public.race_react(text,text),public.race_extra(text) to authenticated;
notify pgrst,'reload schema';
