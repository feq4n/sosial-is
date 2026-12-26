-- Test banklarının audit jurnalı (mövcud admin_audit_log) və statistikası.
create trigger quiz_banks_audit after insert or update or delete on public.quiz_banks
  for each row execute function public.audit_row_change('test', 'title');

create or replace function public.quiz_bank_stats(p_bank uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  return (
    with p as (select * from public.quiz_progress where bank_id = p_bank)
    select jsonb_build_object(
      'students', (select count(distinct user_id) from p),
      'answers', (select coalesce(sum(correct_count + wrong_count), 0) from p),
      'correct', (select coalesce(sum(correct_count), 0) from p),
      'hardest', coalesce((
        select jsonb_agg(h) from (
          select question_id as id, sum(wrong_count) as wrong from p
          group by question_id having sum(wrong_count) > 0 order by 2 desc limit 5) h), '[]'::jsonb))
  );
end $$;
revoke all on function public.quiz_bank_stats(uuid) from public, anon;
grant execute on function public.quiz_bank_stats(uuid) to authenticated;
