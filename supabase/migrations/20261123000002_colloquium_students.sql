-- =====================================================================
-- Kollokvium: TƏLƏBƏ SİYAHISI və dəqiq uyğunlaşdırma.
--
-- Problem (20261123000001): tələbə profildəki soyad+ad və qrupla cədvəl sətirlərinin «əvvəli» ilə uyğunlaşdırılırdı.
--   1) Eyni qrupda eyni soyad+ad, fərqli ata adı olan iki tələbə bir-birinin vaxtlarını görürdü.
--   2) Profildə qrup seçə bilməyən tələbə (DM, DTS, FTM, MKTT, Rəng, TİT, TMTT… qrupları dərs cədvəlində yoxdur)
--      heç nə görmürdü.
--
-- Həll:
--   * `colloquium_students`: cədvəldəki hər tələbə (ad + ata adı + qrup) dərc zamanı BİR DƏFƏ yazılır.
--   * `colloquium_links`: giriş etmiş hesab ↔ konkret tələbə (ata adı daxil). Əlaqə ya avtomatik (profil adı və qrupu
--     qrupda cəmi BİR tələbə ilə üst-üstə düşəndə), ya da tələbənin özünün seçimi ilə qurulur.
--   * `my_colloquium()` yalnız əlaqəli tələbənin sətirlərini TAM bərabərliklə (ata adı daxil) qaytarır.
--   * Əlaqəsi olmayan istifadəçi qrupu seçir və soyadını yazıb özünü tapır (`search_colloquium_students`):
--     ən çox 8 nəticə, ən azı 3 hərf; siyahının hamısı göstərilmir.
--   * Admin: tələbə siyahısı, eyni ad-soyadlı tələbələr, hansı tələbənin hesabı bağlıdır, əlaqəni sıfırlama.
--
-- Bu fayl 20261123000001_colloquium.sql-dən SONRA işə salınır. Profillərə, `groups` və dərs cədvəlinə toxunmur.
-- =====================================================================

create table public.colloquium_students (
  id              bigint generated always as identity primary key,
  session_id      uuid not null references public.colloquium_sessions (id) on delete cascade,
  student_name    text not null check (char_length(student_name) between 3 and 200),
  student_key     text not null,
  group_code      text not null check (char_length(group_code) between 1 and 30),
  group_key       text not null,
  shift           smallint check (shift is null or shift in (1, 2)),
  entry_count     integer not null check (entry_count >= 0),
  scheduled_count integer not null check (scheduled_count >= 0),
  unique (session_id, group_key, student_key)
);
create index colloquium_students_group_idx on public.colloquium_students (session_id, group_key);

-- student_key NULL = istifadəçi «bu mən deyiləm» deyib: avtomatik uyğunlaşdırma bir də işləmir, seçim açılır.
create table public.colloquium_links (
  user_id      uuid primary key references public.profiles (id) on delete cascade,
  group_key    text,
  student_key  text,
  student_name text,
  manual       boolean not null default false,
  linked_at    timestamptz not null default now(),
  check ((group_key is null) = (student_key is null))
);
create index colloquium_links_student_idx on public.colloquium_links (group_key, student_key);

alter table public.colloquium_students enable row level security;
alter table public.colloquium_links    enable row level security;
revoke all on public.colloquium_students from anon, authenticated;
revoke all on public.colloquium_links    from anon, authenticated;
grant select on public.colloquium_students to authenticated;
grant select on public.colloquium_links    to authenticated;
create policy colloquium_students_select on public.colloquium_students for select to authenticated using (public.is_admin());
create policy colloquium_links_select     on public.colloquium_links     for select to authenticated using (public.is_admin());
-- insert/update/delete siyasəti yoxdur: yalnız SECURITY DEFINER funksiyalar.

-- Mövcud sessiyalar üçün siyahını sətirlərdən doldur.
insert into public.colloquium_students (session_id, student_name, student_key, group_code, group_key, shift, entry_count, scheduled_count)
select e.session_id, (array_agg(e.student_name order by e.id))[1], e.student_key, (array_agg(e.group_code order by e.id))[1], e.group_key, (array_agg(e.shift order by e.id))[1],
       count(*)::int, (count(*) filter (where e.status = 'scheduled'))::int
from public.colloquium_entries e
group by e.session_id, e.group_key, e.student_key;

-- «Soyad Ad» açarı (ata adı olmadan): eyni ad-soyadlı tələbələri tapmaq üçün.
create or replace function public._ck_person_key(p text)
returns text
language sql
immutable
set search_path = ''
as $$
  select btrim(split_part(coalesce(p, ''), ' ', 1) || ' ' || split_part(coalesce(p, ''), ' ', 2));
