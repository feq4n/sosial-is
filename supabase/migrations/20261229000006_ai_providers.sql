-- AI provayderləri. Açarları brauzer heç vaxt oxuya bilmir; yalnız server (service_role).
create table public.ai_providers (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 60),
  base_url text not null check (base_url like 'https://%'),
  model text not null check (char_length(model) between 1 and 100),
  api_key text not null check (char_length(api_key) between 8 and 500),
  priority int not null default 1,
  enabled boolean not null default true
);
alter table public.ai_providers enable row level security;
revoke all on public.ai_providers from anon, authenticated;
grant select on public.ai_providers to service_role;

create or replace function public.ai_providers_list()
returns table (id uuid, name text, base_url text, model text, key_tail text, priority int, enabled boolean)
language plpgsql security definer set search_path = '' as $$
begin
  if not coalesce(public.is_super_admin_id(auth.uid()), false) then raise exception 'forbidden'; end if;
  return query select p.id, p.name, p.base_url, p.model, right(p.api_key, 4), p.priority, p.enabled
    from public.ai_providers p order by p.priority, p.name;
end $$;

-- p_id boşdursa əlavə edir; mövcud sətirdə boş açar köhnəsini saxlayır.
create or replace function public.ai_provider_save(p_id uuid, p_name text, p_url text, p_model text, p_key text, p_priority int, p_enabled boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not coalesce(public.is_super_admin_id(auth.uid()), false) then raise exception 'forbidden'; end if;
  if p_id is null then
    insert into public.ai_providers (name, base_url, model, api_key, priority, enabled)
    values (p_name, p_url, p_model, p_key, p_priority, p_enabled);
  else
    -- Ünvan dəyişirsə açar yenidən yazılmalıdır: köhnə açar başqa serverə getməsin
    update public.ai_providers p set name = p_name, base_url = p_url, model = p_model, priority = p_priority, enabled = p_enabled,
      api_key = coalesce(nullif(p_key, ''), p.api_key)
    where p.id = p_id and (p.base_url = p_url or coalesce(p_key, '') <> '');
    if not found then raise exception 'key required'; end if;
  end if;
end $$;

create or replace function public.ai_provider_delete(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not coalesce(public.is_super_admin_id(auth.uid()), false) then raise exception 'forbidden'; end if;
  delete from public.ai_providers where id = p_id;
end $$;
revoke all on function public.ai_providers_list(), public.ai_provider_delete(uuid), public.ai_provider_save(uuid,text,text,text,text,int,boolean) from public, anon;
grant execute on function public.ai_providers_list(), public.ai_provider_delete(uuid), public.ai_provider_save(uuid,text,text,text,text,int,boolean) to authenticated;
