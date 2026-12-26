create table public.exam_sessions (
  id            uuid primary key default gen_random_uuid(),
  title         text not null check (char_length(title) between 1 and 120),
  source_name   text check (source_name is null or char_length(source_name) <= 200),
  note          text check (note is null or char_length(note) <= 500),
  entry_count   integer not null default 0,
  student_count integer not null default 0,
  group_count   integer not null default 0,
  first_date    date,
  last_date     date,
  groups        text[] not null default '{}',
  is_active     boolean not null default false,
  created_by    uuid references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now()
);
create unique index exam_sessions_one_active on public.exam_sessions (is_active) where is_active;

create table public.exam_entries (
  id           bigint generated always as identity primary key,
  session_id   uuid not null references public.exam_sessions (id) on delete cascade,
  student_name text not null check (char_length(student_name) between 3 and 200),
  student_key  text not null,
  group_code   text not null check (char_length(group_code) between 1 and 30),
  group_key    text not null,
  subject      text not null check (char_length(subject) between 1 and 300),
  exam_date    date,
  start_time   text check (start_time is null or start_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  end_time     text check (end_time is null or end_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  format       text check (format is null or char_length(format) <= 120),
  place        text check (place is null or char_length(place) <= 120)
);
create index exam_entries_student_idx on public.exam_entries (session_id, group_key, student_key);
create index exam_entries_date_idx on public.exam_entries (session_id, exam_date);

create table public.exam_links (
  user_id     uuid primary key references public.profiles (id) on delete cascade,
  group_key   text not null,
  student_key text not null,
  linked_by   uuid references public.profiles (id) on delete set null,
  linked_at   timestamptz not null default now()
);
create index exam_links_student_idx on public.exam_links (group_key, student_key);

alter table public.exam_sessions enable row level security;
alter table public.exam_entries enable row level security;
alter table public.exam_links enable row level security;
revoke all on public.exam_sessions, public.exam_entries, public.exam_links from anon, authenticated;
grant select on public.exam_sessions, public.exam_entries, public.exam_links to authenticated;
create policy exam_sessions_select on public.exam_sessions for select to authenticated using (public.is_admin());
create policy exam_entries_select on public.exam_entries for select to authenticated using (public.is_admin());
create policy exam_links_select on public.exam_links for select to authenticated using (public.is_admin());

create or replace function public._exam_require_admin()
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not coalesce(public.is_admin(), false) then raise exception 'forbidden' using errcode = '42501'; end if;
end;
$$;

create or replace function public._exam_refresh(p_session uuid)
returns void language sql security definer set search_path = '' as $$
  update public.exam_sessions s set
    entry_count = x.entries, student_count = x.students, group_count = x.group_total,
    first_date = x.first_date, last_date = x.last_date, groups = x.group_list
  from (
    select count(*)::int as entries,
           count(distinct (group_key, student_key))::int as students,
           count(distinct group_key)::int as group_total,
           min(exam_date) as first_date, max(exam_date) as last_date,
           coalesce(array_agg(distinct group_code), '{}') as group_list
    from public.exam_entries where session_id = p_session
  ) x
  where s.id = p_session;
$$;

create or replace function public._exam_activate(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtext('public.exam_sessions'));
  if not exists (select 1 from public.exam_sessions where id = p_id) then
    raise exception 'exam-session-not-found' using errcode = 'P0002';
  end if;
  update public.exam_sessions set is_active = false where is_active and id <> p_id;
  update public.exam_sessions set is_active = true where id = p_id and not is_active;
end;
$$;

create or replace function public.publish_exams(p_title text, p_source text, p_note text, p_rows jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_title text := nullif(btrim(left(coalesce(p_title, ''), 120)), '');
begin
  perform public._exam_require_admin();
  if v_title is null or p_rows is null or jsonb_typeof(p_rows) <> 'array' then
    raise exception 'invalid-exams';
  end if;
  if jsonb_array_length(p_rows) not between 1 and 30000 then raise exception 'invalid-exams'; end if;
  if exists (
    select 1 from jsonb_to_recordset(p_rows) as r(name text, grp text, subject text, start_time text, end_time text)
    where not coalesce(
      char_length(btrim(r.name)) between 3 and 200
      and char_length(btrim(r.grp)) between 1 and 30
      and char_length(btrim(r.subject)) between 1 and 300
      and ((r.start_time is null and r.end_time is null) or r.start_time < r.end_time), false)
  ) then
    raise exception 'invalid-exams';
  end if;
  perform pg_advisory_xact_lock(hashtext('public.exam_sessions'));

  insert into public.exam_sessions (title, source_name, note, created_by)
  values (v_title, nullif(btrim(left(coalesce(p_source, ''), 200)), ''), nullif(btrim(left(coalesce(p_note, ''), 500)), ''), (select auth.uid()))
  returning id into v_id;

  insert into public.exam_entries
    (session_id, student_name, student_key, group_code, group_key, subject, exam_date, start_time, end_time, format, place)
  select v_id, btrim(r.name), public._ck_fold(r.name), replace(replace(btrim(r.grp), ' ', ''), '-', '/'), public._ck_group_key(r.grp),
         btrim(r.subject), r.exam_date, r.start_time, r.end_time, nullif(btrim(r.format), ''), nullif(btrim(r.place), '')
  from jsonb_to_recordset(p_rows) as r(name text, grp text, subject text, exam_date date, start_time text, end_time text, format text, place text);

  perform public._exam_refresh(v_id);
  perform public._exam_activate(v_id);
  delete from public.exam_sessions
  where not is_active and id not in (select id from public.exam_sessions order by created_at desc, id limit 5);
  return jsonb_build_object('id', v_id);
end;
$$;

create or replace function public.activate_exam_session(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public._exam_require_admin();
  perform public._exam_activate(p_id);
end;
$$;

create or replace function public.delete_exam_session(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public._exam_require_admin();
  perform pg_advisory_xact_lock(hashtext('public.exam_sessions'));
  delete from public.exam_sessions where id = p_id and not is_active;
  if not found then raise exception 'exam-session-not-found' using errcode = 'P0002'; end if;
end;
$$;

create or replace function public._exam_identity(p_uid uuid, p_session uuid)
returns table (state text, group_key text, student_key text)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_link public.exam_links%rowtype;
  v_roster public.student_roster%rowtype;
  v_person text;
  v_keys text[];
begin
  select * into v_link from public.exam_links l where l.user_id = p_uid;
  if found then
    return query select 'matched'::text, v_link.group_key, v_link.student_key;
    return;
  end if;
  select * into v_roster from public.student_roster r where r.claimed_by = p_uid;
  if not found then
    return query select 'unverified'::text, null::text, null::text;
    return;
  end if;
  v_person := public._ck_person_key(v_roster.full_key);
  if (select count(*) from public.student_roster r
      where r.group_key = v_roster.group_key and public._ck_person_key(r.full_key) = v_person) > 1 then
    return query select 'ambiguous'::text, null::text, null::text;
    return;
  end if;
  select array_agg(distinct e.student_key) into v_keys
  from public.exam_entries e
  where e.session_id = p_session and e.group_key = v_roster.group_key and public._ck_person_key(e.student_key) = v_person
    and not exists (select 1 from public.exam_links l where l.group_key = e.group_key and l.student_key = e.student_key);
  if v_roster.full_key = any (coalesce(v_keys, '{}')) then
    return query select 'matched'::text, v_roster.group_key, v_roster.full_key;
  elsif coalesce(array_length(v_keys, 1), 0) = 1 then
    return query select 'matched'::text, v_roster.group_key, v_keys[1];
  elsif coalesce(array_length(v_keys, 1), 0) > 1 then
    return query select 'ambiguous'::text, null::text, null::text;
  else
    return query select 'missing'::text, null::text, null::text;
  end if;
end;
$$;

create or replace function public.my_exams()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_s public.exam_sessions%rowtype;
  v_i record;
  v_items jsonb;
  v_student jsonb;
begin
  if v_uid is null then raise exception 'login-required' using errcode = '42501'; end if;
  select * into v_s from public.exam_sessions where is_active limit 1;
  if not found then
    return jsonb_build_object('session', null, 'state', null, 'student', null, 'items', '[]'::jsonb);
  end if;
  select * into v_i from public._exam_identity(v_uid, v_s.id);
  select coalesce(jsonb_agg(jsonb_build_object(
           'subject', e.subject, 'date', e.exam_date, 'start', e.start_time, 'end', e.end_time, 'format', e.format, 'place', e.place)
         order by e.exam_date nulls last, e.start_time nulls last, e.subject), '[]'::jsonb),
         case when count(*) > 0 then jsonb_build_object('name', min(e.student_name), 'group', min(e.group_code)) end
    into v_items, v_student
  from public.exam_entries e
  where e.session_id = v_s.id and e.group_key = v_i.group_key and e.student_key = v_i.student_key;
  return jsonb_build_object(
    'session', jsonb_build_object('id', v_s.id, 'title', v_s.title, 'note', v_s.note),
    'state', case when v_i.state = 'matched' and v_student is null then 'missing' else v_i.state end,
    'student', v_student, 'items', v_items);
end;
$$;

create or replace function public.admin_update_exam_entry(
  p_id bigint, p_date date, p_start text, p_end text, p_format text, p_place text, p_apply_group boolean default false)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_e public.exam_entries%rowtype;
  v_n integer;
begin
  perform public._exam_require_admin();
  perform pg_advisory_xact_lock(hashtext('public.exam_sessions'));
  select * into v_e from public.exam_entries where id = p_id;
  if not found then raise exception 'exam-entry-not-found' using errcode = 'P0002'; end if;
  if (p_start is null) <> (p_end is null) or (p_start is not null and (p_date is null or p_start >= p_end)) then
    raise exception 'invalid-exams';
  end if;
  update public.exam_entries e set
    exam_date = p_date, start_time = p_start, end_time = p_end,
    format = nullif(btrim(coalesce(p_format, '')), ''), place = nullif(btrim(coalesce(p_place, '')), '')
  where e.session_id = v_e.session_id
    and (case when p_apply_group
      then e.group_key = v_e.group_key and e.subject = v_e.subject
        and e.exam_date is not distinct from v_e.exam_date and e.start_time is not distinct from v_e.start_time
      else e.id = p_id end);
  get diagnostics v_n = row_count;
  perform public._exam_refresh(v_e.session_id);
  return v_n;
end;
$$;

create or replace function public.admin_delete_exam_entry(p_id bigint)
returns void language plpgsql security definer set search_path = '' as $$
declare v_session uuid;
begin
  perform public._exam_require_admin();
  perform pg_advisory_xact_lock(hashtext('public.exam_sessions'));
  delete from public.exam_entries where id = p_id returning session_id into v_session;
  if v_session is null then raise exception 'exam-entry-not-found' using errcode = 'P0002'; end if;
  perform public._exam_refresh(v_session);
end;
$$;

create or replace function public.exam_students_admin(p_session uuid, p_group text, p_query text, p_only text default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_q text := public._ck_fold(p_query);
  v_g text := nullif(public._ck_group_key(p_group), '');
  v_res jsonb;
begin
  perform public._exam_require_admin();
  with base as (
    select min(e.id) as id, min(e.student_name) as name, min(e.group_code) as grp, e.group_key, e.student_key, count(*)::int as entries,
           (count(*) over (partition by e.group_key, public._ck_person_key(e.student_key)))::int as same_name
    from public.exam_entries e where e.session_id = p_session
    group by e.group_key, e.student_key
  ), full_base as (
    select b.*, (select p.email from public.exam_links l join public.profiles p on p.id = l.user_id
                 where l.group_key = b.group_key and l.student_key = b.student_key limit 1) as linked_email
    from base b
  ), picked as (
    select * from full_base b
    where (v_g is null or b.group_key = v_g)
      and (v_q = '' or strpos(b.student_key, v_q) > 0)
      and (p_only is distinct from 'same' or b.same_name > 1)
      and (p_only is distinct from 'linked' or b.linked_email is not null)
    order by b.grp, b.name
    limit 101
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', p.id, 'name', p.name, 'group', p.grp, 'groupKey', p.group_key, 'studentKey', p.student_key,
           'entries', p.entries, 'sameName', p.same_name, 'linkedEmail', p.linked_email) order by p.grp, p.name), '[]'::jsonb)
    into v_res from picked p;
  return v_res;
end;
$$;

create or replace function public.admin_link_exam_student(p_group_key text, p_student_key text, p_email text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_uid uuid;
begin
  perform public._exam_require_admin();
  select id into v_uid from public.profiles where lower(email) = lower(btrim(coalesce(p_email, ''))) limit 1;
  if v_uid is null then raise exception 'exam-account-not-found' using errcode = 'P0002'; end if;
  if not exists (select 1 from public.exam_entries e join public.exam_sessions s on s.id = e.session_id and s.is_active
                 where e.group_key = p_group_key and e.student_key = p_student_key) then
    raise exception 'exam-student-not-found' using errcode = 'P0002';
  end if;
  delete from public.exam_links where group_key = p_group_key and student_key = p_student_key;
  insert into public.exam_links (user_id, group_key, student_key, linked_by)
  values (v_uid, p_group_key, p_student_key, (select auth.uid()))
  on conflict (user_id) do update
    set group_key = excluded.group_key, student_key = excluded.student_key, linked_by = excluded.linked_by, linked_at = now();
end;
$$;

create or replace function public.admin_unlink_exam_student(p_group_key text, p_student_key text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public._exam_require_admin();
  delete from public.exam_links where group_key = p_group_key and student_key = p_student_key;
end;
$$;

revoke all on function public._exam_require_admin() from public, anon, authenticated;
revoke all on function public._exam_refresh(uuid) from public, anon, authenticated;
revoke all on function public._exam_activate(uuid) from public, anon, authenticated;
revoke all on function public._exam_identity(uuid, uuid) from public, anon, authenticated;
do $$
declare f text;
begin
  foreach f in array array[
    'publish_exams(text, text, text, jsonb)', 'activate_exam_session(uuid)', 'delete_exam_session(uuid)', 'my_exams()',
    'admin_update_exam_entry(bigint, date, text, text, text, text, boolean)', 'admin_delete_exam_entry(bigint)',
    'exam_students_admin(uuid, text, text, text)', 'admin_link_exam_student(text, text, text)', 'admin_unlink_exam_student(text, text)']
  loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
