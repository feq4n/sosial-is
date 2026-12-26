-- Qrup reytinqi. Aktivləşdirmək üçün: update public.quiz_settings set leaderboard = true;
create table public.quiz_settings (
  id boolean primary key default true check (id),
  leaderboard boolean not null default false
);
insert into public.quiz_settings default values;
alter table public.quiz_settings enable row level security;
revoke all on public.quiz_settings from anon, authenticated;

create or replace function public.quiz_leaderboard(p_period text)
returns table (place bigint, name text, me boolean, xp bigint, solved bigint, accuracy int)
language sql stable security definer set search_path = '' as $$
  with since as (
    select date_trunc(case when p_period = 'month' then 'month' else 'week' end, now() at time zone 'Asia/Baku') as t
  ), mates as (
    select p.id, p.first_name || ' ' || left(p.last_name, 1) || '.' as name
    from public.profiles p
    join public.profiles mine on mine.id = auth.uid() and mine.group_name = p.group_name
    where p.role = 'student' and coalesce(mine.group_name, '') <> ''
      and exists (select 1 from public.quiz_settings where leaderboard)
  ), scores as (
    select m.id, m.name,
      (select count(*) * 10 from public.quiz_xp x, since s where x.user_id = m.id and x.day >= s.t::date) as xp,
      count(e.id) as solved, count(e.id) filter (where e.ok) as correct
    from mates m
    left join public.quiz_events e on e.user_id = m.id and e.verified
      and e.created_at >= (select t at time zone 'Asia/Baku' from since)
    group by m.id, m.name
  )
  select rank() over (order by xp desc), name, id = auth.uid(), xp, solved,
         coalesce(round(100.0 * correct / nullif(solved, 0)), 0)::int
  from scores where solved > 0 order by 1, 2 limit 50
$$;
revoke all on function public.quiz_leaderboard(text) from public, anon;
grant execute on function public.quiz_leaderboard(text) to authenticated;
