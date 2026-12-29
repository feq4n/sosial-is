-- Bilik ruleti: linklə qonaq girişi və heyvan avatarları.
-- Qonaq yalnız mövcud lobbiyə qoşula bilər (yarada və başlada bilməz), XP qazanmır.
alter table public.duel_players
  drop constraint duel_players_user_id_fkey,
  add column avatar text check (avatar in ('🦊','🐺','🐻','🦉','🐯','🐸','🐙','🦈','🦁','🐼','🐨','🐵','🐰','🐱','🐶','🐢','🐧','🦄','🐲','🦅'));

create function public._duel_uid() returns uuid language sql stable set search_path = '' as $$
  select coalesce(auth.uid(), nullif(current_setting('duel.guest', true), '')::uuid)
$$;

-- Mövcud funksiyalarda auth.uid() qonağı da tanıyan _duel_uid() ilə əvəz olunur
do $$
declare f text; d text;
begin
  foreach f in array array['duel_join(text)','duel_state(text)','duel_answer(text,int,int)','duel_use(text,int,text,int)','duel_leave(text)'] loop
    d := pg_get_functiondef(('public.' || f)::regprocedure);
    if position('auth.uid()' in d) = 0 then raise exception 'auth.uid() tapılmadı: %', f; end if;
    d := replace(d, 'auth.uid()', 'public._duel_uid()');
    if f = 'duel_join(text)' then
      if position('coalesce(nm, ''Oyunçu'')' in d) = 0 then raise exception 'duel_join dəyişib'; end if;
      d := replace(d, 'coalesce(nm, ''Oyunçu'')', 'coalesce(nm, nullif(current_setting(''duel.name'', true), ''''), ''Oyunçu'')');
    elsif f = 'duel_state(text)' then
      if position('''name'', p.name,' in d) = 0 then raise exception 'duel_state dəyişib'; end if;
      d := replace(d, '''name'', p.name,', '''avatar'', p.avatar, ''name'', p.name,');
    end if;
    execute d;
  end loop;
end $$;

-- XP mükafatı yalnız hesabı olan rəqiblərə görə hesablanır
do $$
declare d text := pg_get_functiondef('public._duel_tick(uuid)'::regprocedure);
  a text := 'into n from public.duel_players where room_id = r.id';
begin
  if position(a in d) = 0 then raise exception '_duel_tick dəyişib'; end if;
  execute replace(d, a, 'into n from public.duel_players dp join auth.users u on u.id = dp.user_id where dp.room_id = r.id');
end $$;

create function public.duel_avatar(p_code text, p_avatar text) returns void
language sql security definer set search_path = '' as $$
  update public.duel_players p set avatar = p_avatar from public.duel_rooms r
  where r.code = upper(trim(p_code)) and p.room_id = r.id and p.user_id = public._duel_uid() and r.status = 'lobby'
$$;
revoke all on function public.duel_avatar(text,text) from public, anon;
grant execute on function public.duel_avatar(text,text) to authenticated;

-- Qonağın tək giriş nöqtəsi. p_key brauzerdə saxlanan gizli açardır.
create function public.duel_guest(p_key uuid, p_action text, p_code text, p_args jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare nm text := left(trim(regexp_replace(coalesce(p_args->>'name', ''), '[[:cntrl:][:space:]]+', ' ', 'g')), 20); res jsonb := 'null';
begin
  if p_key is null or auth.uid() is not null then raise exception 'Qonaq girişi mümkün deyil'; end if;
  perform set_config('duel.guest', md5('duel:' || p_key)::uuid::text, true);
  if p_action = 'join' then
    if char_length(nm) < 2 then raise exception 'Ad ən azı 2 hərf olmalıdır'; end if;
    perform set_config('duel.name', nm || ' (qonaq)', true);
    res := to_jsonb(public.duel_join(p_code));
  elsif p_action = 'state' then res := public.duel_state(p_code);
  elsif p_action = 'answer' then perform public.duel_answer(p_code, (p_args->>'round')::int, (p_args->>'pick')::int);
  elsif p_action = 'use' then perform public.duel_use(p_code, (p_args->>'round')::int, p_args->>'power', (p_args->>'target')::int);
  elsif p_action = 'avatar' then perform public.duel_avatar(p_code, p_args->>'avatar');
  elsif p_action = 'leave' then perform public.duel_leave(p_code);
  else raise exception 'Naməlum əməliyyat';
  end if;
  return res;
end $$;
revoke all on function public.duel_guest(uuid,text,text,jsonb) from public;
grant execute on function public.duel_guest(uuid,text,text,jsonb) to anon;

-- Qonaqlara XP yazılmır və qonaq rəqiblər XP mükafatını artırmır
create function public._duel_wins_guard() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from auth.users where id = new.user_id) then return null; end if;
  return new;
end $$;
revoke all on function public._duel_wins_guard() from public, anon, authenticated;
create trigger duel_wins_guard before insert on public.duel_wins for each row execute function public._duel_wins_guard();
notify pgrst, 'reload schema';
