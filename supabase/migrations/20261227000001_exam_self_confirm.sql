-- İmtahan cədvəli: admin təsdiqi əvəzinə kollokviumdakı kimi tələbənin öz təsdiqi
-- («Özünüzü tapın» → «Bu mənəm»). Təsdiqdən sonra seçimi yalnız admin dəyişə bilər.

-- Mövcud bağlantılar admin tərəfindən qurulub: təsdiqlənmiş sayılır.
alter table public.exam_links add column if not exists confirmed boolean not null default true;
-- group_key NULL = «bu mən deyiləm» və ya admin sıfırlayıb: avtomatik təklif işləmir.
alter table public.exam_links alter column group_key drop not null;
alter table public.exam_links alter column student_key drop not null;
alter table public.exam_links add constraint exam_links_keys_pair check ((group_key is null) = (student_key is null));

create or replace function public.my_exams()
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_s public.exam_sessions%rowtype;
  v_l public.exam_links%rowtype;
  v_p record;
  v_g text;
  v_k text;
  v_student jsonb;
  v_items jsonb := '[]'::jsonb;
  v_groups jsonb;
begin
  if v_uid is null then raise exception 'login-required' using errcode = '42501'; end if;
  select * into v_s from public.exam_sessions where is_active limit 1;
  if not found then
    return jsonb_build_object('session', null, 'state', null, 'student', null, 'items', '[]'::jsonb);
  end if;
  select public._ck_fold(p.last_name || ' ' || p.first_name) as name, p.last_name,
         public._ck_group_key(coalesce(p.group_name, '')) as grp
    into v_p from public.profiles p where p.id = v_uid;
  select * into v_l from public.exam_links where user_id = v_uid;

  if v_l.user_id is null then
    -- Təklif: kollokviumda seçilən tələbə, sonra tələbə siyahısı.
    select c.group_key, c.student_key into v_g, v_k
    from (
      select group_key, student_key, 1 as pri from public.colloquium_links where user_id = v_uid
      union all
      select group_key, full_key, 2 from public.student_roster where claimed_by = v_uid
    ) c
    where exists (select 1 from public.exam_entries e
                  where e.session_id = v_s.id and e.group_key = c.group_key and e.student_key = c.student_key)
    order by c.pri limit 1;
    -- Sonra profil adı və qrupu: yalnız qrupda TAM BİR tələbə uyğun gələndə.
    if v_k is null and coalesce(v_p.name, '') <> '' and coalesce(v_p.grp, '') <> '' then
      select min(e.group_key), min(e.student_key) into v_g, v_k from public.exam_entries e
      where e.session_id = v_s.id and e.group_key = v_p.grp
        and (e.student_key = v_p.name or left(e.student_key, length(v_p.name) + 1) = v_p.name || ' ')
      having count(distinct e.student_key) = 1;
    end if;
    if v_k is not null then
      insert into public.exam_links (user_id, group_key, student_key, confirmed)
      values (v_uid, v_g, v_k, false) on conflict (user_id) do nothing;
      select * into v_l from public.exam_links where user_id = v_uid;
    end if;
  end if;

  select jsonb_build_object('name', min(e.student_name), 'group', min(e.group_code)) into v_student
  from public.exam_entries e
  where e.session_id = v_s.id and e.group_key = v_l.group_key and e.student_key = v_l.student_key
  having count(*) > 0;

  if v_student is null and not (coalesce(v_l.confirmed, false) and v_l.student_key is not null) then
    select coalesce(jsonb_agg(g.group_code order by g.group_code), '[]'::jsonb) into v_groups
    from (select distinct group_code from public.exam_entries where session_id = v_s.id) g;
    return jsonb_build_object(
      'session', jsonb_build_object('id', v_s.id, 'title', v_s.title, 'note', v_s.note),
      'state', 'choose', 'confirmed', false, 'student', null, 'items', '[]'::jsonb, 'groups', v_groups,
      'defaults', jsonb_build_object(
        'group', (select group_code from public.exam_entries where session_id = v_s.id and group_key = v_p.grp limit 1),
        'query', v_p.last_name));
  end if;

  -- Sətirlər yalnız «Bu mənəm» təsdiqindən sonra qaytarılır.
  if v_l.confirmed then
    select coalesce(jsonb_agg(jsonb_build_object(
             'subject', e.subject, 'date', e.exam_date, 'start', e.start_time, 'end', e.end_time, 'format', e.format, 'place', e.place)
           order by e.exam_date nulls last, e.start_time nulls last, e.subject), '[]'::jsonb)
      into v_items
    from public.exam_entries e
    where e.session_id = v_s.id and e.group_key = v_l.group_key and e.student_key = v_l.student_key;
  end if;

  return jsonb_build_object(
    'session', jsonb_build_object('id', v_s.id, 'title', v_s.title, 'note', v_s.note),
    'state', case when v_student is null then 'missing' else 'matched' end,
    'confirmed', v_l.confirmed, 'student', v_student, 'items', v_items);