$$;
revoke all on function public._ck_person_key(text) from public;

-- ---------------------------------------------------------------------
-- Dərc: sətirlərə əlavə olaraq tələbə siyahısını da yazır (əvvəlki funksiyanın tam əvəzi).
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

  -- Tələbə siyahısı: hər (qrup, ad+ata adı) BİR sətir; ad fərqli yazılıbsa faylda ilk rast gəlinən yazılış göstərilir.
  insert into public.colloquium_students (session_id, student_name, student_key, group_code, group_key, shift, entry_count, scheduled_count)
  select v_id, (array_agg(e.student_name order by e.id))[1], e.student_key, (array_agg(e.group_code order by e.id))[1], e.group_key, (array_agg(e.shift order by e.id))[1],
         count(*)::int, (count(*) filter (where e.status = 'scheduled'))::int
  from public.colloquium_entries e
  where e.session_id = v_id
  group by e.group_key, e.student_key;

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

  delete from public.colloquium_sessions
  where not is_active
    and id not in (select id from public.colloquium_sessions order by created_at desc, id limit 5);

  return jsonb_build_object('id', v_id);
end;
$$;

-- ---------------------------------------------------------------------
-- Tələbə RPC: öz kollokviumlarım. Əvvəlki imza saxlanılır (parametrsiz), cavab genişlənir:
--   identity.state = 'matched'  → mine/group dolu; identity: {id, name, group, manual}
--   identity.state = 'choose'   → tələbə özünü seçməlidir; groups (qrup kodları), defaults {group, query}
-- Avtomatik əlaqə yalnız profil adı və qrupu qrupda TAM BİR tələbə ilə üst-üstə düşəndə qurulur.
-- ---------------------------------------------------------------------
create or replace function public.my_colloquium()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := (select auth.uid());
  v_session public.colloquium_sessions%rowtype;
  v_sessj   jsonb;
  v_name    text;
  v_last    text;
  v_group   text;
  v_link    public.colloquium_links%rowtype;
  v_stu     public.colloquium_students%rowtype;
  v_manual  boolean := false;
  v_n       integer;
  v_mine    jsonb;
  v_grp     jsonb;
  v_groups  jsonb;
  v_sugg    text;
