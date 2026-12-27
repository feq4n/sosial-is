-- Tələbənin "sualda səhv var" bildirişi. Hər tələbə hər sualı bir dəfə bildirir.
create table public.quiz_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  question_id text not null check (char_length(question_id) <= 500),
  question text not null check (char_length(question) <= 1000),
  note text not null default '' check (char_length(note) <= 300),
  created_at timestamptz not null default now(),
  unique (user_id, question_id)
);
alter table public.quiz_reports enable row level security;
revoke all on public.quiz_reports from anon, authenticated;
grant insert (question_id, question, note), select, delete on public.quiz_reports to authenticated;
create policy quiz_reports_add on public.quiz_reports for insert to authenticated with check (user_id = auth.uid());
create policy quiz_reports_admin_read on public.quiz_reports for select to authenticated using (public.is_admin());
create policy quiz_reports_admin_delete on public.quiz_reports for delete to authenticated using (public.is_admin());
