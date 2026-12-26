create table public.quiz_banks (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 200),
  questions jsonb not null check (jsonb_typeof(questions) = 'array' and jsonb_array_length(questions) between 1 and 2000),
  created_at timestamptz not null default now()
);
alter table public.quiz_banks enable row level security;
revoke all on public.quiz_banks from anon;
grant select, insert, delete on public.quiz_banks to authenticated;
create policy quiz_read on public.quiz_banks for select to authenticated using (true);
create policy quiz_insert on public.quiz_banks for insert to authenticated with check (public.is_admin());
create policy quiz_delete on public.quiz_banks for delete to authenticated using (public.is_admin());