begin
  if v_uid is null then raise exception 'login-required' using errcode = '42501'; end if;

  select * into v_session from public.colloquium_sessions where is_active limit 1;
  if not found then
    return jsonb_build_object('session', null, 'identity', null, 'mine', '[]'::jsonb, 'group', '[]'::jsonb);
  end if;
  v_sessj := jsonb_build_object('id', v_session.id, 'title', v_session.title, 'note', v_session.note, 'createdAt', v_session.created_at);

  select public._ck_fold(p.last_name || ' ' || p.first_name), public._ck_fold(p.last_name), public._ck_group_key(coalesce(p.group_name, ''))
    into v_name, v_last, v_group
  from public.profiles p where p.id = v_uid;

  select * into v_link from public.colloquium_links where user_id = v_uid;

  -- 1) Saxlanmış əlaqə (yeni cədvəldə də həmin tələbə varsa)
  if v_link.user_id is not null and v_link.student_key is not null then
    select * into v_stu from public.colloquium_students s
    where s.session_id = v_session.id and s.group_key = v_link.group_key and s.student_key = v_link.student_key;
    if found then v_manual := v_link.manual; end if;
  end if;

  -- 2) Avtomatik: profil adı + qrupu qrupda cəmi bir tələbə ilə üst-üstə düşür (ata adı fərqli ola bilər, amma təkdir)
  if v_stu.id is null and (v_link.user_id is null or v_link.student_key is not null)
     and coalesce(v_group, '') <> '' and coalesce(v_name, '') <> '' then
    select count(*) into v_n from public.colloquium_students s
    where s.session_id = v_session.id and s.group_key = v_group
      and (s.student_key = v_name or left(s.student_key, length(v_name) + 1) = v_name || ' ');
    if v_n = 1 then
      select * into v_stu from public.colloquium_students s
      where s.session_id = v_session.id and s.group_key = v_group
        and (s.student_key = v_name or left(s.student_key, length(v_name) + 1) = v_name || ' ');
      insert into public.colloquium_links (user_id, group_key, student_key, student_name, manual)
      values (v_uid, v_stu.group_key, v_stu.student_key, v_stu.student_name, false)
      on conflict (user_id) do update
        set group_key = excluded.group_key, student_key = excluded.student_key,
            student_name = excluded.student_name, manual = false, linked_at = now();
    end if;
  end if;

  if v_stu.id is null then
    select coalesce(jsonb_agg(g.group_code order by g.group_code), '[]'::jsonb) into v_groups
    from (select distinct s.group_code from public.colloquium_students s where s.session_id = v_session.id) g;
    select s.group_code into v_sugg from public.colloquium_students s
    where s.session_id = v_session.id and s.group_key = v_group limit 1;
    return jsonb_build_object(
      'session', v_sessj,
      'identity', jsonb_build_object('state', 'choose'),
      'groups', v_groups,
      'defaults', jsonb_build_object('group', v_sugg, 'query', (select p.last_name from public.profiles p where p.id = v_uid)),
      'mine', '[]'::jsonb, 'group', '[]'::jsonb);
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
           'subject', e.subject, 'group', e.group_code, 'status', e.status, 'date', e.exam_date,
           'start', e.start_time, 'end', e.end_time, 'format', e.format, 'message', e.message)
         order by e.exam_date nulls last, e.start_time nulls last, e.subject), '[]'::jsonb)
    into v_mine
  from public.colloquium_entries e
  where e.session_id = v_session.id and e.group_key = v_stu.group_key and e.student_key = v_stu.student_key;

  select coalesce(jsonb_agg(jsonb_build_object(
           'subject', q.subject, 'status', q.status, 'date', q.exam_date, 'start', q.s, 'end', q.e,
           'format', q.format, 'message', q.message, 'students', q.students)
         order by q.exam_date nulls last, q.s nulls last, q.subject), '[]'::jsonb)
    into v_grp
  from (
    select e.subject, e.status, e.exam_date, min(e.start_time) as s, max(e.end_time) as e,
           max(e.format) as format, max(e.message) as message, count(*) as students
    from public.colloquium_entries e
    where e.session_id = v_session.id and e.group_key = v_stu.group_key
    group by e.subject, e.status, e.exam_date
  ) q;

  return jsonb_build_object(
    'session', v_sessj,
    'identity', jsonb_build_object('state', 'matched', 'id', v_stu.id, 'name', v_stu.student_name, 'group', v_stu.group_code, 'manual', v_manual),
    'mine', v_mine, 'group', v_grp);
end;
$$;

-- ---------------------------------------------------------------------
-- Tələbə RPC: qrupda soyada görə axtarış (ən azı 3 hərf, ən çox 8 nəticə). Ata adı ilə birgə tam ad qaytarılır.
-- ---------------------------------------------------------------------
create or replace function public.search_colloquium_students(p_group text, p_query text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_session_id uuid;
  v_q          text := public._ck_fold(p_query);
  v_g          text := public._ck_group_key(p_group);
  v_res        jsonb;
begin
  if (select auth.uid()) is null then raise exception 'login-required' using errcode = '42501'; end if;
  if char_length(v_q) < 3 or coalesce(v_g, '') = '' then return '[]'::jsonb; end if;
  select id into v_session_id from public.colloquium_sessions where is_active limit 1;
  if v_session_id is null then return '[]'::jsonb; end if;

  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'name', x.student_name) order by x.student_name), '[]'::jsonb)
    into v_res
  from (
    select s.id, s.student_name
    from public.colloquium_students s
    where s.session_id = v_session_id and s.group_key = v_g
      and strpos(s.student_key, v_q) > 0
    order by s.student_name
    limit 8
  ) x;
  return v_res;
end;
$$;

-- ---------------------------------------------------------------------
-- Tələbə RPC: özünü seç (əlaqə qur / dəyiş)
-- ---------------------------------------------------------------------
create or replace function public.link_colloquium_student(p_student_id bigint)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_stu public.colloquium_students%rowtype;
begin
  if v_uid is null then raise exception 'login-required' using errcode = '42501'; end if;
  select s.* into v_stu from public.colloquium_students s
  join public.colloquium_sessions c on c.id = s.session_id and c.is_active
  where s.id = p_student_id;
  if not found then raise exception 'student-not-found' using errcode = 'P0002'; end if;

  insert into public.colloquium_links (user_id, group_key, student_key, student_name, manual)
  values (v_uid, v_stu.group_key, v_stu.student_key, v_stu.student_name, true)
  on conflict (user_id) do update
    set group_key = excluded.group_key, student_key = excluded.student_key,
        student_name = excluded.student_name, manual = true, linked_at = now();
  return jsonb_build_object('id', v_stu.id);
end;
$$;

