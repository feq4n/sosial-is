-- Bilik ruleti: Risk artıq XP yox, can verir. Düz cavab: +2 can, səhv cavab: -2 can.
-- Qonaq və hesablı oyunçu üçün eynidir.
do $$
declare d text := pg_get_functiondef('public._duel_tick(uuid)'::regprocedure);
  a text := 'set bonus = bonus + 10';
begin
  if position(a in d) = 0 then raise exception 'risk bonusu tapılmadı'; end if;
  execute replace(d, a, 'set lives = lives + 2');
end $$;
notify pgrst, 'reload schema';
