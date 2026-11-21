-- Bildiriş mətnləri daha açıqdır (brauzerlərin "spam ola bilər" qiymətləndirməsini azaltmaq üçün sayt adı və kim yazdığı göstərilir).
-- Yalnız funksiyaların mətni dəyişir; tətiklər və RLS toxunulmazdır. Təkrar işə salmaq təhlükəsizdir.

create or replace function public.notify_on_staff_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.push_notification(
    new.recipient_id, 'message',
    'Sosial İş: ' || coalesce(nullif(new.sender_name, ''), 'Qonaq') || ' sizə mesaj göndərdi',
    new.subject,
    '/admin/inbox'
  );
  return new;
end;
$$;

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
      'Sosial İş: mesajınız oxundu', new.subject, '/dashboard/messages'
    );
  end if;
  return new;
end;
$$;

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
    'Sosial İş: ' || coalesce(nullif(new.author_name, ''), 'İstifadəçi') || ' cavab yazdı',
    left(new.body, 200),
    case when to_staff then '/admin/inbox' else '/dashboard/messages' end
  );
  return new;
end;
$$;

create or replace function public.notify_on_form_published()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'published' and (tg_op = 'INSERT' or old.status is distinct from 'published') then
    insert into public.notifications (user_id, kind, title, body, href)
    select p.id, 'form', 'Sosial İş: yeni form açıldı', left(new.title, 300), '/f/' || new.slug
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
