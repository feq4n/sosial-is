-- Bilik Yarışı: server-authoritative 20-question multiplayer race.
create table public.race_rooms (
 id uuid primary key default gen_random_uuid(), code text not null unique,
 host uuid not null references auth.users(id) on delete cascade,
 bank_id uuid not null references public.quiz_banks(id) on delete cascade,
 bank_title text not null, status text not null default 'lobby' check(status in ('lobby','question','reveal','done')),
 questions jsonb not null default '[]'::jsonb, round int not null default 0,
 deadline timestamptz, created_at timestamptz not null default now()
);
create table public.race_players (
 room_id uuid not null references public.race_rooms(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 name text not null, avatar text not null default '🏎️', distance int not null default 0,
 correct int not null default 0, answer int, answered_at timestamptz,
 finished_at timestamptz, joined_at timestamptz not null default now(),
 primary key(room_id,user_id)
);
alter table public.race_rooms enable row level security;
alter table public.race_players enable row level security;
revoke all on public.race_rooms,public.race_players from anon,authenticated;

create or replace function public.race_join(p_code text) returns text
language plpgsql security definer set search_path='' as $$
declare r public.race_rooms; uid uuid:=auth.uid(); nm text;
begin
 if uid is null then raise exception 'Daxil olmaq lazımdır'; end if;
 select * into r from public.race_rooms where code=upper(trim(p_code)) for update;
 if not found then raise exception 'Yarış otağı tapılmadı'; end if;
 if exists(select 1 from public.race_players where room_id=r.id and user_id=uid) then return r.code; end if;
 if r.status<>'lobby' then raise exception 'Yarış artıq başlayıb'; end if;
 if (select count(*) from public.race_players where room_id=r.id)>=8 then raise exception 'Otaq doludur'; end if;
 select first_name||' '||left(last_name,1)||'.' into nm from public.profiles where id=uid;
 insert into public.race_players(room_id,user_id,name) values(r.id,uid,coalesce(nm,'Oyunçu'));
 return r.code;
end $$;

create or replace function public.race_create(p_bank uuid) returns text
language plpgsql security definer set search_path='' as $$
declare c text; nm text; bid uuid;
begin
 if auth.uid() is null then raise exception 'Daxil olmaq lazımdır'; end if;
 select id into bid from public.quiz_banks where id=p_bank and jsonb_array_length(questions)>=20;
 if bid is null then raise exception 'Seçilmiş bankda ən azı 20 sual olmalıdır'; end if;
 c:=upper(substr(replace(gen_random_uuid()::text,'-',''),1,6));
 select first_name||' '||left(last_name,1)||'.' into nm from public.profiles where id=auth.uid();
 insert into public.race_rooms(code,host,bank_id,bank_title) select c,auth.uid(),id,title from public.quiz_banks where id=bid;
 insert into public.race_players(room_id,user_id,name) select id,auth.uid(),coalesce(nm,'Oyunçu') from public.race_rooms where code=c;
 return c;
end $$;

create or replace function public.race_start(p_code text) returns void
language plpgsql security definer set search_path='' as $$
declare r public.race_rooms; qs jsonb;
begin
 select * into r from public.race_rooms where code=upper(trim(p_code)) for update;
 if not found or r.host is distinct from auth.uid() then raise exception 'Yalnız otaq sahibi başlada bilər'; end if;
 if r.status<>'lobby' then raise exception 'Yarış artıq başlayıb'; end if;
 if (select count(*) from public.race_players where room_id=r.id)<2 then raise exception 'Ən azı 2 oyunçu lazımdır'; end if;
 select jsonb_agg(x.item order by x.rnd) into qs from (
  select jsonb_build_object('q',q.value->>'q','o',q.value->'o','c',(q.value->>'c')::int,'level',coalesce((q.value->>'level')::int,2)) item,row_number() over(order by random()) rnd
  from public.quiz_banks b cross join lateral jsonb_array_elements(b.questions) q(value) where b.id=r.bank_id order by random() limit 20
 ) x;
 if jsonb_array_length(coalesce(qs,'[]'::jsonb))<>20 then raise exception '20 sual seçilə bilmədi'; end if;
 update public.race_rooms set questions=qs,status='question',round=1,deadline=now()+interval '15 seconds' where id=r.id;
end $$;

create or replace function public.race_answer(p_code text,p_round int,p_pick int) returns void
language plpgsql security definer set search_path='' as $$
declare r public.race_rooms; opt_count int;
begin
 select * into r from public.race_rooms where code=upper(trim(p_code)) for update;
 if not found or r.status<>'question' or r.round<>p_round or now()>r.deadline then raise exception 'Cavab müddəti bitib'; end if;
 if not exists(select 1 from public.race_players where room_id=r.id and user_id=auth.uid()) then raise exception 'Oyunçu tapılmadı'; end if;
 opt_count:=jsonb_array_length(r.questions->(r.round-1)->'o');
 if p_pick<0 or p_pick>=opt_count then raise exception 'Yanlış cavab variantı'; end if;
 update public.race_players set answer=p_pick,answered_at=clock_timestamp() where room_id=r.id and user_id=auth.uid() and answer is null;
 if not found then raise exception 'Cavab artıq göndərilib'; end if;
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
 select user_id into first_uid from public.race_players where room_id=r.id and answer=correct_idx order by answered_at limit 1;
 update public.race_players set
  correct=correct+case when answer=correct_idx then 1 else 0 end,
  distance=distance+case when answer=correct_idx then base+case when user_id=first_uid then 25 else 0 end else 0 end,
  answer=null,answered_at=null
 where room_id=r.id;
 if r.round>=20 then update public.race_rooms set status='done',deadline=null where id=r.id;
 else update public.race_rooms set status='reveal',deadline=now()+interval '2 seconds' where id=r.id; end if;
end $$;
revoke all on function public._race_tick(uuid) from public,anon,authenticated;

create or replace function public.race_state(p_code text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare r public.race_rooms; uid uuid:=auth.uid(); q jsonb;
begin
 select * into r from public.race_rooms where code=upper(trim(p_code));
 if not found or not exists(select 1 from public.race_players where room_id=r.id and user_id=uid) then raise exception 'Yarış otağı tapılmadı'; end if;
 if r.status='question' then perform public._race_tick(r.id); end if;
 select * into r from public.race_rooms where id=r.id;
 if r.status='question' then q:=r.questions->(r.round-1); end if;
 if r.status='reveal' and now()>=r.deadline then
  update public.race_rooms set status='question',round=round+1,deadline=now()+interval '15 seconds' where id=r.id returning * into r;
  q:=r.questions->(r.round-1);
 end if;
 return jsonb_build_object('code',r.code,'status',r.status,'round',r.round,'left',case when r.deadline is null then 0 else greatest(0,ceil(extract(epoch from r.deadline-now()))) end,
  'host',r.host=uid,'bankTitle',r.bank_title,
  'question',case when q is null then null else jsonb_build_object('q',q->'q','o',q->'o','level',coalesce(q->'level','2'::jsonb)) end,
  'players',(select jsonb_agg(jsonb_build_object('id',p.user_id,'name',p.name,'avatar',p.avatar,'distance',p.distance,'correct',p.correct,'answered',p.answer is not null,'me',p.user_id=uid,'finishedAt',p.finished_at) order by p.distance desc,p.correct desc,p.joined_at) from public.race_players p where p.room_id=r.id),
  'result',case when r.status='done' then jsonb_build_object('correct',coalesce((select correct from public.race_players where room_id=r.id and user_id=uid),0),'distance',coalesce((select distance from public.race_players where room_id=r.id and user_id=uid),0),'pick',null) end);
end $$;

create or replace function public.race_leave(p_code text) returns void
language plpgsql security definer set search_path='' as $$
declare r public.race_rooms;
begin
 select * into r from public.race_rooms where code=upper(trim(p_code)) for update;
 if not found then return; end if;
 if r.status='lobby' and r.host=auth.uid() then delete from public.race_rooms where id=r.id;
 elsif r.status='lobby' then delete from public.race_players where room_id=r.id and user_id=auth.uid(); end if;
end $$;
revoke all on function public.race_create(uuid),public.race_join(text),public.race_start(text),public.race_answer(text,int,int),public.race_state(text),public.race_leave(text) from public,anon;
grant execute on function public.race_create(uuid),public.race_join(text),public.race_start(text),public.race_answer(text,int,int),public.race_state(text),public.race_leave(text) to authenticated;
notify pgrst,'reload schema';
