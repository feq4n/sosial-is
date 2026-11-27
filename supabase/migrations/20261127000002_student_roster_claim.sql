alter table public.student_roster
  add column claimed_by uuid references auth.users (id) on delete set null,
  add column claimed_at timestamptz;

create unique index student_roster_claimed_by_key on public.student_roster (claimed_by) where claimed_by is not null;

revoke execute on function public.student_roster_allows(text, text, text) from anon, authenticated;

create or replace function public._student_roster_match(p_first text, p_last text, p_group text)
returns setof public.student_roster
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  q text := public._ck_fold(coalesce(p_last, '') || ' ' || coalesce(p_first, ''));
  g text := public._ck_group_key(p_group);
begin
  if char_length(btrim(coalesce(p_first, ''))) < 2 or char_length(btrim(coalesce(p_last, ''))) < 2 or g = '' then
    return;
  end if;
  return query
    select r.* from public.student_roster r
    where r.group_key = g
      and (r.full_key = q or left(r.full_key, char_length(q) + 1) = q || ' ');
end;
$$;
revoke all on function public._student_roster_match(text, text, text) from public, anon, authenticated;

create or replace function public._student_roster_split(p_full text, p_first text, p_last text)
returns text[]
language sql
immutable
set search_path = ''
as $$
  with n as (
    select
      coalesce(array_length(string_to_array(public._ck_fold(p_last), ' '), 1), 0) as nl,
      coalesce(array_length(string_to_array(public._ck_fold(p_first), ' '), 1), 0) as nf,
      regexp_split_to_array(btrim(replace(coalesce(p_full, ''), chr(160), ' ')), '\s+') as parts
  )
  select array[
    coalesce(nullif(array_to_string(parts[nl + 1 : nl + nf], ' '), ''), btrim(coalesce(p_first, ''))),
    coalesce(nullif(array_to_string(parts[1 : nl], ' '), ''), btrim(coalesce(p_last, '')))
  ]
  from n;
$$;
revoke all on function public._student_roster_split(text, text, text) from public, anon, authenticated;

create or replace function public.student_roster_claim(p_user uuid, p_first text, p_last text, p_group text)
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
        and r.id in (select m.id from public._student_roster_match(p_first, p_last, p_group) m)
    );

  select r.id, r.full_name into rid, rname
  from public.student_roster r
  where r.claimed_by is null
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
revoke all on function public.student_roster_claim(uuid, text, text, text) from public, anon, authenticated;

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
    canon := public.student_roster_claim(new.id, fn, ln, gr);
    fn := canon[1];
    ln := canon[2];
  end if;

  insert into public.profiles (id, email, first_name, last_name, role, specialty, group_name)
  values (new.id, new.email, fn, ln, 'student', sp, gr);
  return new;
end;
$$;

do $$
declare
  p record;
  rid bigint;
  rname text;
  canon text[];
begin
  for p in
    select id, first_name, last_name, group_name from public.profiles
    where role = 'student' order by created_at
  loop
    select r.id, r.full_name into rid, rname
    from public.student_roster r
    where r.claimed_by is null
      and r.id in (select m.id from public._student_roster_match(p.first_name, p.last_name, p.group_name) m)
    order by r.id
    limit 1;
    if rid is not null then
      update public.student_roster set claimed_by = p.id, claimed_at = now() where id = rid;
      canon := public._student_roster_split(rname, p.first_name, p.last_name);
      update public.profiles set first_name = canon[1], last_name = canon[2] where id = p.id;
    end if;
  end loop;
end $$;
