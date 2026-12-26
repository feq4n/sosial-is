alter table public.quiz_banks add column share_token uuid not null unique default gen_random_uuid();
-- Siyahını yalnız admin görür; başqaları testi yalnız link kodu ilə açır.
drop policy quiz_read on public.quiz_banks;
create policy quiz_read on public.quiz_banks for select to authenticated using (public.is_admin());
create function public.get_quiz(p_token uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', id, 'title', title, 'questions', questions)
  from public.quiz_banks where share_token = p_token
$$;
revoke all on function public.get_quiz(uuid) from public;
grant execute on function public.get_quiz(uuid) to anon, authenticated;
