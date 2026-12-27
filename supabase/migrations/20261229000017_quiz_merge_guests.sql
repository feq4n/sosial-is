-- Liderlər cədvəlində eyni adlı qonaqları birləşdirir. Məlumat silinmir.
create or replace function public.quiz_combined_leaderboard(p_token uuid, p_guest uuid, p_period text)
returns table (place bigint, name text, me boolean, xp bigint, solved bigint, accuracy int)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare t timestamp := date_trunc(case when p_period = 'month' then 'month' else 'week' end, now() at time zone 'Asia/Baku');
begin
  -- Daxil olmayan yalnız etibarlı test linki ilə görə bilər
  if auth.uid() is null then perform public._guest_check('tests', p_token); end if;
  if not exists (select 1 from public.quiz_settings where leaderboard) then return; end if;
  return query
  with s as (
    select p.id, p.first_name || ' ' || left(p.last_name, 1) || '.' as name,
      (select count(*) * 10 from public.quiz_xp x where x.user_id = p.id and x.day >= t::date) as xp,
      count(*) as solved, count(*) filter (where e.ok) as correct
    from public.profiles p join public.quiz_events e on e.user_id = p.id and e.verified and e.created_at >= t at time zone 'Asia/Baku'
    where p.role = 'student' group by p.id, p.first_name, p.last_name
    union all
    -- Eyni adlı qonaq qeydləri (yeni telefon/brauzer) bir sətirdə birləşir
    select (array_agg(g.id order by coalesce(g.id = p_guest, false) desc))[1], (array_agg(g.name order by g.created_at desc))[1],
      count(distinct (e.question_id, (e.created_at at time zone 'Asia/Baku')::date)) filter (where e.ok) * 10,
      count(*), count(*) filter (where e.ok)
    from public.quiz_guests g join public.quiz_guest_events e on e.guest_id = g.id and e.created_at >= t at time zone 'Asia/Baku'
    group by regexp_replace(lower(g.name), '[[:space:].]+', '', 'g')),
  r as (select rank() over (order by s.xp desc) as place, s.name, coalesce(s.id = coalesce(auth.uid(), p_guest), false) as me,
      s.xp, s.solved, round(100.0 * s.correct / s.solved)::int as accuracy from s)
  -- İlk 50 və öz yeriniz
  select q.place, q.name, q.me, q.xp, q.solved, q.accuracy from (select r.*, row_number() over (order by r.place, r.name) as n from r) q
  where q.n <= 50 or q.me order by q.n;
end $$;
revoke all on function public.quiz_combined_leaderboard(uuid, uuid, text) from public;
grant execute on function public.quiz_combined_leaderboard(uuid, uuid, text) to anon, authenticated;
notify pgrst, 'reload schema';
