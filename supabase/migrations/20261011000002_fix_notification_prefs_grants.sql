-- notification_prefs: upsert user_id-ni də göndərir; sütun icazəsi olmadığı üçün 42501 ("icazəniz yoxdur") xətası verirdi.
-- RLS siyasətləri (user_id = auth.uid()) dəyişmir. Təkrar işə salmaq təhlükəsizdir.
grant insert (user_id, push_on, email_on), update (user_id, push_on, email_on) on public.notification_prefs to authenticated;
