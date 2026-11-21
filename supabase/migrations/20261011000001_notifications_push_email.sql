-- =====================================================================
-- Daimi bildirişlər + brauzer push abunəlikləri + e-poçt üstünlüyü
--
-- Mövcud migrasiyalara və RLS siyasətlərinə toxunulmur; yalnız əlavə edilir.
--
-- 1) public.notifications: istifadəçiyə ünvanlanmış daimi bildirişlər.
--    Müştəri YAZA BİLMƏZ: sətirlər yalnız aşağıdakı security definer tətikləri ilə yaranır.
--    İstifadəçi yalnız öz sətirlərini görür; yeganə dəyişə bildiyi sahə read_at-dır; silə bilər.
-- 2) public.push_subscriptions: Web Push abunəlikləri (yalnız sahibi görür/yaradır/silir).
--    Push GÖNDƏRMƏ serverdə (api/notify.ts) həyata keçirilir; açıqlar brauzerə çatmır.
-- 3) public.notification_prefs: istifadəçinin push / e-poçt seçimi (susmaya görə hər ikisi açıq).
-- 4) Tətiklər: yeni mesaj, yeni cavab, mesajın oxunması, yeni form.
--
-- Çatdırılma (push + e-poçt): notifications cədvəlinə Supabase Database Webhook (INSERT) qurulur ->
-- POST https://<sayt>/api/notify (başlıq: x-webhook-secret). Bax: NOTIFICATIONS.md.
-- =====================================================================

-- ---------------------------------------------------------------------
-- notifications
-- ---------------------------------------------------------------------
create table public.notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  kind       text not null check (kind in ('message', 'reply', 'message_read', 'form', 'schedule', 'system')),
  title      text not null check (char_length(title) between 1 and 160),
  body       text not null default '' check (char_length(body) <= 500),
  href       text not null default '' check (char_length(href) <= 300 and (href = '' or href like '/%')),
  created_at timestamptz not null default now(),
  read_at    timestamptz
);

create index notifications_user_idx   on public.notifications (user_id, created_at desc);
create index notifications_unread_idx on public.notifications (user_id) where read_at is null;

comment on table public.notifications is
  'Daimi istifadəçi bildirişləri. Yalnız tətiklər yazır; istifadəçi yalnız read_at dəyişə və silə bilər. INSERT webhook-u push/e-poçt göndərir.';

alter table public.notifications enable row level security;
revoke all on public.notifications from anon, authenticated;

grant select on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;
grant delete on public.notifications to authenticated;

create policy notifications_select_own on public.notifications
  for select to authenticated using (user_id = (select auth.uid()));
create policy notifications_update_own on public.notifications
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy notifications_delete_own on public.notifications
  for delete to authenticated using (user_id = (select auth.uid()));

-- read_at yalnız null -> vaxt keçidi ola bilər (geri qaytarmaq və saxta vaxt yoxdur).
create or replace function public.notifications_before_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.read_at is not null then
    new.read_at := coalesce(old.read_at, now());
  else
    new.read_at := old.read_at;
  end if;
  return new;
end;
$$;
revoke all on function public.notifications_before_update() from public;

create trigger notifications_before_update_trg
  before update on public.notifications
  for each row execute function public.notifications_before_update();

-- Hamısını oxunmuş et (bir sorğu ilə).
create or replace function public.mark_all_notifications_read()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  n integer;
begin
  if (select auth.uid()) is null then return 0; end if;
  update public.notifications set read_at = now()
   where user_id = (select auth.uid()) and read_at is null;
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke all on function public.mark_all_notifications_read() from public;
grant execute on function public.mark_all_notifications_read() to authenticated;

