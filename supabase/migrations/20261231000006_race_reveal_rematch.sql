-- Raunddan sonra düzgün cavab və eyni otaqda revanş.
alter table public.race_players add column if not exists last_pick int;
-- Raundun iki dəfə keçməsi və Nitro (hər 3 ardıcıl düzgün cavab) düzəlişi.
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
    nitro_count=least(3,nitro_count+case when answer=correct_idx and (streak+1)%3=0 then 1 else 0 end),
    nitro_armed=case when answer=correct_idx then false else nitro_armed end,
    last_pick=answer, answer=null, answered_at=null
   where room_id=r.id;

  if r.round>=20 then
    update public.race_rooms set status='done',deadline=null where id=r.id;
  else
    update public.race_rooms set status='reveal',deadline=now()+interval '4 seconds' where id=r.id;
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
    -- Paralel sorğular raundu iki dəfə irəli çəkməsin: şərt UPDATE daxilində yenidən yoxlanır.
    update public.race_rooms set status='question',round=round+1,deadline=now()+interval '15 seconds'
     where id=r.id and status='reveal' and deadline<=now();
    select * into r from public.race_rooms where id=r.id;
    if r.status='question' then q:=r.questions->(r.round-1); end if;
  end if;
  return jsonb_build_object(
    'code',r.code,'status',r.status,'round',r.round,
    'left',case when r.deadline is null then 0 else greatest(0,ceil(extract(epoch from r.deadline-now()))) end,
    'host',r.host=uid,
    'last',case when r.status in ('reveal','done') then jsonb_build_object(
      'q',r.questions->(r.round-1)->>'q',
      'answer',r.questions->(r.round-1)->'o'->>((r.questions->(r.round-1)->>'c')::int),
      'ok',coalesce((select last_pick=(r.questions->(r.round-1)->>'c')::int from public.race_players where room_id=r.id and user_id=uid),false)) end,'bankTitle',r.bank_title,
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

notify pgrst,'reload schema';
create or replace function public.race_rematch(p_code text) returns void
language plpgsql security definer set search_path='' as $$
declare r public.race_rooms;
begin
  select * into r from public.race_rooms where code=upper(trim(p_code)) for update;
  if not found or r.host is distinct from auth.uid() then raise exception 'Revanşı yalnız otaq sahibi başlada bilər'; end if;
  if r.status<>'done' then raise exception 'Yarış hələ bitməyib'; end if;
  update public.race_players set distance=0,correct=0,streak=0,nitro_count=0,nitro_armed=false,answer=null,answered_at=null,last_pick=null,finished_at=null where room_id=r.id;
  update public.race_rooms set status='lobby',round=0,questions='[]'::jsonb,deadline=null where id=r.id;
end $$;
revoke all on function public.race_rematch(text) from public,anon;
grant execute on function public.race_rematch(text) to authenticated;
notify pgrst,'reload schema';
