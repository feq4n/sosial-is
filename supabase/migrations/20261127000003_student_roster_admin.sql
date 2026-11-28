alter table public.profiles add column identity_locked boolean not null default false;

alter table public.student_roster
  add column email text,
  add column listed boolean not null default true;

create table public.student_roster_attempts (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  first_name text not null default '',
  last_name text not null default '',
  group_code text not null default '',
  email text not null default ''
);
create index student_roster_attempts_created_idx on public.student_roster_attempts (created_at desc);
alter table public.student_roster_attempts enable row level security;
create policy roster_attempts_admin_select on public.student_roster_attempts for select to authenticated using (public.is_admin());
create policy roster_attempts_admin_delete on public.student_roster_attempts for delete to authenticated using (public.is_admin());
grant select, delete on public.student_roster_attempts to authenticated;

create or replace function public.log_registration_rejected(p_first text, p_last text, p_group text, p_email text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select count(*) from public.student_roster_attempts where created_at > now() - interval '1 hour') >= 200 then
    return;
  end if;
  insert into public.student_roster_attempts (first_name, last_name, group_code, email)
  values (left(btrim(coalesce(p_first, '')), 80), left(btrim(coalesce(p_last, '')), 80),
          left(btrim(coalesce(p_group, '')), 40), left(btrim(coalesce(p_email, '')), 160));
end;
$$;
revoke all on function public.log_registration_rejected(text, text, text, text) from public;
grant execute on function public.log_registration_rejected(text, text, text, text) to anon, authenticated;

drop function public.student_roster_claim(uuid, text, text, text);

create or replace function public.student_roster_claim(p_user uuid, p_first text, p_last text, p_group text, p_email text)
returns text[]
language plpgsql
security definer
set search_path = ''
as $$
declare
  rid bigint;
  rname text;
begin
  delete from auth.users u
  where u.email_confirmed_at is null
    and u.created_at < now() - interval '1 hour'
    and u.id in (
      select r.claimed_by from public.student_roster r
      where r.claimed_by is not null
        and (r.email is null or lower(r.email) = lower(coalesce(p_email, '')))
        and r.id in (select m.id from public._student_roster_match(p_first, p_last, p_group) m)
    );

  select r.id, r.full_name into rid, rname
  from public.student_roster r
  where r.claimed_by is null
    and (r.email is null or lower(r.email) = lower(coalesce(p_email, '')))
    and r.id in (select m.id from public._student_roster_match(p_first, p_last, p_group) m)
  order by r.id
  limit 1
  for update of r skip locked;

  if rid is null then
    raise exception 'student-not-in-roster' using errcode = '42501';
  end if;

  update public.student_roster set claimed_by = p_user, claimed_at = now() where id = rid;
  return public._student_roster_split(rname, p_first, p_last);
end;
$$;
revoke all on function public.student_roster_claim(uuid, text, text, text, text) from public, anon, authenticated;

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
  fn   text  := btrim(coalesce(meta ->> 'first_name', ''));
  ln   text  := btrim(coalesce(meta ->> 'last_name', ''));
  canon text[];
  locked boolean := false;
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
     and public.student_roster_enforced() then
    canon := public.student_roster_claim(new.id, fn, ln, gr, new.email);
    fn := canon[1];
    ln := canon[2];
    locked := true;
  end if;

  insert into public.profiles (id, email, first_name, last_name, role, specialty, group_name, identity_locked)
  values (new.id, new.email, fn, ln, 'student', sp, gr, locked);
  return new;
end;
$$;

update public.profiles p set identity_locked = true
where p.role = 'student' and exists (select 1 from public.student_roster r where r.claimed_by = p.id);

create or replace function public.profiles_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not public.super_admin_maintenance_on() then
    if new.is_super_admin is distinct from old.is_super_admin then
      raise exception 'super-admin-protected' using errcode = '42501';
    end if;
    if old.is_super_admin and (new.role is distinct from old.role or new.id is distinct from old.id) then
      raise exception 'super-admin-protected' using errcode = '42501';
    end if;
  end if;

  if current_user in ('anon', 'authenticated') then
    if new.id is distinct from old.id
       or new.email is distinct from old.email
       or new.firebase_uid is distinct from old.firebase_uid
       or new.created_at is distinct from old.created_at
       or new.degree is distinct from old.degree
       or new.identity_locked is distinct from old.identity_locked then
      raise exception 'Bu sahələr dəyişdirilə bilməz' using errcode = '42501';
    end if;

    if new.role is distinct from old.role
       and not (public.is_admin() and old.id <> (select auth.uid())) then
      raise exception 'Rolu dəyişmək icazəsi yoxdur' using errcode = '42501';
    end if;

    if old.id <> (select auth.uid())
       and (new.first_name, new.last_name, new.specialty, new.group_name)
           is distinct from
           (old.first_name, old.last_name, old.specialty, old.group_name) then
      raise exception 'Başqasının profilini dəyişmək icazəsi yoxdur' using errcode = '42501';
    end if;

    if old.identity_locked
       and (new.first_name, new.last_name, new.specialty, new.group_name)
           is distinct from
           (old.first_name, old.last_name, old.specialty, old.group_name) then
      raise exception 'identity-locked' using errcode = '42501';
    end if;

    if (new.specialty, new.group_name) is distinct from (old.specialty, old.group_name)
       and new.group_name is not null
       and not exists (
         select 1 from public.groups g
         where g.code = new.group_name and g.specialty = new.specialty and g.active) then
      raise exception 'invalid-placement';
    end if;
  end if;

  new.updated_at := now();
  return new;
