-- =====================================================================
-- Kollokvium sistemi: dərs cədvəlindən AYRI modul.
--
--   * Admin kollokvium cədvəlini Excel (.xlsx) ilə yükləyir (hər sətir: tələbə + fənn + qrup + tarix + saat + qeyd),
--     brauzer onu yoxlayır, “Dərc et” düyməsi aşağıdakı `publish_colloquium` funksiyasını çağırır.
--   * Hər tələbə yalnız ÖZ kollokvium vaxtlarını görür (`my_colloquium`): giriş etmiş istifadəçinin profilindəki
--     soyad+ad və qrup cədvəldəki tələbə+qrupla uyğunlaşdırılır. Qrup üzrə ümumi cədvəl başqa tələbələrin adı olmadan verilir.
--   * Tələbə adları şəxsi məlumatdır: `colloquium_entries` cədvəlinə birbaşa oxuma yalnız admin üçündür;
--     yazma yalnız SECURITY DEFINER funksiyalarla. Anon heç nə görmür.
--   * Dərs cədvəlinə (`timetable_versions`, `groups`) və profillərə toxunulmur: qruplar sinxronlaşdırılmır.
--   * Köhnə sessiyalar saxlanılır (son 5) və admin onlardan birini bərpa edə bilər.
--
-- Bu fayl 20261012000001_timetable_versions.sql-dən SONRA işə salınır (is_admin() funksiyası tələb olunur).
-- =====================================================================

create table public.colloquium_sessions (
  id            uuid primary key default gen_random_uuid(),
  title         text not null check (char_length(title) between 1 and 120),
  source_name   text check (source_name is null or char_length(source_name) <= 200),
  note          text check (note is null or char_length(note) <= 500),
  entry_count   integer not null check (entry_count >= 0),
  student_count integer not null check (student_count >= 0),
  group_count   integer not null check (group_count >= 0),
  first_date    date,
  last_date     date,
  groups        text[] not null default '{}',
  is_active     boolean not null default false,
  created_by    uuid references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now()
);
create unique index colloquium_sessions_one_active on public.colloquium_sessions (is_active) where is_active;
create index colloquium_sessions_created_idx on public.colloquium_sessions (created_at desc);

create table public.colloquium_entries (
  id           bigint generated always as identity primary key,
  session_id   uuid not null references public.colloquium_sessions (id) on delete cascade,
  shift        smallint check (shift is null or shift in (1, 2)),
  student_name text not null check (char_length(student_name) between 3 and 200),
  student_key  text not null,
  group_code   text not null check (char_length(group_code) between 1 and 30),
  group_key    text not null,
  subject      text not null check (char_length(subject) between 1 and 300),
  -- scheduled: tarix var; teacher: kollokvium müəllim tərəfindən keçiriləcək; pending: tarix hələ təyin olunmayıb
  status       text not null check (status in ('scheduled', 'teacher', 'pending')),
  exam_date    date,
  start_time   text check (start_time is null or start_time ~ '^[0-2][0-9]:[0-5][0-9]$'),
  end_time     text check (end_time is null or end_time ~ '^[0-2][0-9]:[0-5][0-9]$'),
  format       text check (format is null or char_length(format) <= 120),
  message      text check (message is null or char_length(message) <= 300),
  check ((status = 'scheduled') = (exam_date is not null))
);
create index colloquium_entries_student_idx on public.colloquium_entries (session_id, student_key);
create index colloquium_entries_group_idx   on public.colloquium_entries (session_id, group_key);
create index colloquium_entries_date_idx    on public.colloquium_entries (session_id, exam_date);

alter table public.colloquium_sessions enable row level security;
alter table public.colloquium_entries  enable row level security;
revoke all on public.colloquium_sessions from anon, authenticated;
revoke all on public.colloquium_entries  from anon, authenticated;
grant select on public.colloquium_sessions to authenticated;
grant select on public.colloquium_entries  to authenticated;
-- Yalnız admin birbaşa oxuyur (tələbə adları). Tələbələr `my_colloquium()` ilə yalnız öz sətirlərini alır.
create policy colloquium_sessions_select on public.colloquium_sessions for select to authenticated using (public.is_admin());
create policy colloquium_entries_select  on public.colloquium_entries  for select to authenticated using (public.is_admin());
-- insert/update/delete siyasəti və icazəsi yoxdur: yalnız aşağıdakı SECURITY DEFINER funksiyalar.

-- ---------------------------------------------------------------------
-- Azərbaycan hərflərinə həssas olmayan müqayisə açarı: İ/I/ı → i, Ə → e, Ş → s, Ç → c, Ğ → g, Ö → o, Ü → u,
-- kiçik hərf, artıq boşluqlar təkləşir. (Yazılışda “Könül”/“Konul”/“KÖNÜL” eyni sayılır.)
-- ---------------------------------------------------------------------
create or replace function public._ck_fold(p text)
returns text
language sql
immutable
set search_path = ''
as $$
  select btrim(regexp_replace(
    replace(replace(lower(translate(coalesce(p, ''), 'İIıŞşÇçĞğÖöÜüƏə', 'iiissccggoouuee')), chr(775), ''), chr(160), ' '),
    '\s+', ' ', 'g'));
