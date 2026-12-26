-- Hər suala sabit ID. Sual mətni və cavablar dəyişmir.
create or replace function public.quiz_assign_ids() returns trigger
language plpgsql set search_path = '' as $$
begin
  select jsonb_agg(case when s.rn = 1 and coalesce(s.e->>'id', '') <> '' then s.e
                        else s.e || jsonb_build_object('id', gen_random_uuid()) end order by s.ord)
    into new.questions
  from (select t.e, t.ord, row_number() over (partition by t.e->>'id' order by t.ord) as rn
        from jsonb_array_elements(new.questions) with ordinality as t(e, ord)) s;
  return new;
end $$;
create trigger quiz_banks_assign_ids before insert or update of questions on public.quiz_banks
  for each row execute function public.quiz_assign_ids();
update public.quiz_banks set questions = questions;
