-- =====================================================================
-- Admin hərəkət jurnalı və önizləmə linkləri
--
--   1) admin_audit_log : məzmun əməliyyatlarının jurnalı (kim, nə vaxt, nəyi yaratdı/dəyişdi/sildi). Tətiklə avtomatik yazılır:
--      müştəri kodu jurnalı yaza və ya dəyişə BİLMƏZ. Oxu: yalnız admin. Son 5000 sətir qalır.
--      Giriş etməmiş kontekst (service_role, miqrasiya, skriptlər) jurnala düşmür: auth.uid() boşdur.
--   2) site_config_previews : saxlanmamış tənzimləmələri rəhbərliyə göstərmək üçün müvəqqəti (48 saat) önizləmə.
--      Yaratmaq/silmək: yalnız admin. Oxumaq: yalnız get_site_preview(id) ilə (id təxmin edilə bilməyən uuid-dir).
-- Bu fayl 20261129000002_site_customization_v2.sql-dən SONRA işə salınır.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Jurnal
-- ---------------------------------------------------------------------
create table public.admin_audit_log (
  id         bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  -- FK yoxdur: hesab silinsə də jurnal sətri qalır (müəllif “Naməlum” görünür); FK pozuntusu məzmun yazısını bloklamasın.
  actor_id   uuid default auth.uid(),
  action     text not null check (action in ('create', 'update', 'delete', 'role')),
  entity     text not null check (char_length(entity) between 1 and 40),
  entity_id  text,
  summary    text not null default '' check (char_length(summary) <= 200)
);
create index admin_audit_log_created_idx on public.admin_audit_log (created_at desc, id desc);

alter table public.admin_audit_log enable row level security;
revoke all on public.admin_audit_log from anon, authenticated;
grant select on public.admin_audit_log to authenticated;
create policy admin_audit_log_select on public.admin_audit_log
  for select to authenticated using (public.is_admin());
-- insert/update/delete siyasəti yoxdur: yazmaq yalnız aşağıdakı SECURITY DEFINER tətikləri ilə mümkündür.

create or replace function public.audit_row_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  r      jsonb;
  act    text;
  label  text := tg_argv[0];
  col    text := coalesce(tg_argv[1], 'title');
  id_col text := coalesce(tg_argv[2], 'id');
begin
  if auth.uid() is null then return null; end if;
  if tg_op = 'DELETE' then r := to_jsonb(old); act := 'delete';
  elsif tg_op = 'UPDATE' then r := to_jsonb(new); act := 'update';
  else r := to_jsonb(new); act := 'create';
  end if;
  insert into public.admin_audit_log (actor_id, action, entity, entity_id, summary)
  values (auth.uid(), act, label, r ->> id_col, left(coalesce(nullif(btrim(r ->> col), ''), r ->> id_col, ''), 200));
  return null;
end;
$$;
revoke all on function public.audit_row_change() from public, anon, authenticated;

create or replace function public.audit_role_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then return null; end if;
  insert into public.admin_audit_log (actor_id, action, entity, entity_id, summary)
  values (auth.uid(), 'role', 'İstifadəçi', new.id::text, left(new.email || ': ' || old.role || ' → ' || new.role, 200));
  return null;
end;
$$;
revoke all on function public.audit_role_change() from public, anon, authenticated;

create or replace function public.admin_audit_log_prune()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.admin_audit_log
  where id in (select id from public.admin_audit_log order by created_at desc, id desc offset 5000);
  return null;
end;
$$;
revoke all on function public.admin_audit_log_prune() from public, anon, authenticated;

create trigger admin_audit_log_prune_trg
  after insert on public.admin_audit_log
  for each statement execute function public.admin_audit_log_prune();

create trigger audit_announcements after insert or update or delete on public.announcements
  for each row execute function public.audit_row_change('Elan', 'title');
create trigger audit_materials after insert or update or delete on public.materials
  for each row execute function public.audit_row_change('Material', 'title');
create trigger audit_events after insert or update or delete on public.events
  for each row execute function public.audit_row_change('Tədbir', 'title');
create trigger audit_forms after insert or update or delete on public.forms
  for each row execute function public.audit_row_change('Form', 'title');
create trigger audit_specialties after insert or update or delete on public.specialties
  for each row execute function public.audit_row_change('İxtisas', 'name', 'code');
create trigger audit_team_members after insert or update or delete on public.team_members
  for each row execute function public.audit_row_change('Əməkdaş', 'full_name');
create trigger audit_custom_pages after insert or update or delete on public.custom_pages
  for each row execute function public.audit_row_change('Əlavə səhifə', 'title');
create trigger audit_profile_role after update of role on public.profiles
  for each row when (old.role is distinct from new.role) execute function public.audit_role_change();

-- ---------------------------------------------------------------------
-- 2) Önizləmə
-- ---------------------------------------------------------------------
create table public.site_config_previews (
  id         uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  expires_at timestamptz not null default now() + interval '48 hours',
  snapshot   jsonb not null check (octet_length(snapshot::text) <= 600000)
);
create index site_config_previews_expires_idx on public.site_config_previews (expires_at);

alter table public.site_config_previews enable row level security;
revoke all on public.site_config_previews from anon, authenticated;
grant select, delete on public.site_config_previews to authenticated;
grant insert (snapshot) on public.site_config_previews to authenticated;
create policy site_config_previews_select on public.site_config_previews
  for select to authenticated using (public.is_admin());
create policy site_config_previews_insert on public.site_config_previews
  for insert to authenticated with check (public.is_admin());
create policy site_config_previews_delete on public.site_config_previews
  for delete to authenticated using (public.is_admin());

-- Vaxtı keçmiş önizləmələr hər yeni yazıda silinir.
create or replace function public.site_config_previews_prune()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.site_config_previews where expires_at < now() - interval '1 day';
  return null;
end;
$$;
revoke all on function public.site_config_previews_prune() from public, anon, authenticated;
create trigger site_config_previews_prune_trg
  after insert on public.site_config_previews
  for each statement execute function public.site_config_previews_prune();

-- Ziyarətçi önizləməni yalnız id ilə və vaxtı bitməyibsə oxuya bilir; başqa heç nə açılmır.
create or replace function public.get_site_preview(p_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select snapshot from public.site_config_previews where id = p_id and expires_at > now();
$$;
revoke all on function public.get_site_preview(uuid) from public;
grant execute on function public.get_site_preview(uuid) to anon, authenticated;
