-- Serialize rate-limit buckets so concurrent requests cannot both pass COUNT(*) checks.
-- Advisory transaction locks are released automatically on commit/rollback.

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

  -- Serialize quota checks for this sender, and for guest recipient/IP buckets.
  perform pg_advisory_xact_lock(hashtextextended(lock_key, 0))
  from unnest(array[
    'staff-sender:' || new.sender_key,
    case when new.sender_id is null then 'staff-recipient:' || new.recipient_id::text else null end,
    case when new.sender_id is null then 'staff-client:' || new.client_key else null end
  ]) as keys(lock_key)
  where lock_key is not null
  order by lock_key;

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

create or replace function public.contact_messages_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.firebase_id is not null then
    return new;
  end if;

  new.client_key := nullif(btrim(coalesce(current_setting('app.guest_client_key', true), '')), '');
  if new.client_key is null then
    raise exception 'client-key-required' using errcode = '42501';
  end if;

  -- Global and per-IP counters are serialized for the duration of this transaction.
  perform pg_advisory_xact_lock(hashtextextended(lock_key, 0))
  from unnest(array['contact-global', 'contact-client:' || new.client_key]) as keys(lock_key)
  order by lock_key;
  if (select count(*) from public.contact_messages m
      where m.client_key = new.client_key and m.created_at > now() - interval '1 hour') >= 3 then
    raise exception 'message-rate-limit' using errcode = '54000';
  end if;
  if (select count(*) from public.contact_messages m
      where m.created_at > now() - interval '1 hour') >= 60 then
    raise exception 'message-rate-limit' using errcode = '54000';
  end if;
  return new;
end;
$$;

revoke all on function public.contact_messages_before_insert() from public;

-- Supporting indexes for the locked quota queries.
create index if not exists staff_messages_sender_key_created_idx
  on public.staff_messages (sender_key, created_at desc);
create index if not exists staff_messages_guest_recipient_created_idx
  on public.staff_messages (recipient_id, created_at desc)
  where sender_id is null;
create index if not exists contact_messages_created_at_idx
  on public.contact_messages (created_at desc);
