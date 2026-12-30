-- Bilik ruleti: 3 oyunçu, biri həmişə düz cavab verir və qalib olur
do $$
declare u uuid[] := array[gen_random_uuid(), gen_random_uuid(), gen_random_uuid()]; i int; bank uuid; c text; r record; st jsonb; ok int;
begin
  for i in 1..3 loop
    insert into auth.users (id, email, raw_user_meta_data) values (u[i], 'duel' || i || '@test.az',
      jsonb_build_object('first_name', (array['Aysel','Murad','Nigar'])[i], 'last_name', 'Test'));
  end loop;
  insert into public.quiz_banks (title, questions) values ('duel', '[{"q":"1+1","o":["2","3","4","5"],"c":0},{"q":"2+2","o":["1","4"],"c":1}]') returning id into bank;
  perform set_config('request.jwt.claim.sub', u[1]::text, true);
  c := public.duel_create(bank, 2);
  begin perform public.duel_start(c); raise exception 'FAIL: tək oyunçu ilə başladı'; exception when others then if sqlerrm like 'FAIL%' then raise; end if; end;
  for i in 2..3 loop perform set_config('request.jwt.claim.sub', u[i]::text, true); perform public.duel_join(c); end loop;
  perform set_config('request.jwt.claim.sub', u[1]::text, true);
  perform public.duel_start(c);
  for i in 1..2 loop
    select * into r from public.duel_rooms where code = c;
    ok := (r.questions->((r.round - 1) % 2)->>'c')::int;
    if (r.questions->((r.round - 1) % 2)->'o'->>ok) not in ('2', '4') then raise exception 'FAIL: variant qarışdırma düzgün cavabı pozdu'; end if;
    perform public.duel_answer(c, i, ok);
    for j in 2..3 loop perform set_config('request.jwt.claim.sub', u[j]::text, true); perform public.duel_answer(c, i, 1 - least(ok, 1)); end loop;
    perform set_config('request.jwt.claim.sub', u[1]::text, true);
    st := public.duel_state(c);
    if st->>'status' <> 'reveal' then raise exception 'FAIL: reveal gözlənilirdi %', st; end if;
    update public.duel_rooms set deadline = now() - interval '1 second' where code = c;
    st := public.duel_state(c);
  end loop;
  if st->>'status' <> 'done' or st->>'xp' <> '20' or not (st->'players'->0->>'winner')::boolean then raise exception 'FAIL: nəticə %', st; end if;
  if (public.quiz_me()->>'xp')::int <> 20 then raise exception 'FAIL: XP'; end if;
  raise notice 'PASS: bilik ruleti';
end $$;
do $$
declare u uuid[]; c text; bank uuid; st jsonb; ok int;
begin
  select array_agg(id order by email) into u from auth.users where email like 'duel%@test.az';
  select id into bank from public.quiz_banks where title = 'duel';
  perform set_config('request.jwt.claim.sub', u[1]::text, true);
  c := public.duel_create(bank, 3);
  perform set_config('request.jwt.claim.sub', u[2]::text, true);
  perform public.duel_join(c);
  perform set_config('request.jwt.claim.sub', u[1]::text, true);
  perform public.duel_start(c);
  select (questions->0->>'c')::int into ok from public.duel_rooms where code = c;
  perform public.duel_use(c, 1, 'risk');
  begin perform public.duel_use(c, 1, 'shield'); raise exception 'FAIL: raundda iki gücləndirici'; exception when others then if sqlerrm like 'FAIL%' then raise; end if; end;
  perform public.duel_answer(c, 1, 1 - least(ok, 1));
  perform set_config('request.jwt.claim.sub', u[2]::text, true);
  perform public.duel_use(c, 1, 'time');
  update public.duel_rooms set deadline = now() - interval '2 seconds' where code = c;
  st := public.duel_state(c);
  if st->>'status' <> 'question' or (st->>'left')::int <> 8 then raise exception 'FAIL: əlavə vaxt %', st; end if;
  perform public.duel_answer(c, 1, ok);
  st := public.duel_state(c);
  if st->>'status' <> 'reveal' or (st->'players'->0->>'lives')::int <> 1 then raise exception 'FAIL: risk %', st; end if;
  update public.duel_rooms set deadline = now() - interval '1 second' where code = c;
  st := public.duel_state(c);
  select (questions->1->>'c')::int into ok from public.duel_rooms where code = c;
  begin perform public.duel_use(c, 2, 'time'); raise exception 'FAIL: təkrar istifadə'; exception when others then if sqlerrm like 'FAIL%' then raise; end if; end;
  perform public.duel_use(c, 2, 'shield');
  perform public.duel_answer(c, 2, 1 - least(ok, 1));
  perform set_config('request.jwt.claim.sub', u[1]::text, true);
  perform public.duel_use(c, 2, 'hint');
  st := public.duel_state(c);
  if jsonb_typeof(st->'hint') <> 'array' or st->'players'->1->>'power' is not null then raise exception 'FAIL: ipucu və gizlilik %', st; end if;
  perform public.duel_answer(c, 2, ok);
  st := public.duel_state(c);
  if (st->'players'->1->>'lives')::int <> 3 then raise exception 'FAIL: qorunma %', st; end if;
  raise notice 'PASS: gücləndiricilər';
