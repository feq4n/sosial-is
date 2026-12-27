grant insert, update on public.ai_providers to service_role;
revoke execute on function public.ai_provider_save(uuid,text,text,text,text,int,boolean,text) from authenticated;

create or replace function public.ai_provider_toggle(p_id uuid, p_enabled boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not coalesce(public.is_super_admin_id(auth.uid()), false) then raise exception 'forbidden'; end if;
  if p_enabled then raise exception 'verification required'; end if;
  update public.ai_providers set enabled = false where id = p_id;
end $$;
