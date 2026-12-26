grant update (title, questions) on public.quiz_banks to authenticated;
create policy quiz_update on public.quiz_banks for update to authenticated using (public.is_admin()) with check (public.is_admin());
