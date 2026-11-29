-- =====================================================================
-- Admin tənzimləmələri, 2-ci mərhələ
--
--   1) site_config yeni açarlar: seo, categories, schedule, auth, ai, templates
--   2) site_config_history: hər saxlamadan əvvəlki versiya (geri qaytarmaq üçün), son 30 saxlanılır; YALNIZ admin
--   3) notif_text(): bildiriş mətninin admin şablonu ilə qurulması (push və e-poçt eyni notifications sətrindən gedir)
--      + 4 tətik funksiyasının mətn hissəsi şablona bağlanır. Tətiklər, RLS və məntiq dəyişmir.
-- Bu fayl 20261129000001_site_customization.sql-dən SONRA işə salınır.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Yeni açarlar
-- ---------------------------------------------------------------------
alter table public.site_config drop constraint site_config_key_valid;
alter table public.site_config add constraint site_config_key_valid check (key in (
  'theme', 'texts', 'nav', 'home', 'features', 'branding', 'custom_css',
  'seo', 'categories', 'schedule', 'auth', 'ai', 'templates'
));

insert into public.site_config (key, value) values
  ('seo', '{}'::jsonb), ('categories', '{}'::jsonb), ('schedule', '{}'::jsonb),
  ('auth', '{}'::jsonb), ('ai', '{}'::jsonb), ('templates', '{}'::jsonb)
on conflict (key) do nothing;

-- ---------------------------------------------------------------------
-- 2) Tarixçə
-- ---------------------------------------------------------------------
create table public.site_config_history (
  id           uuid primary key default gen_random_uuid(),
  created_at   timestamptz not null default now(),
  created_by   uuid default auth.uid() references auth.users (id) on delete set null,
  note         text not null default '' check (char_length(note) <= 200),
  -- Bu saxlama nəyi dəyişdi (bölmə açarları); snapshot isə dəyişiklikdən ƏVVƏLKİ tam konfiqurasiyadır.
  changed_keys text[] not null default '{}',
  snapshot     jsonb not null check (octet_length(snapshot::text) <= 600000)
);
create index site_config_history_created_idx on public.site_config_history (created_at desc);

alter table public.site_config_history enable row level security;
revoke all on public.site_config_history from anon, authenticated;
grant select, insert, delete on public.site_config_history to authenticated;

create policy site_config_history_select on public.site_config_history
  for select to authenticated using (public.is_admin());
create policy site_config_history_insert on public.site_config_history
  for insert to authenticated with check (public.is_admin());
create policy site_config_history_delete on public.site_config_history
  for delete to authenticated using (public.is_admin());
-- update siyasəti yoxdur: tarixçə dəyişdirilə bilməz.

-- Yalnız son 30 versiya qalır.
create or replace function public.site_config_history_prune()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.site_config_history
  where id in (select id from public.site_config_history order by created_at desc, id offset 30);
  return null;
end;
$$;
revoke all on function public.site_config_history_prune() from public, anon, authenticated;

create trigger site_config_history_prune_trg
  after insert on public.site_config_history
  for each statement execute function public.site_config_history_prune();

-- ---------------------------------------------------------------------
-- 3) Bildiriş şablonları
-- ---------------------------------------------------------------------
-- site_config 'templates' sətrində düz açarlar: 'message.title', 'reply.body' və s. Boş/yoxdursa p_default istifadə olunur.
-- Yer tutucular {ad} formatındadır; p_vars-da olmayan yer tutucu olduğu kimi qalır. Nəticə 160/500 simvolla push_notification-da kəsilir.
create or replace function public.notif_text(p_key text, p_default text, p_vars jsonb default '{}'::jsonb)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  tpl text;
  k   text;
  v   text;
begin
  select nullif(btrim(value ->> p_key), '') into tpl
  from public.site_config where key = 'templates';
  tpl := coalesce(left(tpl, 300), p_default);
  for k, v in select * from jsonb_each_text(coalesce(p_vars, '{}'::jsonb)) loop
    tpl := replace(tpl, '{' || k || '}', coalesce(v, ''));
  end loop;
  return tpl;
end;
$$;
revoke all on function public.notif_text(text, text, jsonb) from public, anon, authenticated;

-- Yeni mesaj / qonaq mesajı -> əməkdaşa (məntiq 20261121000001-dəki ilə eynidir)
create or replace function public.notify_on_staff_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v jsonb := jsonb_build_object('sender', coalesce(nullif(new.sender_name, ''), 'Qonaq'), 'subject', new.subject);
begin
  if new.sender_id is null then
    if new.client_key is not null and exists (
      select 1 from public.staff_messages m
      where m.client_key = new.client_key
        and m.recipient_id = new.recipient_id
        and m.id <> new.id
        and m.created_at > now() - interval '15 minutes'
    ) then
      return new;
    end if;
    perform public.push_notification(
      new.recipient_id, 'message',
      public.notif_text('guest.title', 'Sosial İş: təsdiqlənməmiş qonaq mesajı ({sender})', v),
      public.notif_text('guest.body', '{subject}', v),
      '/admin/inbox'
    );
    return new;
  end if;

  perform public.push_notification(
    new.recipient_id, 'message',
    public.notif_text('message.title', 'Sosial İş: {sender} sizə mesaj göndərdi', v),
    public.notif_text('message.body', '{subject}', v),
    '/admin/inbox'
  );
  return new;
end;
$$;
revoke all on function public.notify_on_staff_message() from public;

-- Mesaj oxundu -> hesabı olan tələbəyə
create or replace function public.notify_on_staff_message_read()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v jsonb;
begin
  if old.status = 'sent' and new.status = 'read' and new.sender_id is not null then
    v := jsonb_build_object('subject', new.subject);
    perform public.push_notification(
      new.sender_id, 'message_read',
      public.notif_text('read.title', 'Sosial İş: mesajınız oxundu', v),
      public.notif_text('read.body', '{subject}', v),
      '/dashboard/messages'
    );
  end if;
  return new;
end;
$$;
revoke all on function public.notify_on_staff_message_read() from public;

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
  v jsonb;
begin
  select sender_id, recipient_id, subject into m from public.staff_messages where id = new.message_id;
  if not found then return new; end if;
  to_staff := new.author_id = m.sender_id;
  target := case when to_staff then m.recipient_id else m.sender_id end;
  v := jsonb_build_object('sender', coalesce(nullif(new.author_name, ''), 'İstifadəçi'), 'text', left(new.body, 200));
  perform public.push_notification(
    target, 'reply',
    public.notif_text('reply.title', 'Sosial İş: {sender} cavab yazdı', v),
    public.notif_text('reply.body', '{text}', v),
    case when to_staff then '/admin/inbox' else '/dashboard/messages' end
  );
  return new;
end;
$$;
revoke all on function public.notify_on_staff_reply() from public;

-- Form dərc olundu -> auditoriyadakı tələbələrə
create or replace function public.notify_on_form_published()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v jsonb;
  t text;
  b text;
begin
  if new.status = 'published' and (tg_op = 'INSERT' or old.status is distinct from 'published') then
    v := jsonb_build_object('title', left(new.title, 300));
    t := left(btrim(public.notif_text('form.title', 'Sosial İş: yeni form açıldı', v)), 160);
    b := left(public.notif_text('form.body', '{title}', v), 300);
    insert into public.notifications (user_id, kind, title, body, href)
    select p.id, 'form', t, b, '/f/' || new.slug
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