end;
$$;

create or replace function public.search_exam_students(p_group text, p_query text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_q text := public._ck_fold(p_query);
  v_g text := public._ck_group_key(p_group);
  v_res jsonb;
begin
  if (select auth.uid()) is null then raise exception 'login-required' using errcode = '42501'; end if;
  if char_length(v_q) < 3 or coalesce(v_g, '') = '' then return '[]'::jsonb; end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name) order by x.name), '[]'::jsonb) into v_res
  from (
    select min(e.id) as id, min(e.student_name) as name
    from public.exam_entries e
    join public.exam_sessions s on s.id = e.session_id and s.is_active
    where e.group_key = v_g and strpos(e.student_key, v_q) > 0
    group by e.student_key
    order by 2 limit 8
  ) x;
  return v_res;
end;
$$;

create or replace function public.link_exam_student(p_student_id bigint)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_e public.exam_entries%rowtype;
begin
  if v_uid is null then raise exception 'login-required' using errcode = '42501'; end if;
  if exists (select 1 from public.exam_links where user_id = v_uid and confirmed and student_key is not null) then
    raise exception 'exam-locked' using errcode = '42501';
  end if;
  select e.* into v_e from public.exam_entries e
  join public.exam_sessions s on s.id = e.session_id and s.is_active
  where e.id = p_student_id;
  if not found then raise exception 'exam-student-not-found' using errcode = 'P0002'; end if;
  insert into public.exam_links (user_id, group_key, student_key, confirmed)
  values (v_uid, v_e.group_key, v_e.student_key, false)
  on conflict (user_id) do update
    set group_key = excluded.group_key, student_key = excluded.student_key, confirmed = false, linked_by = null, linked_at = now();
end;
$$;

create or replace function public.confirm_exam_student()
returns void language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then raise exception 'login-required' using errcode = '42501'; end if;
  update public.exam_links set confirmed = true where user_id = (select auth.uid()) and student_key is not null;
  if not found then raise exception 'exam-student-not-found' using errcode = 'P0002'; end if;
end;
$$;

create or replace function public.reset_exam_student()
returns void language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid());
begin
  if v_uid is null then raise exception 'login-required' using errcode = '42501'; end if;
  if exists (select 1 from public.exam_links where user_id = v_uid and confirmed and student_key is not null) then
    raise exception 'exam-locked' using errcode = '42501';
  end if;
  insert into public.exam_links (user_id, group_key, student_key, confirmed)
  values (v_uid, null, null, false)
  on conflict (user_id) do update set group_key = null, student_key = null, confirmed = false, linked_at = now();
end;
$$;

-- Admin bağlantısı təsdiqlənmiş sayılır.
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
  insert into public.exam_links (user_id, group_key, student_key, linked_by, confirmed)
  values (v_uid, p_group_key, p_student_key, (select auth.uid()), true)
  on conflict (user_id) do update
    set group_key = excluded.group_key, student_key = excluded.student_key, linked_by = excluded.linked_by,
        confirmed = true, linked_at = now();
end;
$$;

create or replace function public.admin_unlink_exam_student(p_group_key text, p_student_key text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public._exam_require_admin();
  update public.exam_links set group_key = null, student_key = null, confirmed = false, linked_at = now()
  where group_key = p_group_key and student_key = p_student_key;
end;
$$;

drop function if exists public._exam_identity(uuid, uuid);

do $$
declare f text;
begin
  foreach f in array array['my_exams()', 'search_exam_students(text, text)', 'link_exam_student(bigint)',
    'confirm_exam_student()', 'reset_exam_student()']
  loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