-- «Bu mən deyiləm»: əlaqə silinir və avtomatik uyğunlaşdırma bir də işləmir (tələbə özü seçir).
create or replace function public.reset_colloquium_student()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v_uid uuid := (select auth.uid());
begin
  if v_uid is null then raise exception 'login-required' using errcode = '42501'; end if;
  insert into public.colloquium_links (user_id, group_key, student_key, student_name, manual)
  values (v_uid, null, null, null, true)
  on conflict (user_id) do update
    set group_key = null, student_key = null, student_name = null, manual = true, linked_at = now();
end;
$$;

-- ---------------------------------------------------------------------
-- Admin RPC: tələbə siyahısı
--   p_only: 'same' → yalnız eyni soyad+ad və qrupda bir neçə tələbəsi olanlar; 'unlinked' → hesabı bağlanmayanlar
-- ---------------------------------------------------------------------
create or replace function public.colloquium_roster_admin(p_session uuid, p_group text, p_query text, p_only text default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_q   text := public._ck_fold(p_query);
  v_g   text := nullif(public._ck_group_key(p_group), '');
  v_res jsonb;
  v_tot jsonb;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;

  with base as (
    select s.id, s.student_name, s.student_key, s.group_code, s.group_key, s.shift, s.entry_count, s.scheduled_count,
           (count(*) over (partition by s.group_key, public._ck_person_key(s.student_key)))::int as same_name,
           (select count(*) from public.colloquium_links l where l.group_key = s.group_key and l.student_key = s.student_key)::int as accounts
    from public.colloquium_students s
    where s.session_id = p_session
  )
  select jsonb_build_object(
    'total', count(*), 'linked', count(*) filter (where accounts > 0), 'sameName', count(*) filter (where same_name > 1))
    into v_tot from base;

  with base as (
    select s.id, s.student_name, s.student_key, s.group_code, s.group_key, s.shift, s.entry_count, s.scheduled_count,
           (count(*) over (partition by s.group_key, public._ck_person_key(s.student_key)))::int as same_name,
           (select count(*) from public.colloquium_links l where l.group_key = s.group_key and l.student_key = s.student_key)::int as accounts
    from public.colloquium_students s
    where s.session_id = p_session
  ), picked as (
    select * from base b
    where (v_g is null or b.group_key = v_g)
      and (v_q = '' or strpos(b.student_key, v_q) > 0)
      and (p_only is distinct from 'same' or b.same_name > 1)
      and (p_only is distinct from 'unlinked' or b.accounts = 0)
    order by b.group_code, b.student_name
    limit 301
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', p.id, 'name', p.student_name, 'group', p.group_code, 'groupKey', p.group_key, 'studentKey', p.student_key,
           'shift', p.shift, 'entries', p.entry_count, 'scheduled', p.scheduled_count,
           'sameName', p.same_name, 'accounts', p.accounts) order by p.group_code, p.student_name), '[]'::jsonb)
    into v_res from picked p;

  return jsonb_build_object('rows', v_res, 'stats', v_tot);
end;
$$;

-- Admin RPC: tələbəyə bağlı hesab(lar)ı sıfırla (səhv seçilmiş əlaqə). Hesab növbəti dəfə yenidən seçim edəcək.
create or replace function public.admin_unlink_colloquium_student(p_group_key text, p_student_key text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare v_n integer;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  update public.colloquium_links
     set group_key = null, student_key = null, student_name = null, manual = true, linked_at = now()
   where group_key = p_group_key and student_key = p_student_key;
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;

revoke all on function public.publish_colloquium(text, text, text, jsonb)       from public, anon;
revoke all on function public.my_colloquium()                                   from public, anon;
revoke all on function public.search_colloquium_students(text, text)           from public, anon;
revoke all on function public.link_colloquium_student(bigint)                  from public, anon;
revoke all on function public.reset_colloquium_student()                       from public, anon;
revoke all on function public.colloquium_roster_admin(uuid, text, text, text)  from public, anon;
revoke all on function public.admin_unlink_colloquium_student(text, text)      from public, anon;
grant execute on function public.publish_colloquium(text, text, text, jsonb)       to authenticated;
grant execute on function public.my_colloquium()                                   to authenticated;
grant execute on function public.search_colloquium_students(text, text)           to authenticated;
grant execute on function public.link_colloquium_student(bigint)                  to authenticated;
grant execute on function public.reset_colloquium_student()                       to authenticated;
grant execute on function public.colloquium_roster_admin(uuid, text, text, text)  to authenticated;
grant execute on function public.admin_unlink_colloquium_student(text, text)      to authenticated;
