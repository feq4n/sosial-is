create or replace function public.super_admin_email()
returns text
language sql
stable
set search_path = ''
as $$ select nullif(btrim(coalesce(current_setting('app.super_admin_email', true), '')), '') $$;
