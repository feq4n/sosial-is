\set ON_ERROR_STOP on
\set QUIET on
-- race_smoke.sql-dən sonra işə salınır.
select set_config('test.uid','00000000-0000-0000-0000-000000000001',false);
do $$ declare c text; g uuid:='00000000-0000-0000-0000-0000000000cc'; h text:='00000000-0000-0000-0000-000000000001'; x jsonb; begin
  delete from public.race_rooms;
  c:=public.race_create('00000000-0000-0000-0000-0000000000b1');
  perform set_config('test.uid','',false);
  perform public.race_guest(g,'race_join',jsonb_build_object('p_code',c,'name','Qonaq'));
  perform set_config('test.uid',h,false);
  perform public.race_start(c);
  perform public.race_power(c,'oil');
  begin perform public.race_power(c,'oil'); raise exception 'ikinci yağ keçdi'; exception when others then if sqlerrm='ikinci yağ keçdi' then raise; end if; end;
  perform public.race_leave(c);
  if not exists(select 1 from public.race_rooms) then raise exception 'qonaqların otağı silindi'; end if;
  perform set_config('test.uid','',false);
  x:=public.race_guest(g,'race_state',jsonb_build_object('p_code',c));
  if jsonb_array_length(x->'players')<>1 then raise exception 'oyunçu sayı'; end if;
  perform public.race_guest(g,'race_leave',jsonb_build_object('p_code',c));
end $$;
\echo EDGE_OK
