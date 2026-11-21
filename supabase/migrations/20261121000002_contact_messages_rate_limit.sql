alter table public.contact_messages
  add column if not exists client_key text;

create index if not exists contact_messages_client_key_idx
  on public.contact_messages (client_key, created_at desc) where client_key is not null;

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

create trigger contact_messages_before_insert_trg
  before insert on public.contact_messages
  for each row execute function public.contact_messages_before_insert();

drop policy if exists contact_messages_insert on public.contact_messages;
revoke insert on public.contact_messages from anon, authenticated;

create or replace function public.submit_contact_message(
  p_name text,
  p_email text,
  p_subject text,
  p_message text,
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

  perform set_config('app.guest_client_key', p_client_key, true);

  insert into public.contact_messages (name, email, subject, message)
  values (
    btrim(coalesce(p_name, '')),
    btrim(coalesce(p_email, '')),
    btrim(coalesce(p_subject, '')),
    btrim(coalesce(p_message, ''))
  )
  returning id into new_id;

  perform set_config('app.guest_client_key', '', true);
  return new_id;
end;
$$;
revoke all on function public.submit_contact_message(text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.submit_contact_message(text, text, text, text, text) to service_role;
