-- Daxil olmuş tələbələr testləri menyudan görür; qonaqlar yalnız bölmə linki ilə.
drop function public.get_quiz(uuid);
alter table public.quiz_banks drop column share_token;
drop policy quiz_read on public.quiz_banks;
create policy quiz_read on public.quiz_banks for select to authenticated using (true);

create table public.guest_links (
  section text primary key check (section in ('tests','exams')),
  token uuid not null default gen_random_uuid()
);
insert into public.guest_links (section) values ('tests'), ('exams');
alter table public.guest_links enable row level security;
revoke all on public.guest_links from anon, authenticated;
grant select, update (token) on public.guest_links to authenticated;
create policy guest_links_admin on public.guest_links for all to authenticated using (public.is_admin()) with check (public.is_admin());

create function public._guest_check(p_section text, p_token uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.guest_links where section = p_section and token = p_token) then
    raise exception 'bad-link' using errcode = '42501';
  end if;
end $$;

create function public.guest_quizzes(p_token uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public._guest_check('tests', p_token);
  return (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'title', title, 'questions', questions) order by created_at desc), '[]'::jsonb) from public.quiz_banks);
end $$;

create function public.guest_exam_groups(p_token uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public._guest_check('exams', p_token);
  return (select coalesce(to_jsonb(s.groups), '[]'::jsonb) from public.exam_sessions s where s.is_active);
end $$;

create function public.guest_exam_search(p_token uuid, p_group text, p_query text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_q text := public._ck_fold(p_query);
begin
  perform public._guest_check('exams', p_token);
  if char_length(v_q) < 3 then return '[]'::jsonb; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name) order by x.name), '[]'::jsonb) from (
    select min(e.id) as id, min(e.student_name) as name from public.exam_entries e
    join public.exam_sessions s on s.id = e.session_id and s.is_active
    where e.group_key = public._ck_group_key(p_group) and strpos(e.student_key, v_q) > 0
    group by e.student_key order by 2 limit 8) x);
end $$;

create function public.guest_exams(p_token uuid, p_group text, p_name text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public._guest_check('exams', p_token);
  return (select coalesce(jsonb_agg(jsonb_build_object('subject', e.subject, 'date', e.exam_date, 'start', e.start_time, 'end', e.end_time, 'format', e.format, 'place', e.place)
      order by e.exam_date nulls last, e.start_time nulls last, e.subject), '[]'::jsonb)
    from public.exam_entries e join public.exam_sessions s on s.id = e.session_id and s.is_active
    where e.group_key = public._ck_group_key(p_group) and e.student_name = p_name);
end $$;

revoke all on function public._guest_check(text, uuid) from public, anon, authenticated;
grant execute on function public.guest_quizzes(uuid), public.guest_exam_groups(uuid), public.guest_exam_search(uuid, text, text), public.guest_exams(uuid, text, text) to anon, authenticated;
