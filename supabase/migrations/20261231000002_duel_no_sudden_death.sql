-- Bilik ruleti: 30-cu raunddan sonrakı "qəfil ölüm" ləğv edilir.
-- O qayda düz cavab verənlərdən ən ləngindən də can aparırdı.
do $$
declare d text := pg_get_functiondef('public._duel_tick(uuid)'::regprocedure);
  a text := 'if r.round > 30 then';
begin
  if position(a in d) = 0 then raise exception 'qəfil ölüm şərti tapılmadı'; end if;
  execute replace(d, a, 'if false then -- qəfil ölüm söndürülüb');
end $$;
notify pgrst, 'reload schema';
