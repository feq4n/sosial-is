-- =====================================================================
-- Admin tərəfindən tam idarə olunan görünüş və sayt tənzimləmələri
--
--   site_config  : açar -> JSON (theme, texts, nav, home, features, branding, custom_css)
--   custom_pages : admin yaradan əlavə səhifələr (/p/<slug>), markdown məzmun
--   site-assets  : loqo / favicon şəkilləri üçün ictimai Storage bucket-i
--
--   * Oxu: hamı (rənglər və mətnlər ziyarətçilərə də lazımdır).
--   * Yazma: YALNIZ admin (RLS). Redaktor və tələbə yaza bilməz.
--   * Boş sətir = "standart". İlkin sətirlər "on conflict do nothing" ilə yazılır: təkrar işlətmək admin dəyişikliklərini əzmir.
--   * Dəyər həm də müştəri tərəfində normallaşdırılır (yalnız hex rənglər, icazəli şriftlər və s.); bura ikinci müdafiə xəttidir (ölçü + açar siyahısı).
-- Bu fayl 20261005000003_site_content.sql-dən SONRA işə salınır.
-- =====================================================================

create table public.site_config (
  key        text primary key,
  value      jsonb not null default '{}'::jsonb,
  updated_at timestamptz,
  constraint site_config_key_valid check (key in ('theme', 'texts', 'nav', 'home', 'features', 'branding', 'custom_css')),
  constraint site_config_size check (octet_length(value::text) <= 200000)
);

create trigger site_config_set_updated_at
  before update on public.site_config
  for each row execute function public.set_updated_at();

alter table public.site_config enable row level security;
revoke all on public.site_config from anon, authenticated;
grant select on public.site_config to anon, authenticated;
grant insert (key, value), update (value) on public.site_config to authenticated;

create policy site_config_select on public.site_config
  for select to anon, authenticated using (true);
create policy site_config_insert on public.site_config
  for insert to authenticated with check (public.is_admin());
create policy site_config_update on public.site_config
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
-- delete siyasəti yoxdur: "sıfırla" boş dəyər yazır.

insert into public.site_config (key, value) values
  ('theme', '{}'::jsonb), ('texts', '{}'::jsonb), ('nav', '{}'::jsonb), ('home', '{}'::jsonb),
  ('features', '{}'::jsonb), ('branding', '{}'::jsonb), ('custom_css', '{}'::jsonb)
on conflict (key) do nothing;

-- ---------------------------------------------------------------------
-- custom_pages: /p/<slug>
-- ---------------------------------------------------------------------
create table public.custom_pages (
  id         uuid primary key default gen_random_uuid(),
  slug       text not null unique
             check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 2 and 60),
  title      text not null check (char_length(btrim(title)) between 2 and 120),
  summary    text not null default '' check (char_length(summary) <= 300),
  body       text not null default '' check (char_length(body) <= 30000),
  sort_order integer not null default 0,
  active     boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz
);
create index custom_pages_sort_idx on public.custom_pages (sort_order, created_at);

create trigger custom_pages_set_updated_at
  before update on public.custom_pages
  for each row execute function public.set_updated_at();

alter table public.custom_pages enable row level security;
revoke all on public.custom_pages from anon, authenticated;
grant select on public.custom_pages to anon, authenticated;
grant insert (slug, title, summary, body, sort_order, active), update (slug, title, summary, body, sort_order, active), delete on public.custom_pages to authenticated;

create policy custom_pages_select on public.custom_pages
  for select to anon, authenticated using (active or public.is_admin());
create policy custom_pages_insert on public.custom_pages
  for insert to authenticated with check (public.is_admin());
create policy custom_pages_update on public.custom_pages
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy custom_pages_delete on public.custom_pages
  for delete to authenticated using (public.is_admin());

-- ---------------------------------------------------------------------
-- Storage: site-assets (ictimai oxu; yükləmə/dəyişmə/silmə yalnız admin). SVG qəsdən qadağandır (skript daşıya bilər).
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('site-assets', 'site-assets', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy site_assets_select on storage.objects
  for select to anon, authenticated using (bucket_id = 'site-assets');
create policy site_assets_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'site-assets' and public.is_admin()
              and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$');
create policy site_assets_update on storage.objects
  for update to authenticated
  using (bucket_id = 'site-assets' and public.is_admin())
  with check (bucket_id = 'site-assets' and public.is_admin()
              and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$');
create policy site_assets_delete on storage.objects
  for delete to authenticated using (bucket_id = 'site-assets' and public.is_admin());
