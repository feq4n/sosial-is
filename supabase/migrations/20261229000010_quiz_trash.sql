-- Silinən test bankları geri qaytarıla bilsin.
create table public.quiz_trash (
  id uuid primary key default gen_random_uuid(),
  bank jsonb not null,
  deleted_at timestamptz not null default now()
);
alter table public.quiz_trash enable row level security;
revoke all on public.quiz_trash from anon, authenticated;
grant select on public.quiz_trash to authenticated;
create policy quiz_trash_admin on public.quiz_trash for select to authenticated using (public.is_admin());

create or replace function public.quiz_to_trash() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.quiz_trash (bank) values (to_jsonb(old));
  return old;
end $$;
create trigger quiz_banks_trash before delete on public.quiz_banks
  for each row execute function public.quiz_to_trash();

create or replace function public.quiz_restore(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  insert into public.quiz_banks select (jsonb_populate_record(null::public.quiz_banks, t.bank)).* from public.quiz_trash t where t.id = p_id;
  delete from public.quiz_trash where id = p_id;
end $$;
revoke all on function public.quiz_restore(uuid) from public, anon;
grant execute on function public.quiz_restore(uuid) to authenticated;
