-- =====================================================================
-- 1) Realtime: dəyişikliklər brauzerə səhifə yenilənmədən çatsın
-- 2) Şöbə əməkdaşlarının tələbə mesajlarına cavabı (mesaj zənciri)
--
-- Mövcud migrasiyalara və RLS siyasətlərinə toxunulmur; yalnız əlavə edilir.
--
-- Realtime (postgres_changes) hər abunəçi üçün RLS-i tətbiq edir: istifadəçi yalnız
-- SELECT icazəsi olan sətirlərin dəyişikliyini alır (məs. qaralama elan göndərilmir).
-- =====================================================================

-- ---------------------------------------------------------------------
-- staff_message_replies
-- ---------------------------------------------------------------------
create table public.staff_message_replies (
  id          uuid primary key default gen_random_uuid(),
  message_id  uuid not null references public.staff_messages (id) on delete cascade,
  author_id   uuid not null default auth.uid() references auth.users (id) on delete cascade,
  author_name text not null default '',
  body        text not null check (char_length(body) between 1 and 3000),
  created_at  timestamptz not null default now(),
  read_at     timestamptz
);

create index staff_message_replies_message_idx on public.staff_message_replies (message_id, created_at);
create index staff_message_replies_unread_idx  on public.staff_message_replies (message_id) where read_at is null;

comment on table public.staff_message_replies is
  'staff_messages üçün cavablar (əməkdaş <-> tələbə). read_at yalnız qarşı tərəf mark_staff_replies_read() çağıranda təyin olunur.';

-- İştirakçı yoxlaması (RLS daxilində staff_messages-ə təkrar sorğu vermədən).
create or replace function public.is_staff_message_participant(p_message_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.staff_messages m
    where m.id = p_message_id
      and (m.sender_id = (select auth.uid()) or m.recipient_id = (select auth.uid()))
  )
$$;
revoke all on function public.is_staff_message_participant(uuid) from public;
grant execute on function public.is_staff_message_participant(uuid) to authenticated;

-- INSERT: serverdə təyin olunan sahələr + iştirakçı yoxlanışı + sürət limiti.
create or replace function public.staff_message_replies_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  m_sender    uuid;
  m_recipient uuid;
  a_name      text;
begin
  new.created_at := now();
  new.read_at := null;
  new.body := btrim(new.body);

  if new.author_id is null then
    raise exception 'login-required' using errcode = '42501';
  end if;

  select m.sender_id, m.recipient_id into m_sender, m_recipient
  from public.staff_messages m where m.id = new.message_id;
  if not found then
    raise exception 'invalid-message' using errcode = '23514';
  end if;

  -- Qonaq (hesabsız) göndərənə cavab vermək mümkün deyil: onun görəcəyi yer yoxdur.
  if m_sender is null then
    raise exception 'guest-no-reply' using errcode = '23514';
  end if;

  if new.author_id <> m_sender and new.author_id <> m_recipient then
    raise exception 'reply-not-allowed' using errcode = '42501';
  end if;

  -- Əməkdaş tərəfi hələ də admin/editor olmalıdır.
  if new.author_id = m_recipient and not exists (
    select 1 from public.profiles p where p.id = m_recipient and p.role in ('admin', 'editor')
  ) then
    raise exception 'reply-not-allowed' using errcode = '42501';
  end if;

  select btrim(p.first_name || ' ' || p.last_name) into a_name from public.profiles p where p.id = new.author_id;
  new.author_name := coalesce(nullif(a_name, ''), '');

  if (select count(*) from public.staff_message_replies r
      where r.author_id = new.author_id and r.created_at > now() - interval '1 hour') >= 30 then
    raise exception 'message-rate-limit' using errcode = '54000';
  end if;

  return new;
end;
$$;
revoke all on function public.staff_message_replies_before_insert() from public;

create trigger staff_message_replies_before_insert_trg
  before insert on public.staff_message_replies
  for each row execute function public.staff_message_replies_before_insert();

-- ---------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------
alter table public.staff_message_replies enable row level security;
revoke all on public.staff_message_replies from anon, authenticated;

grant select on public.staff_message_replies to authenticated;
grant insert (message_id, body) on public.staff_message_replies to authenticated;
grant delete on public.staff_message_replies to authenticated;
-- UPDATE icazəsi yoxdur: read_at yalnız mark_staff_replies_read() ilə dəyişir.

create policy staff_message_replies_select on public.staff_message_replies
  for select to authenticated
  using (public.is_staff_message_participant(message_id) or public.is_admin());

create policy staff_message_replies_insert on public.staff_message_replies
  for insert to authenticated
  with check (author_id = (select auth.uid()) and public.is_staff_message_participant(message_id));

-- Silmək yalnız admin üçündür (moderasiya).
create policy staff_message_replies_delete_admin on public.staff_message_replies
  for delete to authenticated
  using (public.is_admin());

-- ---------------------------------------------------------------------
-- RPC: cavabları oxundu işarələ / oxunmamış sayı
-- ---------------------------------------------------------------------
-- Yalnız qarşı tərəfin yazdığı cavablar işarələnir; öz cavabını oxundu etmək olmaz.
create or replace function public.mark_staff_replies_read(p_message_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  n integer;
begin
  if uid is null or not public.is_staff_message_participant(p_message_id) then
    return 0;
  end if;
  update public.staff_message_replies r
     set read_at = now()
   where r.message_id = p_message_id
     and r.read_at is null
     and r.author_id <> uid;
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke all on function public.mark_staff_replies_read(uuid) from public;
grant execute on function public.mark_staff_replies_read(uuid) to authenticated;

-- p_as_recipient = true  -> əməkdaşa göndərilən mesajlardakı oxunmamış tələbə cavabları
-- p_as_recipient = false -> tələbənin göndərdiyi mesajlardakı oxunmamış əməkdaş cavabları
create or replace function public.count_unread_staff_replies(p_as_recipient boolean)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer
  from public.staff_message_replies r
  join public.staff_messages m on m.id = r.message_id
  where r.read_at is null
    and r.author_id <> (select auth.uid())
    and case when p_as_recipient then m.recipient_id = (select auth.uid())
             else m.sender_id = (select auth.uid()) end
$$;
revoke all on function public.count_unread_staff_replies(boolean) from public;
grant execute on function public.count_unread_staff_replies(boolean) to authenticated;

-- ---------------------------------------------------------------------
-- Realtime publication (təkrar işə salmaq təhlükəsizdir)
-- ---------------------------------------------------------------------
do $$
declare
  t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['staff_messages', 'staff_message_replies', 'announcements', 'events', 'contact_messages']
    loop
      if not exists (
        select 1 from pg_publication_tables
        where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
      ) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
end $$;
