-- =====================================================================
-- Dərs cədvəli versiyaları: admin panelindən Excel (.xlsx) ilə cədvəl yeniləmə
--
--   * Əvvəl cədvəl yalnız `src/data/timetable.json` faylında idi və Python skripti ilə yenilənirdi.
--     İndi admin Excel faylını yükləyir, brauzer onu yoxlayır, “Dərc et” düyməsi isə bu miqrasiyadakı
--     `publish_timetable` funksiyasını çağırır. Aktiv versiya hamıya oxunur; sayt onu açılışda yükləyir.
--     Aktiv versiya yoxdursa sayt `timetable.json` ilə işləməyə davam edir (heç nə dəyişmir).
--   * `public.groups` cədvəli (qeydiyyat/profil yoxlaması) dərc zamanı AVTOMATİK sinxronlaşır:
--     yeni qruplar əlavə olunur, cədvəldə olmayanlar active=false olur (silinmir, profillər qalır).
--     Beləliklə supabase/seed/groups.sql-i əl ilə işlətməyə ehtiyac qalmır.
--   * Yazma yalnız admin üçün və yalnız RPC ilə (cədvələ birbaşa INSERT/UPDATE/DELETE icazəsi yoxdur).
--   * Köhnə versiyalar saxlanılır (son 15) və admin onlardan birini bərpa edə bilər.
--
-- Bu fayl 20261004000001_adpk_placement.sql və 20261004000002_specialties.sql-dən SONRA işə salınır.
-- =====================================================================

create table public.timetable_versions (
  id            uuid primary key default gen_random_uuid(),
  academic_year text not null check (char_length(academic_year) between 1 and 20),
  semester      text not null check (char_length(semester) between 1 and 20),
  source_name   text check (source_name is null or char_length(source_name) <= 200),
  note          text check (note is null or char_length(note) <= 500),
  group_count   integer not null check (group_count >= 0),
  lesson_count  integer not null check (lesson_count >= 0),
  data          jsonb not null,
  is_active     boolean not null default false,
  created_by    uuid references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now()
);
-- Eyni anda ən çoxu bir aktiv versiya
create unique index timetable_versions_one_active on public.timetable_versions (is_active) where is_active;
create index timetable_versions_created_idx on public.timetable_versions (created_at desc);

alter table public.timetable_versions enable row level security;
revoke all on public.timetable_versions from anon, authenticated;
grant select on public.timetable_versions to anon, authenticated;
-- Hamı yalnız aktiv versiyanı oxuyur (ictimai cədvəl); admin bütün tarixçəni görür.
create policy timetable_versions_select on public.timetable_versions
  for select to anon, authenticated
  using (is_active or public.is_admin());
-- insert/update/delete siyasəti və icazəsi yoxdur: yalnız aşağıdakı SECURITY DEFINER funksiyalar.