end $$;
do $$
declare u uuid[]; c text; bank uuid; st jsonb; ok int;
begin
  select array_agg(id order by email) into u from auth.users where email like 'duel%@test.az';
  select id into bank from public.quiz_banks where title = 'duel';
  perform set_config('request.jwt.claim.sub', u[1]::text, true);
  c := public.duel_create(bank, 3);
  perform set_config('request.jwt.claim.sub', u[2]::text, true);
  perform public.duel_join(c);
  perform set_config('request.jwt.claim.sub', u[1]::text, true);
  perform public.duel_start(c);
  select (questions->0->>'c')::int into ok from public.duel_rooms where code = c;
  begin perform public.duel_use(c, 1, 'aim', 1); raise exception 'FAIL: özünü nişan aldı'; exception when others then if sqlerrm like 'FAIL%' then raise; end if; end;
  perform public.duel_use(c, 1, 'aim', 2);
  perform public.duel_answer(c, 1, ok);
  perform set_config('request.jwt.claim.sub', u[2]::text, true);
  perform public.duel_answer(c, 1, 1 - least(ok, 1));
  st := public.duel_state(c);
  if (st->'players'->1->>'lives')::int <> 1 or (st->'players'->0->>'lives')::int <> 3 then raise exception 'FAIL: nişan dəydi %', st; end if;
  update public.duel_rooms set deadline = now() - interval '1 second' where code = c;
  st := public.duel_state(c);
  select (questions->1->>'c')::int into ok from public.duel_rooms where code = c;
  perform public.duel_use(c, 2, 'aim', 1);
  perform public.duel_answer(c, 2, ok);
  perform set_config('request.jwt.claim.sub', u[1]::text, true);
  perform public.duel_answer(c, 2, ok);
  st := public.duel_state(c);
  if (st->'players'->1->>'lives')::int <> 0 or (st->'players'->0->>'lives')::int <> 3 then raise exception 'FAIL: nişan geri qayıtdı %', st; end if;
  raise notice 'PASS: nişan';
end $$;
do $$
declare u uuid[]; c text; bank uuid; st jsonb; ok int;
begin
  select array_agg(id order by email) into u from auth.users where email like 'duel%@test.az';
  select id into bank from public.quiz_banks where title = 'duel';
  perform set_config('request.jwt.claim.sub', u[1]::text, true);
  c := public.duel_create(bank, 1);
  perform set_config('request.jwt.claim.sub', u[2]::text, true);
  perform public.duel_join(c);
  perform set_config('request.jwt.claim.sub', u[1]::text, true);
  perform public.duel_start(c);
  select (questions->0->>'c')::int into ok from public.duel_rooms where code = c;
  perform public.duel_answer(c, 1, ok);
  perform set_config('request.jwt.claim.sub', u[2]::text, true);
  perform public.duel_answer(c, 1, 1 - least(ok, 1));
  st := public.duel_state(c);
  update public.duel_rooms set deadline = now() - interval '1 second' where code = c;
  st := public.duel_state(c);
  begin perform public.duel_rematch(c); raise exception 'FAIL: sahib olmayan revanş açdı'; exception when others then if sqlerrm like 'FAIL%' then raise; end if; end;
  perform set_config('request.jwt.claim.sub', u[1]::text, true);
  perform public.duel_rematch(c);
  st := public.duel_state(c);
  if st->>'status' <> 'lobby' or jsonb_array_length(st->'players') <> 2 or (st->'players'->0->>'wins')::int <> 1
     or (st->'players'->1->>'lives')::int <> 1 then raise exception 'FAIL: revanş %', st; end if;
  perform public.duel_leave(c);
  perform set_config('request.jwt.claim.sub', u[2]::text, true);
  st := public.duel_state(c);
  if not (st->>'host')::boolean then raise exception 'FAIL: sahiblik keçmədi %', st; end if;
  raise notice 'PASS: revanş';
end $$;
do $$
declare u uuid[]; c text; bank uuid; st jsonb; ok int;
begin
  select array_agg(id order by email) into u from auth.users where email like 'duel%@test.az';
  select id into bank from public.quiz_banks where title = 'duel';
  perform set_config('request.jwt.claim.sub', u[1]::text, true);
  c := public.duel_create(bank, 3);
  perform set_config('request.jwt.claim.sub', u[2]::text, true);
  perform public.duel_join(c);
  perform set_config('request.jwt.claim.sub', u[1]::text, true);
  perform public.duel_start(c);
  select (questions->0->>'c')::int into ok from public.duel_rooms where code = c;
  perform public.duel_use(c, 1, 'risk');
  perform public.duel_answer(c, 1, ok);
  perform set_config('request.jwt.claim.sub', u[2]::text, true);
  perform public.duel_answer(c, 1, ok);
  st := public.duel_state(c);
  if st->>'status' <> 'reveal' or (st->'players'->0->>'lives')::int <> 5 or (st->'players'->1->>'lives')::int <> 3 then
    raise exception 'FAIL: risk +2 can %', st;
  end if;
  raise notice 'PASS: risk +2 can';
end $$;