$$;

-- Qrup kodu açarı: “Sİ25-03SB” ilə “Sİ25/03SB” eyni qrupdur.
create or replace function public._ck_group_key(p text)
returns text
language sql
immutable
set search_path = ''
as $$
  select replace(replace(public._ck_fold(p), '-', '/'), ' ', '');
$$;

-- ---------------------------------------------------------------------
-- Sətirlərin strukturunu yoxlayır. Əsl məzmun yoxlaması (toqquşmalar, təkrarlar) Excel yüklənəndə brauzerdə edilir.
-- ---------------------------------------------------------------------
create or replace function public._colloquium_valid(p jsonb)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p is null or jsonb_typeof(p) <> 'array' or jsonb_array_length(p) not between 1 and 30000 then
    return 'invalid-colloquium';
  end if;
  if exists (select 1 from jsonb_array_elements(p) e where jsonb_typeof(e) <> 'object') then
    return 'invalid-colloquium';
  end if;
  if exists (
    select 1
    from jsonb_to_recordset(p) as r(name text, grp text, subject text, shift smallint, status text,
                                    exam_date date, start_time text, end_time text, format text, message text)
    where not coalesce(
      char_length(btrim(r.name)) between 3 and 200
      and char_length(btrim(r.grp)) between 1 and 30
      and char_length(btrim(r.subject)) between 1 and 300
      and (r.shift is null or r.shift in (1, 2))
      and r.status in ('scheduled', 'teacher', 'pending')
      and ((r.status = 'scheduled') = (r.exam_date is not null))
      and (r.start_time is null or r.start_time ~ '^[0-2][0-9]:[0-5][0-9]$')
      and (r.end_time is null or r.end_time ~ '^[0-2][0-9]:[0-5][0-9]$')
      and (r.format is null or char_length(r.format) <= 120)
      and (r.message is null or char_length(r.message) <= 300), false)
  ) then
    return 'invalid-colloquium';
  end if;
  return null;
end;
$$;

-- ---------------------------------------------------------------------
-- Sessiyanı aktiv edir (daxili funksiya).
-- ---------------------------------------------------------------------
create or replace function public._colloquium_activate(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtext('public.colloquium_sessions'));
  if not exists (select 1 from public.colloquium_sessions where id = p_id) then
    raise exception 'session-not-found' using errcode = 'P0002';
  end if;
  update public.colloquium_sessions set is_active = false where is_active and id <> p_id;
  update public.colloquium_sessions set is_active = true where id = p_id and not is_active;
  return jsonb_build_object('id', p_id);
end;
$$;

