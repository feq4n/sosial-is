-- Kanal üzrə çatdırılma vəziyyəti: təkrar cəhd zamanı artıq uğurlu kanal (məs. e-poçt) yenidən işlədilmir.
alter table public.notifications
  add column if not exists push_done  boolean not null default false,
  add column if not exists email_done boolean not null default false;
