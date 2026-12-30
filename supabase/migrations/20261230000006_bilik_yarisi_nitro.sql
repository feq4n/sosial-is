-- Bilik Yarışı: server-authoritative streak and nitro support.
alter table public.race_players
  add column if not exists streak integer not null default 0,
  add column if not exists nitro_count integer not null default 0,
  add column if not exists nitro_armed boolean not null default false;

create or replace function public.race_nitro(p_code text) returns void
language plpgsql security definer set search_path='' as $$
declare rid uuid;
begin
  select id into rid from public.race_rooms
   where code=upper(trim(p_code)) and status='question' for update;
  if rid is null then raise exception 'Nitro hazırda istifadə edilə bilməz'; end if;
  update public.race_players
     set nitro_count=nitro_count-1, nitro_armed=true
   where room_id=rid and user_id=auth.uid() and nitro_count>0 and not nitro_armed
     and answer is null;
  if not found then raise exception 'Nitro yoxdur və ya artıq aktivdir'; end if;
end $$;

create or replace function public._race_tick(p_room uuid) returns void
language plpgsql security definer set search_path='' as $$
declare r public.race_rooms; q jsonb; correct_idx int; base int; first_uid uuid;
begin
  select * into r from public.race_rooms where id=p_room for update;
  if r.status<>'question' then return; end if;
  if now()<r.deadline and exists(select 1 from public.race_players where room_id=r.id and answer is null) then return; end if;
  q:=r.questions->(r.round-1); correct_idx:=(q->>'c')::int;
  base:=case coalesce((q->>'level')::int,2) when 1 then 100 when 3 then 350 else 200 end;
  select user_id into first_uid from public.race_players
   where room_id=r.id and answer=correct_idx order by answered_at limit 1;

  update public.race_players set
    correct=correct+case when answer=correct_idx then 1 else 0 end,
    distance=distance+case when answer=correct_idx
      then (base+case when user_id=first_uid then 25 else 0 end)*case when nitro_armed then 2 else 1 end
      else 0 end,
    streak=case when answer=correct_idx then streak+1 else 0 end,
    nitro_count=least(3,nitro_count+case when answer=correct_idx and streak=2 then 1 else 0 end),
    nitro_armed=case when answer=correct_idx then false else nitro_armed end,
    answer=null, answered_at=null
   where room_id=r.id;

  if r.round>=20 then
    update public.race_rooms set status='done',deadline=null where id=r.id;
  else
    update public.race_rooms set status='reveal',deadline=now()+interval '2 seconds' where id=r.id;
  end if;
end $$;

create or replace function public.race_state(p_code text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare r public.race_rooms; uid uuid:=auth.uid(); q jsonb;
begin
  select * into r from public.race_rooms where code=upper(trim(p_code));
  if not found or not exists(select 1 from public.race_players where room_id=r.id and user_id=uid) then
    raise exception 'Yarış otağı tapılmadı';
  end if;
  if r.status='question' then perform public._race_tick(r.id); end if;
  select * into r from public.race_rooms where id=r.id;
  if r.status='question' then q:=r.questions->(r.round-1); end if;
  if r.status='reveal' and now()>=r.deadline then
    update public.race_rooms set status='question',round=round+1,deadline=now()+interval '15 seconds'
     where id=r.id returning * into r;
    q:=r.questions->(r.round-1);
  end if;
  return jsonb_build_object(
    'code',r.code,'status',r.status,'round',r.round,
    'left',case when r.deadline is null then 0 else greatest(0,ceil(extract(epoch from r.deadline-now()))) end,
    'host',r.host=uid,'bankTitle',r.bank_title,
    'question',case when q is null then null else jsonb_build_object('q',q->'q','o',q->'o','level',coalesce(q->'level','2'::jsonb)) end,
    'players',(select jsonb_agg(jsonb_build_object(
      'id',p.user_id,'name',p.name,'avatar',p.avatar,'color',null,
      'distance',p.distance,'correct',p.correct,'answered',p.answer is not null,'me',p.user_id=uid,
      'finishedAt',p.finished_at,'streak',p.streak,'nitro',p.nitro_count,'nitroArmed',p.nitro_armed
    ) order by p.distance desc,p.correct desc,p.joined_at) from public.race_players p where p.room_id=r.id),
    'result',case when r.status='done' then jsonb_build_object(
      'correct',coalesce((select correct from public.race_players where room_id=r.id and user_id=uid),0),
      'distance',coalesce((select distance from public.race_players where room_id=r.id and user_id=uid),0),'pick',null) end
  );
end $$;

revoke all on function public.race_nitro(text) from public,anon;
grant execute on function public.race_nitro(text) to authenticated;
notify pgrst,'reload schema';
