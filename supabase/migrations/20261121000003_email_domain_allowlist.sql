create or replace function public.email_domain_allowed(p_email text)
returns boolean
language plpgsql
stable
set search_path = ''
as $$
declare
  raw text := coalesce(current_setting('app.allowed_email_domains', true), '');
  domains text[];
  d text := lower(split_part(coalesce(p_email, ''), '@', 2));
begin
  select coalesce(array_agg(lower(btrim(x))) filter (where btrim(x) <> ''), '{}')
    into domains
  from unnest(string_to_array(raw, ',')) as x;
  if cardinality(domains) = 0 then
    return true;
  end if;
  return d <> '' and d = any (domains);
end;
$$;
revoke all on function public.email_domain_allowed(text) from public, anon, authenticated;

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
