-- AI izahlarını admin silə bilsin; bərpada interval statistikası da qayıtsın.
alter table public.ai_cache add column question text not null default '';
grant select, delete on public.ai_cache to authenticated;
create policy ai_cache_admin_read on public.ai_cache for select to authenticated using (public.is_admin());
create policy ai_cache_admin_delete on public.ai_cache for delete to authenticated using (public.is_admin());

alter table public.quiz_trash add column progress jsonb not null default '[]';
create or replace function public.quiz_to_trash() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.quiz_trash (bank, progress)
  values (to_jsonb(old), (select coalesce(jsonb_agg(to_jsonb(p)), '[]') from public.quiz_progress p where p.bank_id = old.id));
  return old;
end $$;
create or replace function public.quiz_restore(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare t public.quiz_trash;
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  select * into t from public.quiz_trash where id = p_id;
  if not found then return; end if;
  insert into public.quiz_banks select (jsonb_populate_record(null::public.quiz_banks, t.bank)).*;
  insert into public.quiz_progress
    select r.* from jsonb_populate_recordset(null::public.quiz_progress, t.progress) r
    where exists (select 1 from auth.users u where u.id = r.user_id);
  delete from public.quiz_trash where id = p_id;
end $$;
