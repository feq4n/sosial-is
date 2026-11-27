-- =====================================================================
-- Qeydiyyat doğrulaması: tələbə rəsmi siyahıda (ad + soyad + qrup) olmalıdır.
--
-- Nümunə: Ad «Fəqan», soyad «Gəraylı», qrup «KŞATS25/01SB». Bu qrupun siyahısında «Gəraylı Fəqan …» varsa hesab açılır,
-- yoxdursa qeydiyyat rədd edilir.
--
-- Necə işləyir:
--   * `student_roster`: rəsmi tələbə siyahısı (soyad, ad, ata adı + qrup). Məlumat bu faylda DEYİL (şəxsi məlumatdır):
--     supabase/seed/student_roster.sql (git-ə düşmür) və ya scripts/import-roster.py ilə yüklənir.
--   * Müqayisə Azərbaycan hərflərinə həssas deyil (Fəqan = Feqan = FƏQAN) və qrup kodunda «-» ilə «/» eynidir
--     (KŞATS25-01SB = KŞATS25/01SB). Ata adı daxil edilmir: «Gəraylı Fəqan» siyahıdakı «Gəraylı Fəqan Elşən» ilə üst-üstə düşür.
--   * `student_roster_allows()`: forma bu funksiyanı çağırıb aydın mesaj göstərir (rahatlıq).
--   * HƏQİQİ qoruma `handle_new_user` tətiyindədir: signUp API-sinə birbaşa sorğu da rədd edilir.
--
-- Təhlükəsiz buraxılış:
--   * Siyahı BOŞDURSA yoxlama işləmir (miqrasiya siyahıdan əvvəl işə düşsə sayt bağlanmır).
--   * Super admin e-poçtu (public.super_admin_email()) yoxlamadan keçir.
--   * Müvəqqəti söndürmək (məs. əməkdaş hesabı Supabase panelindən yaratmaq üçün):
--       alter database postgres set app.student_roster_enforced = 'off';   -- geri: 'on'
-- =====================================================================

create table public.student_roster (
  id         bigint generated always as identity primary key,
  full_name  text not null check (char_length(full_name) between 3 and 200),
  full_key   text not null,   -- _ck_fold(full_name): «gerayli feqan elsen»
  group_code text not null check (char_length(group_code) between 1 and 30),
  group_key  text not null,   -- _ck_group_key(group_code): «ksats25/01sb»
  unique (group_key, full_key)
);
create index student_roster_group_idx on public.student_roster (group_key);

alter table public.student_roster enable row level security;
revoke all on public.student_roster from anon, authenticated;
grant select on public.student_roster to authenticated;
create policy student_roster_select on public.student_roster for select to authenticated using (public.is_admin());
-- insert/update/delete siyasəti yoxdur: siyahı yalnız service_role / SQL Editor ilə dəyişdirilir.

create or replace function public.student_roster_enforced()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(nullif(btrim(current_setting('app.student_roster_enforced', true)), ''), 'on') <> 'off'
     and exists (select 1 from public.student_roster);
$$;
revoke all on function public.student_roster_enforced() from public;

-- Doğrudursa (və ya yoxlama aktiv deyilsə) true. Soyad və ad ayrı verilir; siyahıda «Soyad Ad Ata adı» saxlanılır.
create or replace function public.student_roster_allows(p_first text, p_last text, p_group text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  q text := public._ck_fold(coalesce(p_last, '') || ' ' || coalesce(p_first, ''));
  g text := public._ck_group_key(p_group);
begin
  if not public.student_roster_enforced() then
    return true;
  end if;
  if char_length(btrim(coalesce(p_first, ''))) < 2 or char_length(btrim(coalesce(p_last, ''))) < 2 or g = '' then
    return false;
  end if;
  return exists (
    select 1 from public.student_roster r
    where r.group_key = g
      and (r.full_key = q or left(r.full_key, char_length(q) + 1) = q || ' ')
  );
end;
$$;
revoke all on function public.student_roster_allows(text, text, text) from public;
grant execute on function public.student_roster_allows(text, text, text) to anon, authenticated, service_role;

-- handle_new_user: 20261121000003-dəki versiya + siyahı yoxlaması (qalan məntiq dəyişməyib).
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  sp   text  := nullif(btrim(coalesce(meta ->> 'specialty', '')), '');
  gr   text  := nullif(btrim(coalesce(meta ->> 'group', '')), '');
begin
  if not public.email_domain_allowed(new.email) then
    raise exception 'email-domain-not-allowed' using errcode = '42501';
  end if;

  if (sp is null) <> (gr is null)
     or (gr is not null and not exists (
          select 1 from public.groups g where g.code = gr and g.specialty = sp and g.active)) then
    raise exception 'invalid-placement';
  end if;

  if lower(coalesce(new.email, '')) is distinct from lower(coalesce(public.super_admin_email(), ''))
     and not public.student_roster_allows(meta ->> 'first_name', meta ->> 'last_name', gr) then
    raise exception 'student-not-in-roster' using errcode = '42501';
  end if;

  insert into public.profiles (id, email, first_name, last_name, role, specialty, group_name)
  values (
    new.id,
    new.email,
    btrim(coalesce(meta ->> 'first_name', '')),
    btrim(coalesce(meta ->> 'last_name', '')),
    'student',
    sp,
    gr
  );
  return new;
end;
$$;
