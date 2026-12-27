\set ON_ERROR_STOP 1
begin;
do $$
declare s public.ai_provider_stats;
begin
  perform public.ai_provider_mark('env', false, 429, 'm', 60, 0, 0);
  perform public.ai_provider_mark('env', true, 200, '', 0, 5, 9);
  select * into s from public.ai_provider_stats where id = 'env';
  if s.ok_today <> 1 or s.errors_today <> 1 or s.cooling_until is not null or s.model <> 'm' or s.remaining_requests <> 5 then raise exception 'FAIL %', s; end if;
  if has_function_privilege('authenticated', 'public.ai_provider_mark(text,boolean,int,text,int,int,int)', 'execute') then raise exception 'FAIL mark is public'; end if;
  begin
    perform public.ai_provider_status();
    raise exception 'FAIL status open';
  exception when others then
    if sqlerrm <> 'forbidden' then raise; end if;
  end;
  raise notice 'PASS ai status';
end $$;
rollback;
do $$ begin
  if has_function_privilege('authenticated', 'public.ai_provider_save(uuid,text,text,text,text,int,boolean,text)', 'execute') then raise exception 'FAIL direct save is open'; end if;
  raise notice 'PASS verified only';
end $$;
