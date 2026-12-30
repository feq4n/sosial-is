\set ON_ERROR_STOP on
\set QUIET on
insert into auth.users(id) values('00000000-0000-0000-0000-000000000001');
insert into public.quiz_banks(id,title,questions) select '00000000-0000-0000-0000-0000000000b1','T',
  jsonb_agg(jsonb_build_object('q','s'||i,'o',jsonb_build_array('a','b','c','d'),'c',0)) from generate_series(1,20) i;
select set_config('test.uid','00000000-0000-0000-0000-000000000001',false);
select public.race_create('00000000-0000-0000-0000-0000000000b1') as code \gset
select set_config('test.uid','',false);
select public.race_guest('00000000-0000-0000-0000-0000000000aa','race_join',jsonb_build_object('p_code',:'code','name','Qonaq'));
select set_config('test.uid','00000000-0000-0000-0000-000000000001',false);
select public.race_setup(:'code',10,10,false);
select public.race_set_car(:'code',1);
select public.race_start(:'code');
select public.race_power(:'code','oil');
select public.race_power(:'code','half');
select public.race_react(:'code','🔥');
do $$ declare c text; s jsonb; begin
  select code into c from public.race_rooms limit 1;
  for i in 1..10 loop
    perform set_config('test.uid','00000000-0000-0000-0000-000000000001',false);
    perform public.race_answer(c,i,0);
    perform set_config('test.uid','',false);
    perform public.race_guest('00000000-0000-0000-0000-0000000000aa','race_answer',jsonb_build_object('p_code',c,'p_round',i,'p_pick',1));
    perform set_config('test.uid','00000000-0000-0000-0000-000000000001',false);
    s:=public.race_state(c);
    if s->>'status'='reveal' then update public.race_rooms set deadline=now()-interval '1 second'; perform public.race_state(c); end if;
  end loop;
  if (select status from public.race_rooms)<>'done' then raise exception 'bitmədi'; end if;
  if (select xp from public.race_xp)<>150 then raise exception 'xp %',(select xp from public.race_xp); end if;
  if jsonb_array_length(public.race_me(c)->'ghost')<>10 then raise exception 'ghost'; end if;
  perform public.race_rematch(c);
  perform public.race_set_neon(c,1);
  if public.race_extra(c)->'players'->'00000000-0000-0000-0000-000000000001'->>'neon'<>'1' then raise exception 'neon'; end if;
end $$;
\echo OK
do $$ declare c text; begin
  select code into c from public.race_rooms limit 1;
  perform public.race_start(c);
  perform public.race_leave(c);
  if exists(select 1 from public.race_players where user_id='00000000-0000-0000-0000-000000000001') then raise exception 'çıxış işləmədi'; end if;
end $$;
\echo LEAVE_OK
