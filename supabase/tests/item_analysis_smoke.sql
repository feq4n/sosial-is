\set ON_ERROR_STOP 1
begin;
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at)
  select ('00000000-0000-0000-0000-' || lpad(g::text, 12, '0'))::uuid, 'ia' || g || '@test.az', '{"first_name":"Test","last_name":"Analiz"}', now()
  from generate_series(901, 921) g;
alter table public.profiles disable trigger user;
update public.profiles set role = 'student' where id in (select id from auth.users where email like 'ia%@t.az');
update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-000000000921';
alter table public.profiles enable trigger user;
insert into public.quiz_banks (id, title, questions) values ('00000000-0000-0000-0000-0000000000aa', 't',
  '[{"id":"q1","q":"1","o":["a","b"],"c":0},{"id":"q2","q":"2","o":["a","b"],"c":0}]');
do $$
declare g int; res jsonb; item jsonb;
begin
  for g in 901..920 loop
    perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-' || lpad(g::text, 12, '0'), true);
    perform public.quiz_sync('00000000-0000-0000-0000-0000000000aa', jsonb_build_array(
      jsonb_build_object('id', gen_random_uuid(), 'q', 'q1', 'ok', true, 'at', 0, 'pick', case when g <= 910 then 'b' else 'a' end),
      jsonb_build_object('id', gen_random_uuid(), 'q', 'q2', 'ok', true, 'at', 0, 'pick', case when g <= 910 then 'b' else 'a' end)));
  end loop;
  begin
    perform public.quiz_item_analysis('00000000-0000-0000-0000-0000000000aa');
    raise exception 'FAIL student access';
  exception when others then
    if sqlerrm <> 'forbidden' then raise; end if;
  end;
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000921', true);
  res := public.quiz_item_analysis('00000000-0000-0000-0000-0000000000aa');
  select x into item from jsonb_array_elements(res) x where x->>'id' = 'q1';
  if (item->>'students')::int <> 20 or (item->'picks'->>'a')::int <> 10 or (item->>'size')::int <> 6
     or (item->>'high')::int <> 6 or (item->>'low')::int <> 0 then raise exception 'FAIL %', item; end if;
  raise notice 'PASS item analysis';
end $$;
rollback;