end;
$$;

create or replace function public.admin_roster_stats()
returns table (group_code text, total bigint, registered bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'admin-only' using errcode = '42501';
  end if;
  return query
    select max(r.group_code), count(*), count(r.claimed_by)
    from public.student_roster r
    group by r.group_key
    order by max(r.group_code);
end;
$$;
revoke all on function public.admin_roster_stats() from public, anon;
grant execute on function public.admin_roster_stats() to authenticated;

create or replace function public.admin_roster_release(p_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid;
begin
  if not public.is_admin() then
    raise exception 'admin-only' using errcode = '42501';
  end if;
  select claimed_by into uid from public.student_roster where id = p_id for update;
  if not found then
    raise exception 'roster-not-found' using errcode = 'P0002';
  end if;
  update public.student_roster set claimed_by = null, claimed_at = null where id = p_id;
  if uid is not null then
    update public.profiles set identity_locked = false where id = uid;
  end if;
end;
$$;
revoke all on function public.admin_roster_release(bigint) from public, anon;
grant execute on function public.admin_roster_release(bigint) to authenticated;

create or replace function public.admin_roster_update(p_id bigint, p_full_name text, p_group_code text, p_email text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.student_roster;
  nfull text := btrim(regexp_replace(coalesce(p_full_name, ''), '\s+', ' ', 'g'));
  ngroup text := btrim(coalesce(p_group_code, ''));
  nmail text := nullif(lower(btrim(coalesce(p_email, ''))), '');
  prof public.profiles;
  canon text[];
  g record;
begin
  if not public.is_admin() then
    raise exception 'admin-only' using errcode = '42501';
  end if;
  if char_length(nfull) < 3 or char_length(ngroup) < 2 then
    raise exception 'invalid-roster-entry' using errcode = '22023';
  end if;
  select * into r from public.student_roster where id = p_id for update;
  if not found then
    raise exception 'roster-not-found' using errcode = 'P0002';
  end if;

  update public.student_roster
  set full_name = nfull, full_key = public._ck_fold(nfull),
      group_code = ngroup, group_key = public._ck_group_key(ngroup), email = nmail
  where id = p_id;

  if r.claimed_by is not null then
    select * into prof from public.profiles where id = r.claimed_by;
    if found then
      canon := public._student_roster_split(nfull, prof.first_name, prof.last_name);
      select gg.code, gg.specialty into g
      from public.groups gg
      where public._ck_group_key(gg.code) = public._ck_group_key(ngroup) and gg.active
      limit 1;
      update public.profiles
      set first_name = canon[1], last_name = canon[2],
          specialty = coalesce(g.specialty, specialty), group_name = coalesce(g.code, group_name)
      where id = prof.id;
    end if;
  end if;
end;
$$;
revoke all on function public.admin_roster_update(bigint, text, text, text) from public, anon;
grant execute on function public.admin_roster_update(bigint, text, text, text) to authenticated;

create or replace function public.student_roster_carry_over()
returns table (moved bigint, graduated bigint, removed bigint)
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.student_roster;
  n_id bigint;
  n_cnt int;
  n_group text;
  g record;
  mv bigint := 0;
  rm bigint;
begin
  for o in
    select * from public.student_roster where claimed_by is not null and not listed order by id
  loop
    select count(*), min(n.id) into n_cnt, n_id
    from public.student_roster n
    where n.listed and n.claimed_by is null and n.full_key = o.full_key and n.group_key <> o.group_key
      and (n.email is null or lower(n.email) = lower(coalesce((select p.email from public.profiles p where p.id = o.claimed_by), '')));
    if n_cnt = 1 then
      select n.group_key into n_group from public.student_roster n where n.id = n_id;
      update public.student_roster set claimed_by = null, claimed_at = null where id = o.id;
      update public.student_roster set claimed_by = o.claimed_by, claimed_at = o.claimed_at where id = n_id;
      select gg.code, gg.specialty into g
      from public.groups gg
      where public._ck_group_key(gg.code) = n_group and gg.active
      limit 1;
      if g.code is not null then
        update public.profiles set specialty = g.specialty, group_name = g.code where id = o.claimed_by;
      end if;
      delete from public.student_roster where id = o.id;
      mv := mv + 1;
    end if;
  end loop;

  delete from public.student_roster where claimed_by is null and not listed;
  get diagnostics rm = row_count;

  return query select mv, (select count(*) from public.student_roster where claimed_by is not null and not listed), rm;
end;
$$;
revoke all on function public.student_roster_carry_over() from public, anon, authenticated;
