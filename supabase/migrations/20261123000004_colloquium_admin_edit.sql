-- =====================================================================
-- Kollokvium: ADMİN redaktəsi (Excel-i yenidən yükləmədən).
--
--   * admin_update_colloquium_entry: bir sətrin (və ya eyni qrup + fənn üzrə bütün sətirlərin) tarix, saat, format və
--     qeydini dəyişir. Məsələn «tarix yoxdur» olan fənnə sonradan tarix qoymaq, tarixi köçürmək.
--   * admin_delete_colloquium_entry: səhv sətri silir (tələbənin başqa sətri qalmayıbsa siyahıdan da çıxır).
--   * _ck_refresh_session: sessiyanın və tələbə siyahısının sayğaclarını sətirlərdən yenidən hesablayır.
--
-- Geriyə uyğundur: mövcud cədvəl və funksiyalar dəyişmir, yalnız yeni funksiyalar əlavə olunur.
-- Bu fayl 20261123000003_colloquium_lock.sql-dən SONRA işə salınır.
-- =====================================================================

-- Sessiyanın və tələbə siyahısının sayğacları (publish_colloquium ilə eyni məntiq).
create or replace function public._ck_refresh_session(p_session uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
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
    from public.colloquium_entries where session_id = p_session
  ) x
  where s.id = p_session;

  update public.colloquium_students st set
    entry_count     = x.n,
    scheduled_count = x.sch
  from (
    select e.group_key, e.student_key, count(*)::int as n, (count(*) filter (where e.status = 'scheduled'))::int as sch
    from public.colloquium_entries e where e.session_id = p_session
    group by e.group_key, e.student_key
  ) x
  where st.session_id = p_session and st.group_key = x.group_key and st.student_key = x.student_key;

  delete from public.colloquium_students st
  where st.session_id = p_session
    and not exists (
      select 1 from public.colloquium_entries e
      where e.session_id = p_session and e.group_key = st.group_key and e.student_key = st.student_key);
end;
$$;

-- ---------------------------------------------------------------------
-- Admin RPC: sətri redaktə et. p_apply_group = true → eyni sessiya + qrup + fənn üzrə BÜTÜN sətirlər.
-- Qaytarır: dəyişən sətir sayı.
--   scheduled → tarix məcburidir, saat ixtiyaridir (ikisi birlikdə, başlanğıc < son)
--   teacher / pending → tarix və saat boş olmalıdır
-- ---------------------------------------------------------------------
create or replace function public.admin_update_colloquium_entry(
  p_id          bigint,
  p_status      text,
  p_date        date,
  p_start       text,
  p_end         text,
  p_format      text,
  p_message     text,
  p_apply_group boolean default false)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_e      public.colloquium_entries%rowtype;
  v_n      integer;
  v_format text := nullif(btrim(coalesce(p_format, '')), '');
  v_msg    text := nullif(btrim(coalesce(p_message, '')), '');
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtext('public.colloquium_sessions'));

  select * into v_e from public.colloquium_entries where id = p_id;
  if not found then raise exception 'entry-not-found' using errcode = 'P0002'; end if;

  if p_status is null or p_status not in ('scheduled', 'teacher', 'pending') then raise exception 'invalid-colloquium'; end if;
  if (p_status = 'scheduled') <> (p_date is not null) then raise exception 'invalid-colloquium'; end if;
  if p_status <> 'scheduled' and (p_start is not null or p_end is not null) then raise exception 'invalid-colloquium'; end if;
  if (p_start is null) <> (p_end is null) then raise exception 'invalid-colloquium'; end if;
  if p_start is not null and (p_start !~ '^[0-2][0-9]:[0-5][0-9]$' or p_end !~ '^[0-2][0-9]:[0-5][0-9]$' or p_start >= p_end) then
    raise exception 'invalid-colloquium';
  end if;
  if (v_format is not null and char_length(v_format) > 120) or (v_msg is not null and char_length(v_msg) > 300) then
    raise exception 'invalid-colloquium';
  end if;

  update public.colloquium_entries e set
    status = p_status, exam_date = p_date, start_time = p_start, end_time = p_end, format = v_format, message = v_msg
  where e.session_id = v_e.session_id
    and (case when p_apply_group then e.group_key = v_e.group_key and e.subject = v_e.subject else e.id = p_id end);
  get diagnostics v_n = row_count;

  perform public._ck_refresh_session(v_e.session_id);
  return v_n;
end;
$$;

-- ---------------------------------------------------------------------
-- Admin RPC: bir sətri sil
-- ---------------------------------------------------------------------
create or replace function public.admin_delete_colloquium_entry(p_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v_session uuid;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtext('public.colloquium_sessions'));
  delete from public.colloquium_entries where id = p_id returning session_id into v_session;
  if v_session is null then raise exception 'entry-not-found' using errcode = 'P0002'; end if;
  perform public._ck_refresh_session(v_session);
end;
$$;

revoke all on function public._ck_refresh_session(uuid) from public, anon, authenticated;
revoke all on function public.admin_update_colloquium_entry(bigint, text, date, text, text, text, text, boolean) from public, anon;
revoke all on function public.admin_delete_colloquium_entry(bigint) from public, anon;
grant execute on function public.admin_update_colloquium_entry(bigint, text, date, text, text, text, text, boolean) to authenticated;
grant execute on function public.admin_delete_colloquium_entry(bigint) to authenticated;