-- ---------------------------------------------------------------------
-- Məlumatın strukturunu yoxlayır (sayt bu məlumatı olduğu kimi göstərir, ona görə server tərəfdə də yoxlanılır).
-- Əsl məzmun yoxlaması (toqquşmalar, yazılış səhvləri) Excel yüklənəndə brauzerdə edilir.
-- ---------------------------------------------------------------------
create or replace function public._timetable_valid(p jsonb)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p is null or jsonb_typeof(p) <> 'object'
     or jsonb_typeof(p -> 'groups') is distinct from 'array'
     or jsonb_typeof(p -> 'lessons') is distinct from 'array'
     or jsonb_typeof(p -> 'meta') is distinct from 'object' then
    return 'invalid-timetable';
  end if;
  if jsonb_array_length(p -> 'groups') not between 1 and 200
     or jsonb_array_length(p -> 'lessons') not between 1 and 20000 then
    return 'invalid-timetable';
  end if;
  if coalesce(char_length(p #>> '{meta,academicYear}'), 0) not between 1 and 20
     or coalesce(char_length(p #>> '{meta,semester}'), 0) not between 1 and 20 then
    return 'invalid-timetable';
  end if;

  -- qruplar: kod, ixtisas (bazada olmalıdır), növbə, təkrarsız
  if exists (
    select 1 from jsonb_array_elements(p -> 'groups') g
    where not coalesce(
      jsonb_typeof(g -> 'code') = 'string' and char_length(g ->> 'code') between 1 and 20
      and jsonb_typeof(g -> 'specialty') = 'string' and char_length(g ->> 'specialty') between 1 and 40
      and (g ->> 'shift') in ('1', '2'), false)
  ) then
    return 'invalid-timetable';
  end if;
  if (select count(distinct g ->> 'code') from jsonb_array_elements(p -> 'groups') g) <> jsonb_array_length(p -> 'groups') then
    return 'invalid-timetable';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p -> 'groups') g
    where not exists (select 1 from public.specialties s where s.code = g ->> 'specialty')
  ) then
    return 'unknown-specialty';
  end if;

  -- dərslər
  if exists (
    select 1 from jsonb_array_elements(p -> 'lessons') l
    where not coalesce(
      jsonb_typeof(l -> 'group') = 'string'
      and exists (select 1 from jsonb_array_elements(p -> 'groups') g where g ->> 'code' = l ->> 'group')
      and (l ->> 'day') ~ '^[1-5]$'
      and (l ->> 'lesson') ~ '^[1-8]$'
      and (l ->> 'start') ~ '^[0-2][0-9]:[0-5][0-9]$'
      and (l ->> 'end') ~ '^[0-2][0-9]:[0-5][0-9]$'
      and (l ->> 'week') in ('all', 'upper', 'lower')
      and (jsonb_typeof(l -> 'subgroup') = 'null' or (l ->> 'subgroup') in ('1', '2'))
      and jsonb_typeof(l -> 'subject') = 'string' and char_length(l ->> 'subject') between 1 and 300
      and (jsonb_typeof(l -> 'kind') = 'null' or (l ->> 'kind') in ('Mühazirə', 'Seminar', 'Praktika'))
      and (jsonb_typeof(l -> 'teacher') = 'null' or (jsonb_typeof(l -> 'teacher') = 'string' and char_length(l ->> 'teacher') <= 200))
      and (jsonb_typeof(l -> 'room') = 'null' or (jsonb_typeof(l -> 'room') = 'string' and char_length(l ->> 'room') <= 100))
      and jsonb_typeof(l -> 'pending') = 'boolean', false)
  ) then
    return 'invalid-timetable';
  end if;
  return null;
end;
$$;

-- ---------------------------------------------------------------------
-- Versiyanı aktiv edir və public.groups-u sinxronlaşdırır. Daxili funksiya: yalnız aşağıdakı admin RPC-ləri çağırır.
-- ---------------------------------------------------------------------
create or replace function public._timetable_activate(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_data    jsonb;
  v_removed text[];
  v_affected integer;
begin
  perform pg_advisory_xact_lock(hashtext('public.timetable_versions'));
  select data into v_data from public.timetable_versions where id = p_id;
  if not found then raise exception 'version-not-found' using errcode = 'P0002'; end if;

  update public.timetable_versions set is_active = false where is_active and id <> p_id;
  update public.timetable_versions set is_active = true where id = p_id and not is_active;

  insert into public.groups (code, specialty, active)
  select g ->> 'code', g ->> 'specialty', true from jsonb_array_elements(v_data -> 'groups') g
  on conflict (code) do update set specialty = excluded.specialty, active = true;

  with off as (
    update public.groups set active = false
    where active and code not in (select g ->> 'code' from jsonb_array_elements(v_data -> 'groups') g)
    returning code
  )
  select coalesce(array_agg(code order by code), '{}') into v_removed from off;

  select count(*) into v_affected from public.profiles where group_name = any (v_removed);

  return jsonb_build_object('id', p_id, 'deactivated_groups', to_jsonb(v_removed), 'affected_profiles', v_affected);
end;
$$;

-- ---------------------------------------------------------------------
-- Admin RPC: yeni cədvəl dərc et
-- ---------------------------------------------------------------------
create or replace function public.publish_timetable(p_data jsonb, p_source text default null, p_note text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_err text;
  v_id  uuid;
  v_res jsonb;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  v_err := public._timetable_valid(p_data);
  if v_err is not null then raise exception '%', v_err; end if;

  insert into public.timetable_versions (academic_year, semester, source_name, note, group_count, lesson_count, data, created_by)
  values (
    p_data #>> '{meta,academicYear}', p_data #>> '{meta,semester}',
    nullif(btrim(left(coalesce(p_source, ''), 200)), ''), nullif(btrim(left(coalesce(p_note, ''), 500)), ''),
    jsonb_array_length(p_data -> 'groups'), jsonb_array_length(p_data -> 'lessons'),
    p_data, (select auth.uid())
  ) returning id into v_id;

  v_res := public._timetable_activate(v_id);

  -- Tarixçə: aktivdən başqa son 15 versiya saxlanılır.
  delete from public.timetable_versions
  where not is_active
    and id not in (select id from public.timetable_versions order by created_at desc, id limit 15);
  return v_res;
end;
$$;

-- ---------------------------------------------------------------------
-- Admin RPC: köhnə versiyanı bərpa et
-- ---------------------------------------------------------------------
create or replace function public.activate_timetable_version(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return public._timetable_activate(p_id);
end;
$$;

revoke all on function public._timetable_valid(jsonb) from public, anon, authenticated;
revoke all on function public._timetable_activate(uuid) from public, anon, authenticated;
revoke all on function public.publish_timetable(jsonb, text, text) from public, anon;
revoke all on function public.activate_timetable_version(uuid) from public, anon;
grant execute on function public.publish_timetable(jsonb, text, text) to authenticated;
grant execute on function public.activate_timetable_version(uuid) to authenticated;
