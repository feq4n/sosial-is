-- Bildiriş zəncirini yoxlamaq üçün: istifadəçi özünə test bildirişi göndərə bilər (saatda ən çox 5).
-- notifications INSERT -> Database Webhook -> /api/notify -> push. Müştəri cədvələ birbaşa yaza bilmir; yalnız bu funksiya.
create or replace function public.send_test_notification()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
begin
  if uid is null then
    raise exception 'login-required' using errcode = '42501';
  end if;
  if (select count(*) from public.notifications n
      where n.user_id = uid and n.kind = 'system' and n.title = 'Test bildirişi'
        and n.created_at > now() - interval '1 hour') >= 5 then
    raise exception 'message-rate-limit' using errcode = '54000';
  end if;
  perform public.push_notification(uid, 'system', 'Test bildirişi', 'Serverdən göndərilən test: bildirişlər işləyir.', '/dashboard/notifications');
end;
$$;
revoke all on function public.send_test_notification() from public, anon;
grant execute on function public.send_test_notification() to authenticated;