-- Daxili köməkçi: yalnız tətiklər çağırır (müştəriyə açıq deyil).
create or replace function public.push_notification(
  p_user uuid, p_kind text, p_title text, p_body text, p_href text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_user is null then return; end if;
  insert into public.notifications (user_id, kind, title, body, href)
  values (p_user, p_kind, left(btrim(p_title), 160), left(coalesce(p_body, ''), 500), coalesce(p_href, ''));
end;
$$;
revoke all on function public.push_notification(uuid, text, text, text, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- push_subscriptions
-- ---------------------------------------------------------------------
create table public.push_subscriptions (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  endpoint   text not null check (char_length(endpoint) between 20 and 1000 and endpoint like 'https://%'),
  p256dh     text not null check (char_length(p256dh) between 20 and 200),
  auth       text not null check (char_length(auth) between 8 and 100),
  user_agent text not null default '' check (char_length(user_agent) <= 300),
  created_at timestamptz not null default now(),
  unique (endpoint)
);
create index push_subscriptions_user_idx on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from anon, authenticated;
grant select, delete on public.push_subscriptions to authenticated;
grant insert (endpoint, p256dh, auth, user_agent) on public.push_subscriptions to authenticated;

create policy push_subscriptions_select_own on public.push_subscriptions
  for select to authenticated using (user_id = (select auth.uid()));
create policy push_subscriptions_insert_own on public.push_subscriptions
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy push_subscriptions_delete_own on public.push_subscriptions
  for delete to authenticated using (user_id = (select auth.uid()));

-- Eyni cihaz başqa hesabla daxil olubsa, abunəlik yeni hesaba keçir (köhnə sətir silinir).
create or replace function public.push_subscriptions_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.push_subscriptions where endpoint = new.endpoint and user_id <> new.user_id;
  if (select count(*) from public.push_subscriptions where user_id = new.user_id) >= 10 then
    raise exception 'too-many-subscriptions' using errcode = '54000';
  end if;
  return new;
end;
$$;
revoke all on function public.push_subscriptions_before_insert() from public;

create trigger push_subscriptions_before_insert_trg
  before insert on public.push_subscriptions
  for each row execute function public.push_subscriptions_before_insert();

-- ---------------------------------------------------------------------
-- notification_prefs
-- ---------------------------------------------------------------------
create table public.notification_prefs (
  user_id    uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  push_on    boolean not null default true,
  email_on   boolean not null default true,
  updated_at timestamptz not null default now()
);

alter table public.notification_prefs enable row level security;
revoke all on public.notification_prefs from anon, authenticated;
grant select on public.notification_prefs to authenticated;
-- user_id də yazılır (upsert göndərir); RLS with check onu auth.uid() ilə məhdudlaşdırır.
grant insert (user_id, push_on, email_on), update (user_id, push_on, email_on) on public.notification_prefs to authenticated;

create policy notification_prefs_select_own on public.notification_prefs
  for select to authenticated using (user_id = (select auth.uid()));
create policy notification_prefs_insert_own on public.notification_prefs
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy notification_prefs_update_own on public.notification_prefs
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create or replace function public.notification_prefs_touch()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
revoke all on function public.notification_prefs_touch() from public;

create trigger notification_prefs_touch_trg
  before insert or update on public.notification_prefs
  for each row execute function public.notification_prefs_touch();

-- ---------------------------------------------------------------------
-- Tətiklər
-- ---------------------------------------------------------------------
-- Yeni mesaj -> əməkdaşa
create or replace function public.notify_on_staff_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.push_notification(
    new.recipient_id, 'message',
    'Yeni mesaj: ' || coalesce(nullif(new.sender_name, ''), 'Qonaq'),
    new.subject,
    '/admin/inbox'
  );
  return new;
end;
$$;
revoke all on function public.notify_on_staff_message() from public;

create trigger staff_messages_notify_trg
  after insert on public.staff_messages
  for each row execute function public.notify_on_staff_message();

-- Mesaj oxundu -> hesabı olan tələbəyə
create or replace function public.notify_on_staff_message_read()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.status = 'sent' and new.status = 'read' and new.sender_id is not null then
    perform public.push_notification(
      new.sender_id, 'message_read',
      'Mesajınız oxundu', new.subject, '/dashboard/messages'
    );
  end if;
  return new;
end;
$$;
revoke all on function public.notify_on_staff_message_read() from public;

create trigger staff_messages_read_notify_trg
  after update of status on public.staff_messages
  for each row execute function public.notify_on_staff_message_read();

-- Yeni cavab -> qarşı tərəfə
create or replace function public.notify_on_staff_reply()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  m record;
  target uuid;
  to_staff boolean;
begin
  select sender_id, recipient_id, subject into m from public.staff_messages where id = new.message_id;
  if not found then return new; end if;
  to_staff := new.author_id = m.sender_id;
  target := case when to_staff then m.recipient_id else m.sender_id end;
  perform public.push_notification(
    target, 'reply',
    'Yeni cavab: ' || coalesce(nullif(new.author_name, ''), 'İstifadəçi'),
    left(new.body, 200),
    case when to_staff then '/admin/inbox' else '/dashboard/messages' end
  );
  return new;
end;
$$;
revoke all on function public.notify_on_staff_reply() from public;

create trigger staff_message_replies_notify_trg
  after insert on public.staff_message_replies
  for each row execute function public.notify_on_staff_reply();

-- Form dərc olundu -> auditoriyadakı tələbələrə
create or replace function public.notify_on_form_published()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'published' and (tg_op = 'INSERT' or old.status is distinct from 'published') then
    insert into public.notifications (user_id, kind, title, body, href)
    select p.id, 'form', 'Yeni form açıldı', left(new.title, 300), '/f/' || new.slug
    from public.profiles p
    where p.role = 'student'
      and (
        new.audience_mode = 'all'
        or p.group_name = any (new.audience_groups)
        or p.specialty = any (new.audience_specialties)
      );
  end if;
  return new;
end;
$$;
revoke all on function public.notify_on_form_published() from public;

create trigger forms_notify_trg
  after insert or update of status on public.forms
  for each row execute function public.notify_on_form_published();

-- ---------------------------------------------------------------------
-- Realtime publication (təkrar işə salmaq təhlükəsizdir)
-- ---------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifications'
     ) then
    alter publication supabase_realtime add table public.notifications;
  end if;
end $$;
