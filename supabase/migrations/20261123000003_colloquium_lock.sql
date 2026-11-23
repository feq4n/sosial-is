-- =====================================================================
-- Kollokvium: «Bu mənəm» təsdiqindən sonra seçimi YALNIZ admin sıfırlaya bilir.
--
-- Əvvəl: tələbə istənilən vaxt «Bu mən deyiləm» deyib (reset_colloquium_student) və ya başqa tələbəni seçib
--        (link_colloquium_student) əlaqəni dəyişə bilirdi.
--
-- İndi:
--   * `colloquium_links.locked_to` = «qrup|tələbə» açarı. Tələbə «Bu mənəm» düyməsinə basanda
--     `confirm_colloquium_student()` bunu cari əlaqəyə bərabər yazır.
--   * Kilid yalnız `locked_to` cari əlaqənin (group_key|student_key) açarına bərabər olanda qüvvədədir.
--     Yeni cədvəl dərc olunanda əlaqə başqa tələbəyə keçərsə, kilid öz-özünə düşür.
--   * Kilidlənmiş əlaqədə reset_colloquium_student() və link_colloquium_student() adi istifadəçi üçün
--     'colloquium-locked' xətası verir. Admin (is_admin) keçə bilir.
--   * admin_unlink_colloquium_student() əlaqəni və kilidi sıfırlayır; tələbə özünü yenidən seçir.
--   * my_colloquium_locked(): cari istifadəçinin seçimi kilidlidirmi (interfeys üçün).
--
-- Bu fayl 20261123000002_colloquium_students.sql-dən SONRA işə salınır. Mövcud migrasiyalara,
-- cədvəl siyasətlərinə (RLS) və giriş məntiqinə toxunmur; yalnız bir sütun və funksiyalar əlavə edir/yeniləyir.
-- =====================================================================

alter table public.colloquium_links add column if not exists locked_to text;

-- Cari əlaqə kilidlidirmi?
create or replace function public._ck_is_locked(p_uid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select l.student_key is not null and l.locked_to is not null
           and l.locked_to = l.group_key || '|' || l.student_key
    from public.colloquium_links l where l.user_id = p_uid
  ), false);
$$;
revoke all on function public._ck_is_locked(uuid) from public, anon, authenticated;

create or replace function public.my_colloquium_locked()
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare v_uid uuid := (select auth.uid());
begin
  if v_uid is null then raise exception 'login-required' using errcode = '42501'; end if;
  return public._ck_is_locked(v_uid);
end;
$$;

-- «Bu mənəm»: cari əlaqəni kilidləyir
create or replace function public.confirm_colloquium_student()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_n   integer;
begin
  if v_uid is null then raise exception 'login-required' using errcode = '42501'; end if;
  update public.colloquium_links
     set locked_to = group_key || '|' || student_key
   where user_id = v_uid and student_key is not null;
  get diagnostics v_n = row_count;
  if v_n = 0 then raise exception 'student-not-found' using errcode = 'P0002'; end if;
  return true;
end;
$$;

-- Başqa tələbə seçmək: kilidli əlaqədə yalnız admin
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
  if public._ck_is_locked(v_uid) and not public.is_admin() then
    raise exception 'colloquium-locked' using errcode = '42501';
  end if;
  select s.* into v_stu from public.colloquium_students s
  join public.colloquium_sessions c on c.id = s.session_id and c.is_active
  where s.id = p_student_id;
  if not found then raise exception 'student-not-found' using errcode = 'P0002'; end if;

  insert into public.colloquium_links (user_id, group_key, student_key, student_name, manual, locked_to)
  values (v_uid, v_stu.group_key, v_stu.student_key, v_stu.student_name, true, null)
  on conflict (user_id) do update
    set group_key = excluded.group_key, student_key = excluded.student_key,
        student_name = excluded.student_name, manual = true, linked_at = now(), locked_to = null;
  return jsonb_build_object('id', v_stu.id);
end;
$$;

-- «Bu mən deyiləm»: kilidli əlaqədə yalnız admin
create or replace function public.reset_colloquium_student()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v_uid uuid := (select auth.uid());
begin
  if v_uid is null then raise exception 'login-required' using errcode = '42501'; end if;
  if public._ck_is_locked(v_uid) and not public.is_admin() then
    raise exception 'colloquium-locked' using errcode = '42501';
  end if;
  insert into public.colloquium_links (user_id, group_key, student_key, student_name, manual, locked_to)
  values (v_uid, null, null, null, true, null)
  on conflict (user_id) do update
    set group_key = null, student_key = null, student_name = null, manual = true, linked_at = now(), locked_to = null;
end;
$$;

-- Admin sıfırlaması: əlaqə və kilid birlikdə silinir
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
     set group_key = null, student_key = null, student_name = null, manual = true, linked_at = now(), locked_to = null
   where group_key = p_group_key and student_key = p_student_key;
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;

revoke all on function public.my_colloquium_locked()          from public, anon;
revoke all on function public.confirm_colloquium_student()    from public, anon;
revoke all on function public.link_colloquium_student(bigint) from public, anon;
revoke all on function public.reset_colloquium_student()      from public, anon;
revoke all on function public.admin_unlink_colloquium_student(text, text) from public, anon;
grant execute on function public.my_colloquium_locked()          to authenticated;
grant execute on function public.confirm_colloquium_student()    to authenticated;
grant execute on function public.link_colloquium_student(bigint) to authenticated;
grant execute on function public.reset_colloquium_student()      to authenticated;
grant execute on function public.admin_unlink_colloquium_student(text, text) to authenticated;
