-- Hər API-nin ixtisaslaşdığı iş növü.
alter table public.ai_providers add column task text not null default 'all' check (task in ('all','chat','explain','generate'));
drop function public.ai_providers_list();
drop function public.ai_provider_save(uuid,text,text,text,text,int,boolean);
create or replace function public.ai_providers_list()
returns table (id uuid, name text, base_url text, model text, key_tail text, priority int, enabled boolean, task text)
language plpgsql security definer set search_path = '' as $$
begin
  if not coalesce(public.is_super_admin_id(auth.uid()), false) then raise exception 'forbidden'; end if;
  return query select p.id, p.name, p.base_url, p.model, right(p.api_key, 4), p.priority, p.enabled, p.task
    from public.ai_providers p order by p.priority, p.name;
end $$;

-- p_id boşdursa əlavə edir; mövcud sətirdə boş açar köhnəsini saxlayır.
create or replace function public.ai_provider_save(p_id uuid, p_name text, p_url text, p_model text, p_key text, p_priority int, p_enabled boolean, p_task text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not coalesce(public.is_super_admin_id(auth.uid()), false) then raise exception 'forbidden'; end if;
  if p_id is null then
    insert into public.ai_providers (name, base_url, model, api_key, priority, enabled, task)
    values (p_name, p_url, p_model, p_key, p_priority, p_enabled, p_task);
  else
    -- Ünvan dəyişirsə açar yenidən yazılmalıdır: köhnə açar başqa serverə getməsin
    update public.ai_providers p set name = p_name, base_url = p_url, model = p_model, priority = p_priority, enabled = p_enabled, task = p_task,
      api_key = coalesce(nullif(p_key, ''), p.api_key)
    where p.id = p_id and (p.base_url = p_url or coalesce(p_key, '') <> '');
    if not found then raise exception 'key required'; end if;
  end if;
end $$;

revoke all on function public.ai_providers_list(), public.ai_provider_save(uuid,text,text,text,text,int,boolean,text) from public, anon;
grant execute on function public.ai_providers_list(), public.ai_provider_save(uuid,text,text,text,text,int,boolean,text) to authenticated;