-- ---------------------------------------------------------------------
-- Admin RPC: yeni kollokvium cədvəli dərc et
-- p_rows: [{name, grp, subject, shift, status, exam_date, start_time, end_time, format, message}, ...]
-- ---------------------------------------------------------------------
create or replace function public.publish_colloquium(p_title text, p_source text, p_note text, p_rows jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_err   text;
  v_id    uuid;
  v_title text := nullif(btrim(left(coalesce(p_title, ''), 120)), '');
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if v_title is null then raise exception 'invalid-colloquium'; end if;
  v_err := public._colloquium_valid(p_rows);
  if v_err is not null then raise exception '%', v_err; end if;

  insert into public.colloquium_sessions (title, source_name, note, entry_count, student_count, group_count, created_by)
  values (v_title, nullif(btrim(left(coalesce(p_source, ''), 200)), ''), nullif(btrim(left(coalesce(p_note, ''), 500)), ''),
          0, 0, 0, (select auth.uid()))
  returning id into v_id;

  insert into public.colloquium_entries
    (session_id, shift, student_name, student_key, group_code, group_key, subject, status, exam_date, start_time, end_time, format, message)
  select v_id, r.shift, btrim(r.name), public._ck_fold(r.name), replace(replace(btrim(r.grp), ' ', ''), '-', '/'), public._ck_group_key(r.grp), btrim(r.subject),
         r.status, r.exam_date, r.start_time, r.end_time, nullif(btrim(r.format), ''), nullif(btrim(r.message), '')
  from jsonb_to_recordset(p_rows) as r(name text, grp text, subject text, shift smallint, status text,
                                       exam_date date, start_time text, end_time text, format text, message text);

  update public.colloquium_sessions s set
    entry_count   = x.entries,
    student_count = x.students,
    group_count   = x.groups,
    first_date    = x.first_date,
    last_date     = x.last_date,
    groups        = x.group_list
  from (
    select count(*)::int as entries,
           count(distinct (student_key, group_key))::int as students,
           count(distinct group_key)::int as groups,
           min(exam_date) as first_date, max(exam_date) as last_date,
           coalesce(array_agg(distinct group_code), '{}') as group_list
    from public.colloquium_entries where session_id = v_id
  ) x
  where s.id = v_id;

  perform public._colloquium_activate(v_id);

  -- Tarixçə: aktivdən başqa son 5 sessiya saxlanılır.
  delete from public.colloquium_sessions
  where not is_active
    and id not in (select id from public.colloquium_sessions order by created_at desc, id limit 5);

  return jsonb_build_object('id', v_id);
end;
$$;

-- ---------------------------------------------------------------------
-- Admin RPC: köhnə sessiyanı bərpa et
-- ---------------------------------------------------------------------
create or replace function public.activate_colloquium_session(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return public._colloquium_activate(p_id);
end;
$$;

-- ---------------------------------------------------------------------
-- Admin RPC: sessiyanı sil (aktiv olmayan)
-- ---------------------------------------------------------------------
create or replace function public.delete_colloquium_session(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtext('public.colloquium_sessions'));
  delete from public.colloquium_sessions where id = p_id and not is_active;
  if not found then raise exception 'session-not-found' using errcode = 'P0002'; end if;
end;
$$;

-- ---------------------------------------------------------------------
-- Tələbə RPC: öz kollokviumlarım + qrupun ümumi cədvəli (başqa tələbələrin adı olmadan).
-- Uyğunlaşdırma: profil soyad+ad cədvəldəki “Soyad Ad Ata adı” sətrinin əvvəli ilə, profil qrupu cədvəl qrupu ilə
-- (Azərbaycan hərflərinə və - / fərqinə həssas olmadan) eyni olmalıdır. Qrupu olmayan istifadəçi heç nə görmür.
-- ---------------------------------------------------------------------
create or replace function public.my_colloquium()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := (select auth.uid());
  v_session public.colloquium_sessions%rowtype;
  v_name    text;
  v_group   text;
  v_mine    jsonb;
  v_grp     jsonb;
begin
  if v_uid is null then raise exception 'login-required' using errcode = '42501'; end if;

  select * into v_session from public.colloquium_sessions where is_active limit 1;
  if not found then
    return jsonb_build_object('session', null, 'hasGroup', false, 'mine', '[]'::jsonb, 'group', '[]'::jsonb);
  end if;

  select public._ck_fold(p.last_name || ' ' || p.first_name), public._ck_group_key(p.group_name)
    into v_name, v_group
  from public.profiles p where p.id = v_uid;

  if v_group is null or v_group = '' or v_name is null or v_name = '' then
    return jsonb_build_object(
      'session', jsonb_build_object('id', v_session.id, 'title', v_session.title, 'note', v_session.note, 'createdAt', v_session.created_at),
      'hasGroup', coalesce(v_group, '') <> '', 'mine', '[]'::jsonb, 'group', '[]'::jsonb);
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
           'subject', e.subject, 'group', e.group_code, 'status', e.status, 'date', e.exam_date,
           'start', e.start_time, 'end', e.end_time, 'format', e.format, 'message', e.message)
         order by e.exam_date nulls last, e.start_time nulls last, e.subject), '[]'::jsonb)
    into v_mine
  from public.colloquium_entries e
  where e.session_id = v_session.id and e.group_key = v_group
    and (e.student_key = v_name or left(e.student_key, length(v_name) + 1) = v_name || ' ');

  select coalesce(jsonb_agg(jsonb_build_object(
           'subject', q.subject, 'status', q.status, 'date', q.exam_date, 'start', q.s, 'end', q.e,
           'format', q.format, 'message', q.message, 'students', q.students)
         order by q.exam_date nulls last, q.s nulls last, q.subject), '[]'::jsonb)
    into v_grp
  from (
    select e.subject, e.status, e.exam_date, min(e.start_time) as s, max(e.end_time) as e,
           max(e.format) as format, max(e.message) as message, count(*) as students
    from public.colloquium_entries e
    where e.session_id = v_session.id and e.group_key = v_group
    group by e.subject, e.status, e.exam_date
  ) q;

  return jsonb_build_object(
    'session', jsonb_build_object('id', v_session.id, 'title', v_session.title, 'note', v_session.note, 'createdAt', v_session.created_at),
    'hasGroup', true, 'mine', v_mine, 'group', v_grp);
end;
$$;

revoke all on function public._ck_fold(text) from public;
revoke all on function public._ck_group_key(text) from public;
revoke all on function public._colloquium_valid(jsonb) from public, anon, authenticated;
revoke all on function public._colloquium_activate(uuid) from public, anon, authenticated;
revoke all on function public.publish_colloquium(text, text, text, jsonb) from public, anon;
revoke all on function public.activate_colloquium_session(uuid) from public, anon;
revoke all on function public.delete_colloquium_session(uuid) from public, anon;
revoke all on function public.my_colloquium() from public, anon;
grant execute on function public.publish_colloquium(text, text, text, jsonb) to authenticated;
grant execute on function public.activate_colloquium_session(uuid) to authenticated;
grant execute on function public.delete_colloquium_session(uuid) to authenticated;
grant execute on function public.my_colloquium() to authenticated;
