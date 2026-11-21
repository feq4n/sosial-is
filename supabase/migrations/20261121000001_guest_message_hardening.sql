alter table public.staff_messages
  add column if not exists sender_verified boolean not null default false;

update public.staff_messages set sender_verified = true where sender_id is not null and not sender_verified;

create or replace function public.staff_message_client_key()
returns text
language sql
stable
set search_path = ''
as $$ select nullif(btrim(coalesce(current_setting('app.guest_client_key', true), '')), '') $$;
revoke all on function public.staff_message_client_key() from public, anon, authenticated;

create or replace function public.staff_messages_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  s_name text;
  s_group text;
  r_name text;
begin
  new.status := 'sent';
  new.read_at := null;
  new.created_at := now();
  new.subject := btrim(new.subject);
  new.message := btrim(new.message);
  new.sender_verified := new.sender_id is not null;

  if new.sender_id is not null then
    select btrim(p.first_name || ' ' || p.last_name), nullif(btrim(coalesce(p.group_name, '')), '')
      into s_name, s_group
    from public.profiles p
    where p.id = new.sender_id;
    if s_name is null then
      raise exception 'login-required' using errcode = '42501';
    end if;
    s_group := coalesce(s_group, new.sender_group);
  else
    s_name := new.sender_name;
    s_group := new.sender_group;
  end if;

  s_name := btrim(regexp_replace(coalesce(s_name, ''), '\s+', ' ', 'g'));
  s_group := btrim(regexp_replace(coalesce(s_group, ''), '\s+', ' ', 'g'));

  if s_name = '' or char_length(s_name) > 100 then
    raise exception 'invalid-sender-name' using errcode = '23514';
  end if;
  if s_group = '' or char_length(s_group) > 50 then
    raise exception 'invalid-sender-group' using errcode = '23514';
  end if;

  if new.sender_id is not null and new.sender_id = new.recipient_id then
    raise exception 'message-self' using errcode = '23514';
  end if;

  select t.full_name into r_name
  from public.team_members t
  join public.profiles p on p.id = t.profile_id
  where t.profile_id = new.recipient_id and t.active and p.role in ('admin', 'editor');
  if r_name is null then
    raise exception 'invalid-recipient' using errcode = '23514';
  end if;

  new.sender_key := coalesce(new.sender_id::text, 'guest:' || md5(lower(s_name) || '|' || lower(s_group)));
  new.client_key := case when new.sender_id is null then public.staff_message_client_key() else null end;

  if new.sender_id is null and new.client_key is null then
    raise exception 'client-key-required' using errcode = '42501';
  end if;

  if (select count(*) from public.staff_messages m
      where m.sender_key = new.sender_key and m.created_at > now() - interval '1 hour') >= 20 then
    raise exception 'message-rate-limit' using errcode = '54000';
  end if;

  if new.sender_id is null then
    if (select count(*) from public.staff_messages m
        where m.client_key = new.client_key and m.created_at > now() - interval '1 hour') >= 5 then
      raise exception 'message-rate-limit' using errcode = '54000';
    end if;
    if (select count(*) from public.staff_messages m
        where m.sender_id is null and m.recipient_id = new.recipient_id
          and m.created_at > now() - interval '1 hour') >= 30 then
      raise exception 'message-rate-limit' using errcode = '54000';
    end if;
  end if;

  new.sender_name := s_name;
  new.sender_group := s_group;
  new.recipient_name := r_name;
  return new;
end;
$$;
revoke all on function public.staff_messages_before_insert() from public;

create or replace function public.send_staff_message(
  p_recipient_id uuid,
  p_subject text,
  p_message text,
  p_sender_name text default null,
  p_sender_group text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_id uuid;
begin
  if (select auth.uid()) is null then
    raise exception 'login-required' using errcode = '42501';
  end if;
  if p_recipient_id is null then
    raise exception 'invalid-recipient' using errcode = '23514';
  end if;

  insert into public.staff_messages (sender_id, recipient_id, subject, message, sender_name, sender_group)
  values (
    (select auth.uid()),
    p_recipient_id,
    coalesce(p_subject, ''),
    coalesce(p_message, ''),
    coalesce(p_sender_name, ''),
    coalesce(p_sender_group, '')
  )
  returning id into new_id;

  return new_id;
end;
$$;
revoke all on function public.send_staff_message(uuid, text, text, text, text) from public, anon;
grant execute on function public.send_staff_message(uuid, text, text, text, text) to authenticated;

create or replace function public.send_guest_staff_message(
  p_recipient_id uuid,
  p_subject text,
  p_message text,
  p_sender_name text,
  p_sender_group text,
  p_client_key text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_id uuid;
begin
  if p_client_key is null or p_client_key !~ '^ip:[0-9a-f]{32}$' then
    raise exception 'client-key-required' using errcode = '42501';
  end if;
  if p_recipient_id is null then
    raise exception 'invalid-recipient' using errcode = '23514';
  end if;

  perform set_config('app.guest_client_key', p_client_key, true);

  insert into public.staff_messages (sender_id, recipient_id, subject, message, sender_name, sender_group)
  values (
    null,
    p_recipient_id,
    coalesce(p_subject, ''),
    coalesce(p_message, ''),
    coalesce(p_sender_name, ''),
    coalesce(p_sender_group, '')
  )
  returning id into new_id;

  perform set_config('app.guest_client_key', '', true);
  return new_id;
end;
$$;
revoke all on function public.send_guest_staff_message(uuid, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.send_guest_staff_message(uuid, text, text, text, text, text) to service_role;

create or replace function public.notify_on_staff_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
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
      'Sosial İş: təsdiqlənməmiş qonaq mesajı (' || coalesce(nullif(new.sender_name, ''), 'Qonaq') || ')',
      new.subject,
      '/admin/inbox'
    );
    return new;
  end if;

  perform public.push_notification(
    new.recipient_id, 'message',
    'Sosial İş: ' || coalesce(nullif(new.sender_name, ''), 'Qonaq') || ' sizə mesaj göndərdi',
    new.subject,
    '/admin/inbox'
  );
  return new;
end;
$$;
revoke all on function public.notify_on_staff_message() from public;
