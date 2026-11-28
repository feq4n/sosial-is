-- RLS / rol / məhdudiyyət testləri (sadə SQL, pgTAP tələb etmir).
-- İşə salmaq: supabase/tests/run-local-pg.sh
\set ON_ERROR_STOP on
create schema if not exists t;
grant usage on schema t to public;

create or replace function t.as_user(u uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(u::text, ''), true);
  if u is null then set local role anon; else set local role authenticated; end if;
end $$;

create or replace function t.back() returns void language plpgsql as $$
begin reset role; perform set_config('request.jwt.claim.sub', '', true); end $$;

create or replace function t.ok(label text, cond boolean) returns void language plpgsql as $$
begin
  if cond is not true then raise exception 'FAIL: %', label; end if;
  raise notice 'PASS: %', label;
end $$;

-- sql icra olunur, gözlənilən SQLSTATE ilə uğursuz olmalıdır
create or replace function t.throws(label text, q text, expected text) returns void language plpgsql as $$
declare st text;
begin
  begin
    execute q;
  exception when others then
    get stacked diagnostics st = returned_sqlstate;
    if st <> expected then raise exception 'FAIL: % (gözlənilən %, alınan %)', label, expected, st; end if;
    raise notice 'PASS: %', label;
    return;
  end;
  raise exception 'FAIL: % (xəta gözlənilirdi, amma icra olundu)', label;
end $$;

-- sql neçə sətrə təsir etdi
create or replace function t.affected(q text) returns int language plpgsql as $$
declare n int;
begin execute q; get diagnostics n = row_count; return n; end $$;

create or replace function t.cnt(q text) returns int language plpgsql as $$
declare n int;
begin execute 'select count(*) from (' || q || ') s' into n; return n; end $$;

-- sql icra olunur, gözlənilən xəta MESAJI ilə uğursuz olmalıdır (submit_form sabit mesajlar qaytarır)
create or replace function t.throws_msg(label text, q text, expected text) returns void language plpgsql as $$
declare m text;
begin
  begin
    execute q;
  exception when others then
    get stacked diagnostics m = message_text;
    if m <> expected then raise exception 'FAIL: % (gözlənilən mesaj %, alınan %)', label, expected, m; end if;
    raise notice 'PASS: %', label;
    return;
  end;
  raise exception 'FAIL: % (xəta gözlənilirdi, amma icra olundu)', label;
end $$;

create or replace function t.as_service() returns void language plpgsql as $$
begin set local role service_role; end $$;

create or replace function t.guest_send(r uuid, subj text, msg text, nm text, grp text, ip text default 'default') returns uuid language plpgsql as $$
begin
  return public.send_guest_staff_message(r, subj, msg, nm, grp, 'ip:' || md5(ip));
end $$;

grant execute on all functions in schema t to public;

begin;


-- ---------- Qeydiyyat tətiyi (GoTrue auth.users-ə yazır)
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000a', 'a@test.az', '{"first_name":"Aysel","last_name":"Əliyeva","specialty":"Sİ","group":"Sİ26/01SB","student_id":"S-1"}'),
  ('00000000-0000-0000-0000-00000000000b', 'b@test.az', '{"first_name":"Bəhruz","last_name":"Quliyev"}'),
  ('00000000-0000-0000-0000-00000000000c', 'c@test.az', '{"first_name":"Cavid","last_name":"Həsənov","role":"admin"}'),
  ('00000000-0000-0000-0000-00000000000e', 'e@test.az', '{"first_name":"Elnur","last_name":"Rzayev"}');

select t.ok('user_metadata-dakı role=admin YOXLANMIR, profil student yaranır',
  (select role from public.profiles where email = 'c@test.az') = 'student');
select t.ok('metadata-dan ad/ixtisas/qrup götürülür; köhnə metadata-dakı student_id sakitcə nəzərə alınmır',
  (select first_name = 'Aysel' and specialty = 'Sİ' and group_name = 'Sİ26/01SB' and degree is null from public.profiles where email = 'a@test.az'));
select t.ok('profiles-də student_id və course sütunları artıq yoxdur (degree saxlanılıb)',
  (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name in ('student_id', 'course')) = 0
  and (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = 'degree') = 1);
select t.throws('qrup ixtisasa aid deyilsə qeydiyyat rədd edilir',
  $q$insert into auth.users (email, raw_user_meta_data) values ('p1@test.az', '{"first_name":"P","last_name":"P","specialty":"KŞATS","group":"Sİ26/01SB"}')$q$, 'P0001');
select t.throws('mövcud olmayan qrup ilə qeydiyyat rədd edilir',
  $q$insert into auth.users (email, raw_user_meta_data) values ('p2@test.az', '{"first_name":"P","last_name":"P","specialty":"Sİ","group":"uydurma"}')$q$, 'P0001');
select t.throws('yalnız ixtisas verilib, qrup yoxdur: qeydiyyat rədd edilir',
  $q$insert into auth.users (email, raw_user_meta_data) values ('p3@test.az', '{"first_name":"P","last_name":"P","specialty":"Sİ"}')$q$, 'P0001');
select t.throws('boş ad ilə qeydiyyat rədd edilir',
  $q$insert into auth.users (email, raw_user_meta_data) values ('x@test.az', '{"first_name":"","last_name":"X"}')$q$, '23514');
select t.throws('eyni e-poçt (böyük/kiçik hərf fərqi ilə) ikinci profil yarada bilmir',
  $q$insert into auth.users (email, raw_user_meta_data) values ('A@TEST.AZ', '{"first_name":"Z","last_name":"Z"}')$q$, '23505');

-- İlk admin / redaktor: SQL redaktorundan (müştəri rolu olmayan) təyin edilir
update public.profiles set role = 'admin'  where email = 'c@test.az';
update public.profiles set role = 'editor' where email = 'e@test.az';
select t.ok('SQL redaktorundan rol təyini işləyir',
  (select count(*) from public.profiles where role in ('admin','editor')) = 2);

-- ---------- Nümunə məzmun
insert into public.announcements (id, title, body, published) values
  ('10000000-0000-0000-0000-000000000001', 'Dərc olunmuş elan', 'mətn', true),
  ('10000000-0000-0000-0000-000000000002', 'Qaralama elan', 'mətn', false);
insert into public.materials (id, title, subject, url) values
  ('20000000-0000-0000-0000-000000000001', 'Material 1', 'Fənn', 'https://example.com/m1');
insert into public.events (id, title, location, starts_at, registration_open) values
  ('30000000-0000-0000-0000-000000000001', 'Açıq tədbir', 'Zal 1', now() + interval '2 days', true),
  ('30000000-0000-0000-0000-000000000002', 'Bağlı tədbir', 'Zal 2', now() + interval '3 days', false);
insert into public.schedule_entries (day, start_time, end_time, subject) values (1, '09:00', '10:30', 'Sosial iş');

-- ---------- anon (giriş etməmiş)
select t.as_user(null);
select t.ok('anon yalnız dərc olunmuş elanı görür', t.cnt('select 1 from public.announcements') = 1);
select t.ok('anon materialları, tədbirləri, cədvəli oxuya bilir',
  t.cnt('select 1 from public.materials') = 1 and t.cnt('select 1 from public.events') = 2 and t.cnt('select 1 from public.schedule_entries') = 1);
select t.throws('anon profilləri oxuya bilmir', 'select * from public.profiles', '42501');
select t.throws('anon elan yarada bilmir', $q$insert into public.announcements (title, body) values ('Hack', 'x')$q$, '42501');
select t.throws('anon material silə bilmir', 'delete from public.materials', '42501');
select t.throws('anon qeydiyyat yarada bilmir',
  $q$insert into public.event_registrations (event_id, user_id, name, email) values ('30000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000a','x','x@x.az')$q$, '42501');
select t.throws('anon əlaqə mesajını cədvələ birbaşa yaza bilmir (insert grant-ı ləğv edilib)',
  $q$insert into public.contact_messages (name, email, subject, message) values ('Qonaq', 'q@test.az', 'Mövzu', 'Bu bir sınaq mesajıdır.')$q$, '42501');
select t.throws('anon submit_contact_message RPC-sini birbaşa çağıra bilmir',
  $q$select public.submit_contact_message('Qonaq', 'q@test.az', 'Mövzu', 'Bu bir sınaq mesajıdır.', 'ip:00000000000000000000000000000000')$q$, '42501');
select t.throws('anon mesajın statusunu özü təyin edə bilmir',
  $q$insert into public.contact_messages (name, email, subject, message, status) values ('Q2', 'q@test.az', 'Mövzu', 'Bu bir sınaq mesajıdır.', 'read')$q$, '42501');
select t.throws('anon mesajları oxuya bilmir', 'select * from public.contact_messages', '42501');
select t.back();
select t.as_service();
select public.submit_contact_message('  Qonaq ', ' q@test.az ', ' Mövzu ', ' Bu bir sınaq mesajıdır. ', 'ip:' || md5('contact-a'));
select t.throws('pis e-poçtlu mesaj rədd edilir',
  $q$select public.submit_contact_message('Qonaq', 'yanlis', 'Mövzu', 'Bu bir sınaq mesajıdır.', 'ip:' || md5('contact-b'))$q$, '23514');
select t.throws_msg('client_key olmadan əlaqə mesajı qəbul edilmir',
  $q$select public.submit_contact_message('Qonaq', 'q@test.az', 'Mövzu', 'Bu bir sınaq mesajıdır.', 'ad-soyad')$q$, 'client-key-required');
select public.submit_contact_message('Qonaq', 'q@test.az', 'Mövzu 2', 'Bu bir sınaq mesajıdır.', 'ip:' || md5('contact-a'));
select public.submit_contact_message('Qonaq', 'q@test.az', 'Mövzu 3', 'Bu bir sınaq mesajıdır.', 'ip:' || md5('contact-a'));
select t.throws_msg('eyni IP saatda 3-dən çox əlaqə mesajı göndərə bilmir',
  $q$select public.submit_contact_message('Başqa Ad', 'x@test.az', 'Mövzu 4', 'Bu bir sınaq mesajıdır.', 'ip:' || md5('contact-a'))$q$, 'message-rate-limit');
select public.submit_contact_message('Digər', 'd@test.az', 'Mövzu', 'Başqa IP-dən mesaj burada.', 'ip:' || md5('contact-c'));
select t.back();

select t.back();
select t.ok('əlaqə mesajı yalnız uğurlu cəhdlərdə yazılır, boşluqlar kəsilir, client_key saxlanır',
  (select count(*) from public.contact_messages where client_key is not null) = 4
  and exists (select 1 from public.contact_messages where name = 'Qonaq' and email = 'q@test.az' and subject = 'Mövzu' and status = 'new'));
delete from public.contact_messages where subject in ('Mövzu 2', 'Mövzu 3') or name = 'Digər';

-- ---------- Tələbə A
select t.as_user('00000000-0000-0000-0000-00000000000a');
select t.ok('tələbə yalnız öz profilini görür', t.cnt('select 1 from public.profiles') = 1);
select t.ok('tələbə qaralama elanı görmür', t.cnt('select 1 from public.announcements') = 1);
select t.ok('tələbə öz adını dəyişə bilir',
  t.affected($q$update public.profiles set first_name = 'Aysel2' where id = '00000000-0000-0000-0000-00000000000a'$q$) = 1);
select t.ok('tələbə ixtisas və qrupunu düzgün cütlə dəyişə bilir',
  t.affected($q$update public.profiles set specialty = 'KŞATS', group_name = 'KŞATS25/01SB' where id = '00000000-0000-0000-0000-00000000000a'$q$) = 1);
select t.throws('tələbə qrupu başqa ixtisasa aid cütlə təyin edə bilmir',
  $q$update public.profiles set specialty = 'Sİ', group_name = 'KŞATS25/01SB' where id = '00000000-0000-0000-0000-00000000000a'$q$, 'P0001');
select t.throws('tələbə mövcud olmayan qrup təyin edə bilmir',
  $q$update public.profiles set specialty = 'Sİ', group_name = 'uydurma' where id = '00000000-0000-0000-0000-00000000000a'$q$, 'P0001');
select t.throws('tələbə yalnız ixtisası (qrupsuz) saxlaya bilmir',
  $q$update public.profiles set group_name = null where id = '00000000-0000-0000-0000-00000000000a'$q$, '23514');
select t.throws('tələbə köhnə degree sütununu dəyişə bilmir (sütun icazəsi)',
  $q$update public.profiles set degree = 'magistr' where id = '00000000-0000-0000-0000-00000000000a'$q$, '42501');
select t.throws('tələbə öz rolunu admin edə bilmir',
  $q$update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-00000000000a'$q$, '42501');
select t.throws('tələbə e-poçtunu profildə dəyişə bilmir',
  $q$update public.profiles set email = 'yeni@test.az' where id = '00000000-0000-0000-0000-00000000000a'$q$, '42501');
select t.ok('tələbə başqasının profilini dəyişə bilmir (0 sətir)',
  t.affected($q$update public.profiles set first_name = 'Hack' where id = '00000000-0000-0000-0000-00000000000b'$q$) = 0);
select t.throws('tələbə elan yarada bilmir', $q$insert into public.announcements (title, body, published) values ('Saxta', 'x', true)$q$, '42501');
select t.ok('tələbə elanı silə bilmir (0 sətir)', t.affected('delete from public.announcements') = 0);
select t.ok('tələbə mesajları görmür', t.cnt('select 1 from public.contact_messages') = 0);

-- tədbir qeydiyyatı
insert into public.event_registrations (event_id, user_id, name, email)
  values ('30000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', 'Aysel Əliyeva', 'a@test.az');
select t.ok('tələbə açıq tədbirə qeydiyyatdan keçir', true);
select t.throws('qeydiyyatı bağlı tədbirə yazmaq olmur',
  $q$insert into public.event_registrations (event_id, user_id, name, email) values ('30000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-00000000000a','x','a@test.az')$q$, '42501');
select t.throws('başqasının adından qeydiyyat olmur',
  $q$insert into public.event_registrations (event_id, user_id, name, email) values ('30000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000b','x','b@test.az')$q$, '42501');
select t.throws('təkrar qeydiyyat olmur',
  $q$insert into public.event_registrations (event_id, user_id, name, email) values ('30000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000a','x','a@test.az')$q$, '23505');

-- şəxsi məlumatlar
insert into public.saved_materials (user_id, material_id) values ('00000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-000000000001');
insert into public.personal_notes (user_id, text, day) values ('00000000-0000-0000-0000-00000000000a', 'Kitabxanaya get', 3);
insert into public.notification_reads (user_id, key) values ('00000000-0000-0000-0000-00000000000a', 'a-1');
select t.ok('tələbə öz şəxsi məlumatlarını yaza bilir', t.cnt('select 1 from public.personal_notes') = 1);
-- supabase-js upsert(..., { ignoreDuplicates: true }) = INSERT ... ON CONFLICT DO NOTHING (yalnız INSERT icazəsi ilə işləməlidir)
insert into public.saved_materials (user_id, material_id) values ('00000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-000000000001') on conflict (user_id, material_id) do nothing;
insert into public.notification_reads (user_id, key) values ('00000000-0000-0000-0000-00000000000a', 'a-1') on conflict (user_id, key) do nothing;
insert into public.event_registrations (event_id, user_id, name, email) values ('30000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', 'Aysel Əliyeva', 'a@test.az') on conflict (event_id, user_id) do nothing;
select t.ok('təkrar saxla / oxunmuş işarələ / qeydiyyat (ON CONFLICT DO NOTHING) xəta vermir və dublikat yaratmır',
  t.cnt('select 1 from public.saved_materials') = 1 and t.cnt('select 1 from public.notification_reads') = 1 and t.cnt('select 1 from public.event_registrations') = 1);
select t.throws('ON CONFLICT ilə başqası adından yazmaq yenə olmur',
  $q$insert into public.saved_materials (user_id, material_id) values ('00000000-0000-0000-0000-00000000000b', '20000000-0000-0000-0000-000000000001') on conflict (user_id, material_id) do nothing$q$, '42501');
select t.throws('tələbə başqası üçün qeyd yarada bilmir',
  $q$insert into public.personal_notes (user_id, text, day) values ('00000000-0000-0000-0000-00000000000b', 'x', 1)$q$, '42501');
select t.throws('qeyd günü 1-7 aralığında olmalıdır',
  $q$insert into public.personal_notes (user_id, text, day) values ('00000000-0000-0000-0000-00000000000a', 'x', 9)$q$, '23514');
select t.throws('boş qeyd rədd edilir',
  $q$insert into public.personal_notes (user_id, text, day) values ('00000000-0000-0000-0000-00000000000a', '', 1)$q$, '23514');
select t.back();

-- ---------- Tələbə B (A-nın məlumatlarını görməməlidir)
select t.as_user('00000000-0000-0000-0000-00000000000b');
select t.ok('B A-nın qeydlərini görmür', t.cnt('select 1 from public.personal_notes') = 0);
select t.ok('B A-nın saxlanılmışlarını görmür', t.cnt('select 1 from public.saved_materials') = 0);
select t.ok('B A-nın oxunma vəziyyətini görmür', t.cnt('select 1 from public.notification_reads') = 0);
select t.ok('B A-nın tədbir qeydiyyatını görmür', t.cnt('select 1 from public.event_registrations') = 0);
select t.ok('B A-nın qeydiyyatını silə bilmir (0 sətir)', t.affected('delete from public.event_registrations') = 0);
select t.back();

-- ---------- Redaktor E
select t.as_user('00000000-0000-0000-0000-00000000000e');
select t.ok('redaktor qaralamaları görür', t.cnt('select 1 from public.announcements') = 2);
insert into public.announcements (title, body, published) values ('Redaktor elanı', 'mətn', true);
select t.ok('redaktor elan yarada bilir', t.cnt('select 1 from public.announcements') = 3);
select t.ok('redaktor elanı redaktə edir',
  t.affected($q$update public.announcements set important = true where title = 'Redaktor elanı'$q$) = 1);
select t.ok('redaktor elanı silir', t.affected($q$delete from public.announcements where title = 'Redaktor elanı'$q$) = 1);
select t.ok('redaktor tədbir qeydiyyatlarını görür', t.cnt('select 1 from public.event_registrations') = 1);
select t.ok('redaktor yalnız öz profilini görür', t.cnt('select 1 from public.profiles') = 1);
select t.ok('redaktor başqasına rol verə bilmir (profili görmür, 0 sətir)',
  t.affected($q$update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-00000000000a'$q$) = 0);
select t.throws('redaktor öz rolunu admin edə bilmir',
  $q$update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-00000000000e'$q$, '42501');
select t.ok('redaktor mesajları oxuya bilmir', t.cnt('select 1 from public.contact_messages') = 0);
select t.back();

-- ---------- Admin C
select t.as_user('00000000-0000-0000-0000-00000000000c');
select t.ok('admin bütün profilləri görür', t.cnt('select 1 from public.profiles') = 4);
select t.ok('admin başqasına rol verir',
  t.affected($q$update public.profiles set role = 'editor' where id = '00000000-0000-0000-0000-00000000000b'$q$) = 1);
select t.throws('admin öz rolunu dəyişə bilmir',
  $q$update public.profiles set role = 'student' where id = '00000000-0000-0000-0000-00000000000c'$q$, '42501');
select t.ok('admin öz rolunu dəyişərkən 0 sətir (siyasət) və ya xəta; rol dəyişməyib', (select role from public.profiles where id = '00000000-0000-0000-0000-00000000000c') = 'admin');
select t.throws('admin başqasının adını dəyişə bilmir (yalnız rol)',
  $q$update public.profiles set first_name = 'Hack' where id = '00000000-0000-0000-0000-00000000000a'$q$, '42501');
select t.ok('admin əlaqə mesajlarını oxuyur', t.cnt('select 1 from public.contact_messages') = 1);
select t.ok('admin mesajı oxunmuş edir',
  t.affected($q$update public.contact_messages set status = 'read'$q$) = 1);
select t.throws('admin mesajın mətnini dəyişə bilmir (sütun icazəsi)',
  $q$update public.contact_messages set message = 'dəyişdi dəyişdi dəyişdi'$q$, '42501');
select t.ok('admin mesajı silir', t.affected('delete from public.contact_messages') = 1);
select t.back();

-- ---------- Məhdudiyyətlər (service_role / SQL redaktoru)
select t.throws('http:// material keçidi rədd edilir',
  $q$insert into public.materials (title, subject, url) values ('Material', 'Fənn', 'http://example.com/x')$q$, '23514');
select t.throws('çox qısa elan başlığı rədd edilir',
  $q$insert into public.announcements (title, body) values ('ab', 'x')$q$, '23514');
select t.throws('yanlış kateqoriya rədd edilir',
  $q$insert into public.announcements (title, body, category) values ('Başlıq', 'x', 'yoxdur')$q$, '23514');
select t.throws('cədvəldə yanlış vaxt formatı rədd edilir',
  $q$insert into public.schedule_entries (day, start_time, end_time, subject) values (1, '9am', '10:00', 'Fənn')$q$, '23514');
select t.throws('cədvəldə gün 8 ola bilmir',
  $q$insert into public.schedule_entries (day, start_time, end_time, subject) values (8, '09:00', '10:00', 'Fənn')$q$, '23514');
select t.throws('firebase_id təkrarı rədd edilir',
  $q$insert into public.materials (firebase_id, title, subject, url) values ('fb1','Material A','Fənn','https://e.com/1'), ('fb1','Material B','Fənn','https://e.com/2')$q$, '23505');

-- ---------- Qrup siyahısı yenilənəndə (seed ilə) : köhnə qrup silinmir, aktiv olmur
select t.throws('service_role belə cüt FK ilə qorunur (trigger olmadan da)',
  $q$update public.profiles set specialty = 'Sİ', group_name = 'KŞATS25/01SB' where email = 'a@test.az'$q$, '23503');
update public.groups set active = false where code = 'Sİ25/01SB';
select t.as_user('00000000-0000-0000-0000-00000000000b');
select t.throws('qeyri-aktiv (köhnə) qrupa keçmək olmur',
  $q$update public.profiles set specialty = 'Sİ', group_name = 'Sİ25/01SB' where id = '00000000-0000-0000-0000-00000000000b'$q$, 'P0001');
select t.back();
select t.throws('qeyri-aktiv qrupla yeni qeydiyyat rədd edilir',
  $q$insert into auth.users (email, raw_user_meta_data) values ('p4@test.az', '{"first_name":"P","last_name":"P","specialty":"Sİ","group":"Sİ25/01SB"}')$q$, 'P0001');
select t.ok('groups cədvəli anon üçün oxunaqlıdır, yazıla bilməz',
  (select count(*) from public.groups) = 29);
select t.as_user(null);
select t.ok('anon qrup siyahısını oxuya bilir', t.cnt('select 1 from public.groups') = 29);
select t.throws('anon qrup əlavə edə bilmir', $q$insert into public.groups (code, specialty) values ('X1', 'Sİ')$q$, '42501');
select t.back();
select t.as_user('00000000-0000-0000-0000-00000000000c');
select t.throws('admin də groups cədvəlinə müştəri kimi yaza bilmir', $q$update public.groups set active = true$q$, '42501');
select t.back();

-- ---------- İxtisaslar (specialties)
select t.ok('3 ixtisas və düzgün kodlar seed olunub',
  (select string_agg(program_code, ',' order by sort_order) from public.specialties) = '040713,040533,040532');
select t.ok('hər qrup mövcud ixtisasa bağlıdır (12/6/11)',
  (select count(*) from public.groups g join public.specialties s on s.code = g.specialty where g.specialty = 'Sİ') = 12
  and (select count(*) from public.groups where specialty = 'KŞATS') = 6
  and (select count(*) from public.groups where specialty = 'KŞŞİ') = 11);
select t.throws('mövcud olmayan ixtisasa qrup əlavə etmək olmur (FK)',
  $q$insert into public.groups (code, specialty) values ('YOX25/01SB', 'YOX')$q$, '23503');
select t.throws('qəbul balı rəqəm olmalıdır',
  $q$update public.specialties set score_general_state = 'abc' where code = 'KŞŞİ'$q$, '23514');
select t.as_user(null);
select t.ok('anon aktiv ixtisasları oxuya bilir', t.cnt('select 1 from public.specialties') = 3);
select t.throws('anon ixtisası dəyişə bilmir', $q$update public.specialties set description = 'Hack'$q$, '42501');
select t.throws('anon ixtisas əlavə edə bilmir', $q$insert into public.specialties (code, name, full_name) values ('X', 'X', 'X')$q$, '42501');
select t.back();
select t.as_user('00000000-0000-0000-0000-00000000000b');
select t.ok('tələbə ixtisası dəyişə bilmir (RLS: 0 sətir)',
  t.affected($q$update public.specialties set description = 'Hack'$q$) = 0);
select t.throws('tələbə ixtisası silə bilmir', 'delete from public.specialties', '42501');
select t.back();
select t.as_user('00000000-0000-0000-0000-00000000000e');
select t.ok('redaktor ixtisası dəyişə bilmir (yalnız admin)',
  t.affected($q$update public.specialties set description = 'Hack'$q$) = 0);
select t.back();
select t.as_user('00000000-0000-0000-0000-00000000000c');
select t.ok('admin ixtisasın təsvirini və aktivliyini dəyişə bilir',
  t.affected($q$update public.specialties set description = 'Yeni təsvir', active = false where code = 'KŞŞİ'$q$) = 1);
select t.throws('admin ixtisas açarını dəyişə bilmir (sütun icazəsi)',
  $q$update public.specialties set code = 'YENI' where code = 'KŞŞİ'$q$, '42501');
select t.throws('admin ixtisası silə bilmir', 'delete from public.specialties', '42501');
select t.ok('admin qeyri-aktiv ixtisası da görür', t.cnt('select 1 from public.specialties') = 3);
select t.back();
select t.as_user(null);
select t.ok('anon qeyri-aktiv ixtisasları görmür', t.cnt('select 1 from public.specialties') = 2);
select t.back();
select t.ok('updated_at yenilənib', (select updated_at is not null from public.specialties where code = 'KŞŞİ'));
update public.specialties set active = true where code = 'KŞŞİ';

-- ---------- Super Admin (feqangerayli@gmail.com)
select t.ok('app.super_admin_email təyin edilməyibsə super_admin_email() null qaytarır', public.super_admin_email() is null);
select set_config('app.super_admin_email', '  feqangerayli@gmail.com ', true);
select t.ok('super_admin_email() DB parametrindən oxunur və kəsilir', public.super_admin_email() = 'feqangerayli@gmail.com');
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000f0', 'Feqangerayli@Gmail.com', '{"first_name":"Feqan","last_name":"Gəraylı","role":"admin"}');
select t.ok('bootstrap: e-poçt təsdiqlənməyibsə yüksəltmir', public.bootstrap_super_admin() = 'unconfirmed');
select t.ok('bootstrap hələ heç kimi Super Admin etməyib', (select count(*) from public.profiles where is_super_admin) = 0);
update auth.users set email_confirmed_at = now() where id = '00000000-0000-0000-0000-0000000000f0';
select t.ok('bootstrap təsdiqlənmiş hesabı (UID ilə) Super Admin edir', public.bootstrap_super_admin() = 'promoted');
select t.ok('Super Admin: rol admin, bayraq true', (select role = 'admin' and is_super_admin from public.profiles where id = '00000000-0000-0000-0000-0000000000f0'));
select t.ok('bootstrap təkrar işləyəndə heç nə etmir (idempotent)', public.bootstrap_super_admin() = 'exists');
select t.throws('SQL/service_role: Super Admin-in rolunu dəyişmək olmur',
  $q$update public.profiles set role = 'student' where is_super_admin$q$, '42501');
select t.throws('SQL/service_role: Super Admin bayrağını götürmək olmur',
  $q$update public.profiles set is_super_admin = false where is_super_admin$q$, '42501');
select t.throws('SQL/service_role: Super Admin profilini silmək olmur',
  $q$delete from public.profiles where is_super_admin$q$, '42501');
select t.throws('Super Admin hesabını (auth.users) silmək olmur (cascade bloklanır)',
  $q$delete from auth.users where id = '00000000-0000-0000-0000-0000000000f0'$q$, '42501');
select t.throws('Super Admin hesabını ban etmək (deaktiv) olmur',
  $q$update auth.users set banned_until = now() + interval '10 years' where id = '00000000-0000-0000-0000-0000000000f0'$q$, '42501');
select t.throws('Super Admin hesabını yumşaq silmək olmur',
  $q$update auth.users set deleted_at = now() where id = '00000000-0000-0000-0000-0000000000f0'$q$, '42501');
select t.throws('başqa istifadəçiyə Super Admin bayrağı yazmaq olmur',
  $q$update public.profiles set is_super_admin = true where email = 'e@test.az'$q$, '42501');
select t.throws('ikinci Super Admin yaratmaq olmur (insert)',
  $q$insert into public.profiles (id, email, first_name, last_name, is_super_admin) values (gen_random_uuid(), 'x2@test.az', 'X', 'X', true)$q$, '42501');

select t.as_user('00000000-0000-0000-0000-00000000000c');
select t.ok('admin Super Admin-in rolunu dəyişə bilmir (RLS: 0 sətir)',
  t.affected($q$update public.profiles set role = 'student' where id = '00000000-0000-0000-0000-0000000000f0'$q$) = 0);
select t.throws('admin Super Admin bayrağını dəyişə bilmir (sütun icazəsi)',
  $q$update public.profiles set is_super_admin = true where id = '00000000-0000-0000-0000-00000000000c'$q$, '42501');
select t.throws('admin profil silə bilmir', $q$delete from public.profiles where id = '00000000-0000-0000-0000-0000000000f0'$q$, '42501');
select t.ok('admin Super Admin-i görür, rol dəyişməyib',
  (select role = 'admin' and is_super_admin from public.profiles where id = '00000000-0000-0000-0000-0000000000f0'));
select t.back();

select t.as_user('00000000-0000-0000-0000-0000000000f0');
select t.throws('Super Admin öz rolunu da azalda bilmir',
  $q$update public.profiles set role = 'student' where id = '00000000-0000-0000-0000-0000000000f0'$q$, '42501');
select t.ok('Super Admin başqasının rolunu dəyişə bilir',
  t.affected($q$update public.profiles set role = 'student' where id = '00000000-0000-0000-0000-00000000000e'$q$) = 1);
select t.back();
update public.profiles set role = 'editor' where id = '00000000-0000-0000-0000-00000000000e';

select set_config('app.allow_super_admin_changes', 'on', true);
update public.profiles set role = 'admin' where is_super_admin;
select set_config('app.allow_super_admin_changes', 'off', true);
select t.ok('saxlama rejimi yalnız SQL sessiyasında işləyir və söndürüləndə qoruma qayıdır',
  t.affected($q$update public.profiles set first_name = 'Feqan' where is_super_admin$q$) = 1);
select t.throws('qoruma saxlama rejimindən sonra yenidən aktivdir',
  $q$update public.profiles set role = 'student' where is_super_admin$q$, '42501');

-- ---------- Sayt məzmunu (site_settings, faq_items, footer_links, team_members)
select t.as_user(null);
select t.ok('anon sayt parametrlərini oxuyur', t.cnt('select 1 from public.site_settings') = 9);
select t.ok('anon aktiv FAQ və footer keçidlərini oxuyur', t.cnt('select 1 from public.faq_items') = 11 and t.cnt('select 1 from public.footer_links') = 7);
select t.throws('anon FAQ əlavə edə bilmir', $q$insert into public.faq_items (question, answer) values ('Sual?', 'Cavab')$q$, '42501');
select t.throws('anon parametr dəyişə bilmir', $q$update public.site_settings set value = 'Hack' where key = 'site_name'$q$, '42501');
select t.back();

select t.as_user('00000000-0000-0000-0000-00000000000a');
select t.throws('tələbə FAQ əlavə edə bilmir', $q$insert into public.faq_items (question, answer) values ('Sual?', 'Cavab')$q$, '42501');
select t.ok('tələbə sayt parametrini dəyişə bilmir (0 sətir)', t.affected($q$update public.site_settings set value = 'Hack' where key = 'site_name'$q$) = 0);
select t.throws('tələbə komanda üzvü əlavə edə bilmir', $q$insert into public.team_members (full_name, job_title) values ('Ad Soyad', 'Vəzifə')$q$, '42501');
select t.back();

select t.as_user('00000000-0000-0000-0000-00000000000e');
select t.throws('redaktor FAQ əlavə edə bilmir (yalnız admin)', $q$insert into public.faq_items (question, answer) values ('Sual?', 'Cavab')$q$, '42501');
select t.ok('redaktor footer keçidini dəyişə bilmir (0 sətir)', t.affected($q$update public.footer_links set label = 'Hack'$q$) = 0);
select t.back();

select t.as_user('00000000-0000-0000-0000-00000000000c');
insert into public.faq_items (question, answer, sort_order, active) values ('Yeni sual?', 'Yeni cavab', 99, false);
select t.ok('admin FAQ əlavə edir və qeyri-aktivi görür', t.cnt('select 1 from public.faq_items') = 12);
select t.ok('admin FAQ-nı redaktə və sil', t.affected($q$update public.faq_items set answer = 'Dəyişdi' where question = 'Yeni sual?'$q$) = 1
  and t.affected($q$delete from public.faq_items where question = 'Yeni sual?'$q$) = 1);
select t.ok('admin sayt adını dəyişir', t.affected($q$update public.site_settings set value = 'Sosial İş+' where key = 'site_name'$q$) = 1);
select t.throws('PostgREST upsert forması (ON CONFLICT DO UPDATE SET key=...) sütun icazəsi səbəbilə rədd edilir: frontend upsert işlətməməlidir',
  $q$insert into public.site_settings (key, value) values ('site_name', 'X') on conflict (key) do update set key = excluded.key, value = excluded.value$q$, '42501');
select t.ok('update (yalnız value) admin üçün işləyir', t.affected($q$update public.site_settings set value = 'Sosial İş' where key = 'site_name'$q$) = 1);
select t.ok('mövcud olmayan açar üçün update 0 sətir qaytarır (insert yoluna keçid üçün)', t.affected($q$update public.site_settings set value = 'x' where key = 'contact_phone_nope'$q$) = 0);
select t.throws('boş sayt adı rədd edilir', $q$update public.site_settings set value = '  ' where key = 'site_name'$q$, '23514');
select t.throws('naməlum parametr açarı rədd edilir', $q$insert into public.site_settings (key, value) values ('evil_key', 'x')$q$, '23514');
select t.throws('düzgün olmayan əlaqə e-poçtu rədd edilir', $q$update public.site_settings set value = 'abc' where key = 'contact_email'$q$, '23514');
select t.throws('parametri silmək olmur', $q$delete from public.site_settings where key = 'site_name'$q$, '42501');
select t.throws('footer keçidi: // ilə başlayan xarici ünvan rədd edilir', $q$insert into public.footer_links (label, url) values ('Pis', '//evil.com')$q$, '23514');
select t.throws('footer keçidi: javascript: rədd edilir', $q$insert into public.footer_links (label, url) values ('Pis', 'javascript:alert(1)')$q$, '23514');
select t.throws('footer keçidi: http:// rədd edilir', $q$insert into public.footer_links (label, url) values ('Pis', 'http://example.com')$q$, '23514');
insert into public.footer_links (label, url, sort_order) values ('Rəsmi sayt', 'https://adpk.edu.az', 20);
select t.ok('footer: https:// keçidi qəbul edilir', t.cnt('select 1 from public.footer_links') = 8);
select t.throws('komanda: yüklənməmiş şəkil yolu rədd edilir',
  $q$insert into public.team_members (full_name, job_title, photo_path) values ('Ad Soyad', 'Vəzifə', '40000000-0000-0000-0000-0000000000aa.jpg')$q$, '23514');
select t.throws('komanda: javascript: şəxsi sayt linki rədd edilir',
  $q$insert into public.team_members (full_name, job_title, website_url) values ('Ad Soyad', 'Vəzifə', 'javascript:alert(1)')$q$, '23514');
insert into storage.objects (bucket_id, name, metadata) values ('team-photos', '40000000-0000-0000-0000-0000000000aa.jpg', '{"size":1000,"mimetype":"image/jpeg"}');
select t.ok('admin team-photos bucket-ə düzgün adla yükləyir', true);
select t.throws('admin team-photos-a pis adla (path traversal) yükləyə bilmir',
  $q$insert into storage.objects (bucket_id, name, metadata) values ('team-photos', '../x.jpg', '{"size":1,"mimetype":"image/jpeg"}')$q$, '42501');
select t.throws('admin team-photos-a icazəsiz uzantı (.svg) yükləyə bilmir',
  $q$insert into storage.objects (bucket_id, name, metadata) values ('team-photos', '40000000-0000-0000-0000-0000000000ab.svg', '{"size":1,"mimetype":"image/svg+xml"}')$q$, '42501');
insert into public.team_members (full_name, job_title, bio, photo_path, website_url, sort_order)
  values ('Feqan Gəraylı', 'Developer', 'Qısa bio', '40000000-0000-0000-0000-0000000000aa.jpg', 'https://feqan.dev', 1);
select t.ok('admin komanda üzvü əlavə edir (şəkil və sayt linki ilə)', t.cnt('select 1 from public.team_members') = 1);
select t.back();

select t.as_user('00000000-0000-0000-0000-00000000000a');
select t.throws('tələbə team-photos-a şəkil yükləyə bilmir',
  $q$insert into storage.objects (bucket_id, name, metadata) values ('team-photos', '40000000-0000-0000-0000-0000000000ac.jpg', '{"size":1,"mimetype":"image/jpeg"}')$q$, '42501');
select t.ok('tələbə komanda üzvlərini oxuyur', t.cnt('select 1 from public.team_members') = 1);
select t.back();
select t.as_user('00000000-0000-0000-0000-00000000000e');
select t.throws('redaktor team-photos-a şəkil yükləyə bilmir (yalnız admin)',
  $q$insert into storage.objects (bucket_id, name, metadata) values ('team-photos', '40000000-0000-0000-0000-0000000000ad.jpg', '{"size":1,"mimetype":"image/jpeg"}')$q$, '42501');
select t.back();
update public.team_members set active = false;
select t.as_user(null);
select t.ok('anon qeyri-aktiv komanda üzvünü görmür', t.cnt('select 1 from public.team_members') = 0);
select t.back();
update public.team_members set active = true;

-- ---------- Material faylları
select t.as_user('00000000-0000-0000-0000-00000000000e');
select t.throws('fayl Storage-də yoxdursa material yazılmır',
  $q$insert into public.materials (title, subject, url, file_path, file_name, file_size, mime_type, file_type)
     values ('Fayl', 'Fənn', null, '40000000-0000-0000-0000-0000000000b1.pdf', 'a.pdf', 10, 'application/pdf', 'pdf')$q$, '23514');
insert into storage.objects (bucket_id, name, metadata) values
  ('materials', '40000000-0000-0000-0000-0000000000b1.pdf', '{"size":1000,"mimetype":"application/pdf"}'),
  ('materials', '40000000-0000-0000-0000-0000000000b2.docx', '{"size":2000,"mimetype":"application/pdf"}'),
  ('materials', '40000000-0000-0000-0000-0000000000b3.zip', '{"size":30000000,"mimetype":"application/zip"}'),
  ('materials', '40000000-0000-0000-0000-0000000000b4.zip', '{"size":4000,"mimetype":"application/x-zip-compressed"}');
select t.ok('redaktor materials bucket-ə düzgün adla yükləyir', true);
select t.throws('redaktor materials bucket-ə .exe yükləyə bilmir',
  $q$insert into storage.objects (bucket_id, name, metadata) values ('materials', '40000000-0000-0000-0000-0000000000b5.exe', '{"size":1,"mimetype":"application/octet-stream"}')$q$, '42501');
insert into public.materials (title, subject, url, file_path, file_name, file_size, mime_type, file_type, specialty, group_name)
  values ('PDF fayl', 'Fənn', null, '40000000-0000-0000-0000-0000000000b1.pdf', 'konspekt.pdf', 5, 'text/plain', 'pdf', 'Sİ', 'Sİ26/01SB');
select t.ok('server fayl ölçüsünü və MIME-i Storage-dən götürür (müştərinin dəyəri əzilir)',
  (select file_size = 1000 and mime_type = 'application/pdf' from public.materials where title = 'PDF fayl'));
select t.throws('uzantı ilə MIME uyğun gəlmirsə (docx ↔ pdf) material yazılmır',
  $q$insert into public.materials (title, subject, url, file_path, file_name, file_size, mime_type, file_type)
     values ('Saxta docx', 'Fənn', null, '40000000-0000-0000-0000-0000000000b2.docx', 'a.docx', 1, 'x', 'doc')$q$, '23514');
select t.throws('25 MB-dan böyük fayl ölçü yoxlamasından keçmir',
  $q$insert into public.materials (title, subject, url, file_path, file_name, file_size, mime_type, file_type)
     values ('Böyük zip', 'Fənn', null, '40000000-0000-0000-0000-0000000000b3.zip', 'a.zip', 1, 'x', 'zip')$q$, '23514');
insert into public.materials (title, subject, url, file_path, file_name, file_size, mime_type, file_type)
  values ('ZIP fayl', 'Fənn', null, '40000000-0000-0000-0000-0000000000b4.zip', 'a.zip', 1, 'x', 'zip');
select t.ok('zip (x-zip-compressed) qəbul edilir', t.cnt('select 1 from public.materials where file_type = $$zip$$') = 1);
select t.throws('material həm keçid, həm fayl ola bilməz',
  $q$insert into public.materials (title, subject, url, file_path, file_name, file_size, mime_type, file_type)
     values ('İkili', 'Fənn', 'https://e.com/x', '40000000-0000-0000-0000-0000000000b1.pdf', 'a.pdf', 1, 'x', 'pdf')$q$, '23514');
select t.throws('material nə keçid, nə fayl olmadan yazılmır',
  $q$insert into public.materials (title, subject) values ('Boş', 'Fənn')$q$, '23514');
select t.throws('qrup ixtisassız göstərilə bilməz',
  $q$insert into public.materials (title, subject, url, group_name) values ('Qrup', 'Fənn', 'https://e.com/x', 'Sİ26/01SB')$q$, '23514');
select t.throws('qrup başqa ixtisasa aiddirsə material yazılmır',
  $q$insert into public.materials (title, subject, url, specialty, group_name) values ('Qrup', 'Fənn', 'https://e.com/x', 'KŞATS', 'Sİ26/01SB')$q$, '23503');
select t.back();

select t.as_user('00000000-0000-0000-0000-00000000000a');
select t.throws('tələbə materials bucket-ə fayl yükləyə bilmir',
  $q$insert into storage.objects (bucket_id, name, metadata) values ('materials', '40000000-0000-0000-0000-0000000000b6.pdf', '{"size":1,"mimetype":"application/pdf"}')$q$, '42501');
select t.ok('tələbə material fayl obyektini silə bilmir (0 sətir)', t.affected($q$delete from storage.objects where bucket_id = 'materials'$q$) = 0);
select t.ok('tələbə fayllı materialı görür', t.cnt($q$select 1 from public.materials where file_path is not null$q$) = 2);
select t.back();
select t.as_user(null);
select t.ok('anon fayl obyektlərini oxuya bilir (ictimai bucket)', t.cnt($q$select 1 from storage.objects where bucket_id = 'materials'$q$) = 4);
select t.back();

-- ---------- Formlar (20261004000003_native_forms.sql)
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000f', 'f@test.az', '{"first_name":"Fidan","last_name":"Nəsirova","specialty":"KŞŞİ","group":"KŞŞİ25/01SB"}');

-- Fixture-lər superuser ilə yazılır (id sütunu müştəriyə açıq deyil)
insert into public.forms (id, title, status, audience_mode, audience_specialties, audience_groups, fields, closes_at) values
  ('f0000000-0000-0000-0000-000000000001', 'Hamı üçün sorğu', 'published', 'all', '{}', '{}',
   '[{"id":"q1","type":"text","label":"Ad","required":true},{"id":"q2","type":"radio","label":"Seçim","required":true,"options":["Bəli","Xeyr"]},{"id":"q3","type":"checkbox","label":"Çoxlu","options":["A","B","C"]},{"id":"q4","type":"scale","label":"Qiymət"},{"id":"q5","type":"number","label":"Say"},{"id":"q6","type":"date","label":"Gün"},{"id":"q7","type":"email","label":"Poçt"}]', null),
  ('f0000000-0000-0000-0000-000000000002', 'Yalnız Sİ', 'published', 'restricted', '{"Sİ"}', '{}',
   '[{"id":"q1","type":"text","label":"Ad","required":true}]', null),
  ('f0000000-0000-0000-0000-000000000003', 'Yalnız KŞŞİ25/01SB', 'published', 'restricted', '{}', '{"KŞŞİ25/01SB"}',
   '[{"id":"q1","type":"text","label":"Ad","required":true}]', null),
  ('f0000000-0000-0000-0000-000000000004', 'Qaralama', 'draft', 'all', '{}', '{}',
   '[{"id":"q1","type":"text","label":"Ad"}]', null),
  ('f0000000-0000-0000-0000-000000000005', 'Vaxtı bitib', 'published', 'all', '{}', '{}',
   '[{"id":"q1","type":"text","label":"Ad"}]', now() - interval '1 day');

select t.throws_msg('naməlum sual növü rədd edilir',
  $q$insert into public.forms (title, fields) values ('X1X', '[{"id":"q1","type":"zzz","label":"A"}]')$q$, 'invalid-form');
select t.throws_msg('təkrar sual açarı rədd edilir',
  $q$insert into public.forms (title, fields) values ('X2X', '[{"id":"q1","type":"text","label":"A"},{"id":"q1","type":"text","label":"B"}]')$q$, 'invalid-form');
select t.throws_msg('seçim sualında variantlar təkrarlana bilməz',
  $q$insert into public.forms (title, fields) values ('X3X', '[{"id":"q1","type":"radio","label":"A","options":["a","a"]}]')$q$, 'invalid-form');
select t.throws_msg('boş sual mətni rədd edilir',
  $q$insert into public.forms (title, fields) values ('X4X', '[{"id":"q1","type":"text","label":"  "}]')$q$, 'invalid-form');
select t.throws_msg('mövcud olmayan ixtisas auditoriyada rədd edilir',
  $q$insert into public.forms (title, audience_mode, audience_specialties) values ('X5X', 'restricted', '{"YOXDUR"}')$q$, 'invalid-audience');
select t.throws('boş «məhdud» auditoriya rədd edilir',
  $q$insert into public.forms (title, audience_mode) values ('X6X', 'restricted')$q$, '23514');

-- Əvvəlki testlər tələbə «a»-nı KŞATS-a köçürüb; form testləri onun Sİ olduğunu fərz edir
update public.profiles set specialty = 'Sİ', group_name = 'Sİ26/01SB' where id = '00000000-0000-0000-0000-00000000000a';

-- ---- görünürlük (RLS)
select t.as_user('00000000-0000-0000-0000-00000000000a');
select t.ok('Sİ tələbəsi: «hamı» + «Sİ» + vaxtı bitmiş dərc olunmuş formu görür (qaralama və KŞŞİ formu yox)',
  t.cnt('select 1 from public.forms') = 3
  and t.cnt($q$select 1 from public.forms where title in ('Hamı üçün sorğu', 'Yalnız Sİ', 'Vaxtı bitib')$q$) = 3);
select t.back();
select t.as_user('00000000-0000-0000-0000-00000000000b');
select t.ok('qrupsuz tələbə yalnız «hamı» formlarını görür', t.cnt('select 1 from public.forms') = 2);
select t.back();
select t.as_user('00000000-0000-0000-0000-00000000000f');
select t.ok('KŞŞİ25/01SB tələbəsi qrup formunu görür, Sİ formunu görmür',
  t.cnt($q$select 1 from public.forms where title = 'Yalnız KŞŞİ25/01SB'$q$) = 1
  and t.cnt($q$select 1 from public.forms where title = 'Yalnız Sİ'$q$) = 0);
select t.throws('tələbə form yarada bilmir', $q$insert into public.forms (title) values ('Hack')$q$, '42501');
select t.ok('tələbə formu dəyişə bilmir (RLS: 0 sətir)', t.affected($q$update public.forms set title = 'Hack'$q$) = 0);
select t.ok('tələbə formu silə bilmir (RLS: 0 sətir)', t.affected('delete from public.forms') = 0);
select t.back();
select t.as_user('00000000-0000-0000-0000-00000000000e');
select t.throws('redaktor form yarada bilmir (yalnız admin)', $q$insert into public.forms (title) values ('Hack')$q$, '42501');
select t.back();
select t.as_user(null);
select t.ok('anon yalnız dərc olunmuş «hamı» formlarını görür', t.cnt('select 1 from public.forms') = 2 and t.cnt($q$select 1 from public.forms where status <> 'published' or audience_mode <> 'all'$q$) = 0);
select t.throws('anon forms.created_by oxuya bilmir', 'select created_by from public.forms', '42501');
select t.throws('anon forma yaza bilmir', $q$insert into public.forms (title) values ('Hack')$q$, '42501');
select t.throws('anon cavab cədvəlini oxuya bilmir', 'select 1 from public.form_responses', '42501');
select t.throws_msg('qonaq «məhdud» formu doldura bilmir',
  $q$select public.submit_form('f0000000-0000-0000-0000-000000000002', '{"q1":"X"}'::jsonb)$q$, 'login-required');
select t.throws_msg('qonaq üçün də cavab sualların təyininə görə yoxlanılır',
  $q$select public.submit_form('f0000000-0000-0000-0000-000000000001', '{"q2":"Bəli"}'::jsonb)$q$, 'invalid-answers');
select public.submit_form('f0000000-0000-0000-0000-000000000001', '{"q1":"Qonaq","q2":"Bəli"}'::jsonb);
select t.back();
select t.as_user('00000000-0000-0000-0000-00000000000c');
select t.ok('admin bütün formları görür (qaralama daxil)', t.cnt('select 1 from public.forms') = 5);
select t.ok('admin form yarada bilir', t.affected($q$insert into public.forms (title, status, fields) values ('Admin yaratdı', 'draft', '[]')$q$) = 1);
select t.ok('slug avtomatik yaranır', (select slug ~ '^[a-z0-9]{12}$' and created_by = '00000000-0000-0000-0000-00000000000c' from public.forms where title = 'Admin yaratdı'));
select t.throws('admin slug-ı dəyişə bilmir (sütun icazəsi)', $q$update public.forms set slug = 'abcdef123456' where title = 'Admin yaratdı'$q$, '42501');
select t.ok('admin formu dəyişə bilir', t.affected($q$update public.forms set status = 'published', fields = '[{"id":"q1","type":"text","label":"Ad"}]' where title = 'Admin yaratdı'$q$) = 1);
select t.ok('updated_at yenilənib', (select updated_at is not null from public.forms where title = 'Admin yaratdı'));
select t.back();

-- ---- cavab göndərmə (submit_form)
select t.as_user('00000000-0000-0000-0000-00000000000a');
select public.submit_form('f0000000-0000-0000-0000-000000000001',
  '{"q1":"Aysel","q2":"Bəli","q3":["A","C"],"q4":4,"q5":12.5,"q6":"2026-10-04","q7":"a@b.az"}'::jsonb);
select t.throws_msg('eyni tələbə formu ikinci dəfə doldura bilməz',
  $q$select public.submit_form('f0000000-0000-0000-0000-000000000001', '{"q1":"Yenə","q2":"Xeyr"}'::jsonb)$q$, 'form-already-submitted');
select t.throws_msg('Sİ tələbəsi KŞŞİ qrup formunu doldura bilməz',
  $q$select public.submit_form('f0000000-0000-0000-0000-000000000003', '{"q1":"X"}'::jsonb)$q$, 'form-not-allowed');
select t.ok('tələbə yalnız öz doldurma qeydini görür', t.cnt('select 1 from public.form_submissions') = 1);
select t.ok('tələbə cavabları oxuya bilmir (RLS)', t.cnt('select 1 from public.form_responses') = 0);
select t.throws('cavab cədvəlinə birbaşa yazmaq olmaz (INSERT icazəsi yoxdur)',
  $q$insert into public.form_responses (form_id, answers) values ('f0000000-0000-0000-0000-000000000001', '{}')$q$, '42501');
select t.throws('doldurma qeydini birbaşa yazmaq olmaz',
  $q$insert into public.form_submissions (form_id, user_id) values ('f0000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-00000000000a')$q$, '42501');
select t.back();

select t.as_user('00000000-0000-0000-0000-00000000000b');
select t.throws_msg('ixtisassız (NULL) tələbə məhdud formu doldura bilməz',
  $q$select public.submit_form('f0000000-0000-0000-0000-000000000002', '{"q1":"X"}'::jsonb)$q$, 'form-not-allowed');
select t.throws_msg('qaralama formu doldurmaq olmaz',
  $q$select public.submit_form('f0000000-0000-0000-0000-000000000004', '{"q1":"X"}'::jsonb)$q$, 'form-unavailable');
select t.throws_msg('vaxtı bitmiş formu doldurmaq olmaz',
  $q$select public.submit_form('f0000000-0000-0000-0000-000000000005', '{"q1":"X"}'::jsonb)$q$, 'form-closed');
select t.throws_msg('mövcud olmayan formu doldurmaq olmaz',
  $q$select public.submit_form('f0000000-0000-0000-0000-0000000000ff', '{"q1":"X"}'::jsonb)$q$, 'form-unavailable');
select t.back();

select t.as_user('00000000-0000-0000-0000-00000000000f');
select t.throws_msg('məcburi sual boşdursa rədd edilir',
  $q$select public.submit_form('f0000000-0000-0000-0000-000000000001', '{"q2":"Bəli"}'::jsonb)$q$, 'invalid-answers');
select t.throws_msg('variantlarda olmayan seçim rədd edilir',
  $q$select public.submit_form('f0000000-0000-0000-0000-000000000001', '{"q1":"A","q2":"Ola bilər"}'::jsonb)$q$, 'invalid-answers');
select t.throws_msg('qiymət 1-5 aralığından kənardırsa rədd edilir',
  $q$select public.submit_form('f0000000-0000-0000-0000-000000000001', '{"q1":"A","q2":"Bəli","q4":9}'::jsonb)$q$, 'invalid-answers');
select t.throws_msg('yanlış tarix rədd edilir',
  $q$select public.submit_form('f0000000-0000-0000-0000-000000000001', '{"q1":"A","q2":"Bəli","q6":"2026-13-45"}'::jsonb)$q$, 'invalid-answers');
select t.throws_msg('yanlış e-poçt rədd edilir',
  $q$select public.submit_form('f0000000-0000-0000-0000-000000000001', '{"q1":"A","q2":"Bəli","q7":"abc"}'::jsonb)$q$, 'invalid-answers');
select t.throws_msg('çox seçimdə variantlarda olmayan dəyər rədd edilir',
  $q$select public.submit_form('f0000000-0000-0000-0000-000000000001', '{"q1":"A","q2":"Bəli","q3":["Z"]}'::jsonb)$q$, 'invalid-answers');
select t.throws_msg('mətn sahəsinə ədəd göndərmək olmaz',
  $q$select public.submit_form('f0000000-0000-0000-0000-000000000001', '{"q1":5,"q2":"Bəli"}'::jsonb)$q$, 'invalid-answers');
select t.throws_msg('cavab obyekt deyilsə rədd edilir',
  $q$select public.submit_form('f0000000-0000-0000-0000-000000000001', '[]'::jsonb)$q$, 'invalid-answers');
select t.ok('uğursuz cəhdlər doldurma qeydi yaratmır', t.cnt('select 1 from public.form_submissions') = 0);
select public.submit_form('f0000000-0000-0000-0000-000000000001', '{"q1":"  Fidan  ","q2":"Xeyr","zzz":"atılmalıdır"}'::jsonb);
select public.submit_form('f0000000-0000-0000-0000-000000000003', '{"q1":"Qrup cavabı"}'::jsonb);
select t.back();

select t.ok('cavablar yazılıb, mətn kəsilib, təyində olmayan açar atılıb',
  (select count(*) from public.form_responses where form_id = 'f0000000-0000-0000-0000-000000000001') = 3
  and (select count(*) from public.form_responses where answers ? 'zzz') = 0
  and exists (select 1 from public.form_responses where answers ->> 'q1' = 'Fidan' and answers ->> 'q2' = 'Xeyr'));
select t.ok('qeydiyyatlının cavabında ad və e-poçt serverdə profildən yazılır',
  exists (select 1 from public.form_responses where respondent_id = '00000000-0000-0000-0000-00000000000a' and respondent_name is not null and respondent_email is not null));
select t.ok('qonaq cavabı anonimdir: ad, e-poçt və respondent_id boşdur',
  exists (select 1 from public.form_responses where answers ->> 'q1' = 'Qonaq' and respondent_id is null and respondent_name is null and respondent_email is null));

select t.as_user('00000000-0000-0000-0000-00000000000c');
select t.ok('admin cavabları oxuya bilir', t.cnt('select 1 from public.form_responses') = 4);
select t.ok('admin girişli istifadəçilərin ad və e-poçtunu görür, qonaq cavabı anonimdir', t.cnt('select 1 from public.form_responses where respondent_email is not null') = 3 and t.cnt('select 1 from public.form_responses where respondent_email is null') = 1);
select t.ok('admin doldurma qeydlərini görmür (tələbə ilə cavab əlaqələndirilmir)', t.cnt('select 1 from public.form_submissions') = 0);
select t.ok('admin cavab sayını form siyahısında ala bilir',
  (select count(*) from public.form_responses where form_id = 'f0000000-0000-0000-0000-000000000001') = 3);
select t.ok('admin formu silə bilir', t.affected($q$delete from public.forms where title = 'Admin yaratdı'$q$) = 1);
select t.back();

delete from public.forms where id = 'f0000000-0000-0000-0000-000000000001';
select t.ok('form silinəndə cavablar və doldurma qeydləri cascade ilə silinir',
  (select count(*) from public.form_responses where form_id = 'f0000000-0000-0000-0000-000000000001') = 0
  and (select count(*) from public.form_submissions where form_id = 'f0000000-0000-0000-0000-000000000001') = 0);

-- ---------- Şöbə əməkdaşlarına mesajlar (staff_messages)
-- Əməkdaş kartını hesaba bağlamaq: yalnız admin; hesab admin/editor olmalıdır; bir hesab bir karta.
update public.profiles set role = 'student' where id in ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b');
update public.profiles set role = 'editor' where id = '00000000-0000-0000-0000-00000000000e';
update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-00000000000c';
select t.as_user('00000000-0000-0000-0000-00000000000b');
select t.throws('tələbə əməkdaş kartı yarada bilmir',
  $q$insert into public.team_members (full_name, job_title, profile_id) values ('Test Əməkdaş', 'Müəllim', '00000000-0000-0000-0000-00000000000e')$q$, '42501');
select t.back();

select t.throws('tələbə hesabı əməkdaş kartına bağlanmır',
  $q$insert into public.team_members (full_name, job_title, profile_id) values ('Bəhruz Quliyev', 'Müəllim', '00000000-0000-0000-0000-00000000000b')$q$, '23514');
insert into public.team_members (id, full_name, job_title, profile_id)
  values ('50000000-0000-0000-0000-000000000001', 'Elnur Rzayev', 'Müəllim', '00000000-0000-0000-0000-00000000000e');
select t.throws('eyni hesab ikinci karta bağlanmır',
  $q$insert into public.team_members (full_name, job_title, profile_id) values ('Təkrar Kart', 'Müəllim', '00000000-0000-0000-0000-00000000000e')$q$, '23505');
insert into public.team_members (id, full_name, job_title, active, profile_id)
  values ('50000000-0000-0000-0000-000000000002', 'Cavid Həsənov', 'Müdir', false, '00000000-0000-0000-0000-00000000000c');

-- Göndərmə
select t.as_user('00000000-0000-0000-0000-00000000000a');
select public.send_staff_message('00000000-0000-0000-0000-00000000000e', '  Mövzu  ', '  Mesaj mətni burada  ');
select t.ok('tələbə əməkdaşa mesaj göndərə bilir; sender_id, status, ad snapshot-ları və kəsilmiş mətn serverdə yazılır',
  exists (select 1 from public.staff_messages
          where sender_id = '00000000-0000-0000-0000-00000000000a' and recipient_id = '00000000-0000-0000-0000-00000000000e'
            and status = 'sent' and read_at is null and subject = 'Mövzu' and message = 'Mesaj mətni burada'
            and sender_name = (select btrim(first_name || ' ' || last_name) from public.profiles where id = '00000000-0000-0000-0000-00000000000a')
            and sender_group = 'Sİ26/01SB'
            and recipient_name = 'Elnur Rzayev'));
select t.throws('sender_id müştəridən qəbul edilmir (başqasının adından göndərmək olmaz)',
  $q$insert into public.staff_messages (sender_id, recipient_id, subject, message) values ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000e', 'Mövzu', 'Mesaj mətni')$q$, '42501');
select t.throws('status müştəri tərəfindən təyin oluna bilmir',
  $q$insert into public.staff_messages (recipient_id, subject, message, status) values ('00000000-0000-0000-0000-00000000000e', 'Mövzu', 'Mesaj mətni', 'read')$q$, '42501');
select t.throws('alıcı əməkdaş (karta bağlı admin/editor) deyilsə rədd edilir',
  $q$select public.send_staff_message('00000000-0000-0000-0000-00000000000b', 'Mövzu', 'Mesaj mətni')$q$, '23514');
select t.throws('gizli (aktiv olmayan) kartın sahibinə göndərmək olmaz',
  $q$select public.send_staff_message('00000000-0000-0000-0000-00000000000c', 'Mövzu', 'Mesaj mətni')$q$, '23514');
select t.throws('boş mövzu rədd edilir',
  $q$select public.send_staff_message('00000000-0000-0000-0000-00000000000e', '   ', 'Mesaj mətni')$q$, '23514');
select t.throws('boş mesaj rədd edilir',
  $q$select public.send_staff_message('00000000-0000-0000-0000-00000000000e', 'Mövzu', '   ')$q$, '23514');
select t.throws('çox uzun mesaj rədd edilir',
  $q$select public.send_staff_message('00000000-0000-0000-0000-00000000000e', 'Mövzu', repeat('a', 3001))$q$, '23514');
select t.throws('çox uzun mövzu rədd edilir',
  $q$select public.send_staff_message('00000000-0000-0000-0000-00000000000e', repeat('a', 151), 'Mesaj mətni')$q$, '23514');

-- Tələbə: yalnız öz mesajı, dəyişdirmək/silmək/yönləndirmək yoxdur
select t.ok('tələbə öz göndərdiyi mesajı görür', t.cnt('select 1 from public.staff_messages') = 1);
select t.throws('tələbə mövzunu redaktə edə bilmir', $q$update public.staff_messages set subject = 'Dəyişdi'$q$, '42501');
select t.throws('tələbə mesajı redaktə edə bilmir', $q$update public.staff_messages set message = 'Dəyişdi dəyişdi'$q$, '42501');
select t.throws('tələbə mesajı başqa əməkdaşa yönləndirə bilmir (recipient_id dəyişmir)',
  $q$update public.staff_messages set recipient_id = '00000000-0000-0000-0000-00000000000c'$q$, '42501');
select t.throws('tələbə read_at-i dəyişə bilmir', $q$update public.staff_messages set read_at = now()$q$, '42501');
select t.ok('tələbə status-u dəyişə bilmir (alıcı deyil)', t.affected($q$update public.staff_messages set status = 'read'$q$) = 0);
select t.ok('tələbə mesajı silə bilmir', t.affected('delete from public.staff_messages') = 0);
select t.back();

-- Başqa tələbə heç nə görmür, dəyişə/silə bilmir
select t.as_user('00000000-0000-0000-0000-00000000000b');
select t.ok('başqa tələbə mesajları görmür', t.cnt('select 1 from public.staff_messages') = 0);
select t.ok('başqa tələbə mesajı oxundu işarələyə bilmir', t.affected($q$update public.staff_messages set status = 'read'$q$) = 0);
select t.ok('başqa tələbə mesajı silə bilmir', t.affected('delete from public.staff_messages') = 0);
select t.back();

-- Qonaq (giriş etməyib)
select t.as_user(null);
select t.throws('qonaq mesajları oxuya bilmir', 'select 1 from public.staff_messages', '42501');
select t.throws('qonaq cədvələ birbaşa yaza bilmir',
  $q$insert into public.staff_messages (recipient_id, subject, message, sender_name, sender_group) values ('00000000-0000-0000-0000-00000000000e', 'Mövzu', 'Mesaj mətni', 'Qonaq', 'Qrup')$q$, '42501');
select t.back();

-- Əməkdaş (alıcı)
select t.as_user('00000000-0000-0000-0000-00000000000e');
select t.ok('əməkdaş ona göndərilən mesajı görür', t.cnt('select 1 from public.staff_messages') = 1);
select t.throws_msg('əməkdaş özünə mesaj göndərə bilmir',
  $q$select public.send_staff_message('00000000-0000-0000-0000-00000000000e', 'Mövzu', 'Mesaj mətni', null, 'Kafedra')$q$, 'message-self');
select t.throws('əməkdaş mesaj mətnini dəyişə bilmir', $q$update public.staff_messages set message = 'Dəyişdi dəyişdi'$q$, '42501');
select t.throws('əməkdaş read_at-i əl ilə yaza bilmir', $q$update public.staff_messages set read_at = now() - interval '5 days'$q$, '42501');
select t.ok('əməkdaş mesajı silə bilmir', t.affected('delete from public.staff_messages') = 0);
select t.ok('əməkdaş mesajı oxundu işarələyir', t.affected($q$update public.staff_messages set status = 'read'$q$) = 1);
select t.ok('oxundu: status = read və read_at server vaxtıdır',
  exists (select 1 from public.staff_messages where status = 'read' and read_at is not null and read_at <= now()));
select t.ok('təkrar oxundu işarələmək xəta vermir və read_at dəyişmir',
  t.affected($q$update public.staff_messages set status = 'read'$q$) = 1
  and (select read_at from public.staff_messages) is not null);
select t.throws('oxunmuşu yenidən göndərildi vəziyyətinə qaytarmaq olmaz', $q$update public.staff_messages set status = 'sent'$q$, '42501');
select t.back();

-- Tələbə cavabdan sonra statusu görür
select t.as_user('00000000-0000-0000-0000-00000000000a');
select t.ok('tələbə mesajın oxunduğunu görür', exists (select 1 from public.staff_messages where status = 'read' and read_at is not null));
select t.back();

-- Başqa əməkdaş (admin, kartı gizli) ona göndərilməyən mesajı alıcı kimi görmür, amma admin olduğu üçün moderasiya imkanı var
select t.as_user('00000000-0000-0000-0000-00000000000c');
select t.ok('admin bütün mesajları görür', t.cnt('select 1 from public.staff_messages') = 1);
select t.ok('admin başqasının adından oxundu işarələyə bilmir', t.affected($q$update public.staff_messages set status = 'sent'$q$) = 0);
select t.back();

-- Sürət limiti: saatda ən çox 20 mesaj
select t.as_user('00000000-0000-0000-0000-00000000000a');
do $$
begin
  for i in 1..19 loop
    perform public.send_staff_message('00000000-0000-0000-0000-00000000000e', 'Sürət ' || i, 'Sürət limiti testi');
  end loop;
end $$;
select t.throws('saatda 20-dən çox mesaj göndərmək olmaz',
  $q$select public.send_staff_message('00000000-0000-0000-0000-00000000000e', 'Artıq', 'Sürət limiti testi')$q$, '54000');
select t.back();

-- Admin moderasiya: silə bilir
select t.as_user('00000000-0000-0000-0000-00000000000c');
select t.ok('admin mesajları silə bilir', t.affected('delete from public.staff_messages') = 20);
select t.back();

-- Qonaq mesajları (yalnız server tərəfi send_guest_staff_message, service_role)
select t.as_user(null);
select t.throws('qonaq cədvələ sender_id ilə birbaşa yaza bilmir',
  $q$insert into public.staff_messages (sender_id, recipient_id, subject, message, sender_name, sender_group) values ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000e', 'Mövzu', 'Mesaj mətni', 'Qonaq', 'Qrup')$q$, '42501');
select t.throws('RPC sender_id parametri qəbul etmir (saxta göndərən ID-si göndərilə bilməz)',
  $q$select public.send_staff_message(p_recipient_id => '00000000-0000-0000-0000-00000000000e', p_subject => 'Mövzu', p_message => 'Mesaj mətni', p_sender_name => 'Qonaq', p_sender_group => 'Qrup', p_sender_id => '00000000-0000-0000-0000-00000000000b')$q$, '42883');
select t.throws('qonaq mesajları oxuya bilmir', 'select 1 from public.staff_messages', '42501');
select t.throws('anon send_staff_message RPC-sini birbaşa çağıra bilmir (grant ləğv edilib)',
  $q$select public.send_staff_message('00000000-0000-0000-0000-00000000000e', 'Mövzu', 'Mesaj mətni', 'Qonaq', 'Qrup')$q$, '42501');
select t.throws('anon send_guest_staff_message RPC-sini birbaşa çağıra bilmir',
  $q$select public.send_guest_staff_message('00000000-0000-0000-0000-00000000000e', 'Mövzu', 'Mesaj mətni', 'Qonaq', 'Qrup', 'ip:00000000000000000000000000000000')$q$, '42501');
select t.back();

select t.as_user('00000000-0000-0000-0000-00000000000a');
select t.throws('girişli tələbə send_guest_staff_message RPC-sini çağıra bilmir',
  $q$select public.send_guest_staff_message('00000000-0000-0000-0000-00000000000e', 'Mövzu', 'Mesaj mətni', 'Qonaq', 'Qrup', 'ip:00000000000000000000000000000000')$q$, '42501');
select t.back();

select t.as_service();
select t.guest_send('00000000-0000-0000-0000-00000000000e', 'Dərs cədvəli', 'Salam, dərs cədvəli ilə bağlı sualım var.', '  Fəqan   Gəraylı ', ' KŞATS 25/01 ');
select t.throws_msg('client_key olmadan və ya yanlış formatda qonaq mesajı qəbul edilmir',
  $q$select public.send_guest_staff_message('00000000-0000-0000-0000-00000000000e', 'Mövzu', 'Mesaj mətni', 'Qonaq', 'Qrup', 'ad-qrup')$q$, 'client-key-required');
select t.throws_msg('boş client_key ilə qonaq mesajı qəbul edilmir',
  $q$select public.send_guest_staff_message('00000000-0000-0000-0000-00000000000e', 'Mövzu', 'Mesaj mətni', 'Qonaq', 'Qrup', null)$q$, 'client-key-required');
select t.throws_msg('qonaq üçün ad boş ola bilməz',
  $q$select t.guest_send('00000000-0000-0000-0000-00000000000e', 'Mövzu', 'Mesaj mətni', '', 'Qrup')$q$, 'invalid-sender-name');
select t.throws_msg('qonaq üçün ad yalnız boşluqdan ibarət ola bilməz',
  $q$select t.guest_send('00000000-0000-0000-0000-00000000000e', 'Mövzu', 'Mesaj mətni', '    ', 'Qrup')$q$, 'invalid-sender-name');
select t.throws_msg('qonaq üçün ad null ola bilməz',
  $q$select t.guest_send('00000000-0000-0000-0000-00000000000e', 'Mövzu', 'Mesaj mətni', null, 'Qrup')$q$, 'invalid-sender-name');
select t.throws_msg('qonaq üçün ad çox uzun ola bilməz',
  $q$select t.guest_send('00000000-0000-0000-0000-00000000000e', 'Mövzu', 'Mesaj mətni', repeat('a', 101), 'Qrup')$q$, 'invalid-sender-name');
select t.throws_msg('qonaq üçün qrup boş ola bilməz',
  $q$select t.guest_send('00000000-0000-0000-0000-00000000000e', 'Mövzu', 'Mesaj mətni', 'Qonaq', '  ')$q$, 'invalid-sender-group');
select t.throws_msg('qonaq üçün qrup çox uzun ola bilməz',
  $q$select t.guest_send('00000000-0000-0000-0000-00000000000e', 'Mövzu', 'Mesaj mətni', 'Qonaq', repeat('a', 51))$q$, 'invalid-sender-group');
select t.throws('qonaq üçün mövzu boş ola bilməz',
  $q$select t.guest_send('00000000-0000-0000-0000-00000000000e', '  ', 'Mesaj mətni', 'Qonaq', 'Qrup')$q$, '23514');
select t.throws('qonaq üçün mövzu çox qısa ola bilməz',
  $q$select t.guest_send('00000000-0000-0000-0000-00000000000e', 'ab', 'Mesaj mətni', 'Qonaq', 'Qrup')$q$, '23514');
select t.throws('qonaq üçün mesaj boş ola bilməz',
  $q$select t.guest_send('00000000-0000-0000-0000-00000000000e', 'Mövzu', '   ', 'Qonaq', 'Qrup')$q$, '23514');
select t.throws('qonaq üçün mesaj çox qısa ola bilməz',
  $q$select t.guest_send('00000000-0000-0000-0000-00000000000e', 'Mövzu', 'abc', 'Qonaq', 'Qrup')$q$, '23514');
select t.throws('qonaq üçün mesaj çox uzun ola bilməz',
  $q$select t.guest_send('00000000-0000-0000-0000-00000000000e', 'Mövzu', repeat('a', 3001), 'Qonaq', 'Qrup')$q$, '23514');
select t.throws_msg('qonaq əməkdaş olmayan hesaba mesaj göndərə bilmir',
  $q$select t.guest_send('00000000-0000-0000-0000-00000000000b', 'Mövzu', 'Mesaj mətni', 'Qonaq', 'Qrup')$q$, 'invalid-recipient');
select t.throws_msg('qonaq gizli (aktiv olmayan) kartın sahibinə mesaj göndərə bilmir',
  $q$select t.guest_send('00000000-0000-0000-0000-00000000000c', 'Mövzu', 'Mesaj mətni', 'Qonaq', 'Qrup')$q$, 'invalid-recipient');
select t.throws_msg('qonaq mövcud olmayan alıcıya mesaj göndərə bilmir',
  $q$select t.guest_send('99999999-9999-9999-9999-999999999999', 'Mövzu', 'Mesaj mətni', 'Qonaq', 'Qrup')$q$, 'invalid-recipient');
select t.throws_msg('qonaq alıcısız mesaj göndərə bilmir',
  $q$select t.guest_send(null, 'Mövzu', 'Mesaj mətni', 'Qonaq', 'Qrup')$q$, 'invalid-recipient');
select t.back();

select t.ok('qonaq mesajında sender_id NULL, ad və qrup snapshot kimi saxlanır, status sent, read_at NULL',
  exists (select 1 from public.staff_messages
          where sender_id is null and recipient_id = '00000000-0000-0000-0000-00000000000e' and status = 'sent' and read_at is null
            and sender_name = 'Fəqan Gəraylı' and sender_group = 'KŞATS 25/01'
            and subject = 'Dərs cədvəli' and message = 'Salam, dərs cədvəli ilə bağlı sualım var.'
            and recipient_name = 'Elnur Rzayev' and created_at <= now()));
select t.ok('uğursuz qonaq cəhdləri heç bir sətir yaratmır', (select count(*) from public.staff_messages) = 1);

select t.as_user('00000000-0000-0000-0000-00000000000a');
select t.ok('tələbə qonaq mesajlarını görmür', t.cnt('select 1 from public.staff_messages') = 0);
select t.back();

select t.as_user('00000000-0000-0000-0000-00000000000b');
select t.ok('başqa tələbə qonaq mesajlarını görmür', t.cnt('select 1 from public.staff_messages') = 0);
select t.back();

select t.as_user('00000000-0000-0000-0000-00000000000e');
select t.ok('əməkdaş qonaq mesajının göndərən adını və qrupunu görür',
  t.cnt($q$select 1 from public.staff_messages where sender_id is null and sender_name = 'Fəqan Gəraylı' and sender_group = 'KŞATS 25/01'$q$) = 1);
select t.ok('əməkdaş qonaq mesajını oxundu işarələyir (sent -> read)', t.affected($q$update public.staff_messages set status = 'read'$q$) = 1);
select t.ok('oxundu: read_at server vaxtıdır',
  exists (select 1 from public.staff_messages where status = 'read' and read_at is not null and read_at <= now()));
select t.throws('qonaq mesajının göndərən adını dəyişmək olmaz', $q$update public.staff_messages set sender_name = 'Başqası'$q$, '42501');
select t.back();

select t.as_user('00000000-0000-0000-0000-00000000000c');
select t.ok('admin qonaq mesajını görür', t.cnt('select 1 from public.staff_messages where sender_id is null') = 1);
select t.back();

-- Giriş etmiş istifadəçi: ad və qrup profildən götürülür, müştəri dəyərləri nəzərə alınmır
select t.as_user('00000000-0000-0000-0000-00000000000a');
select public.send_staff_message('00000000-0000-0000-0000-00000000000e', 'Profil snapshot', 'Mesaj mətni burada', 'Saxta Ad', 'SAXTA');
select t.back();
select t.ok('girişli istifadəçidə sender_id auth.uid()-dir, ad və qrup profildən gəlir (müştəri dəyəri yox sayılır)',
  exists (select 1 from public.staff_messages
          where subject = 'Profil snapshot' and sender_id = '00000000-0000-0000-0000-00000000000a'
            and sender_name = (select btrim(first_name || ' ' || last_name) from public.profiles where id = '00000000-0000-0000-0000-00000000000a')
            and sender_group = 'Sİ26/01SB'));

select t.as_user('00000000-0000-0000-0000-00000000000b');
select t.throws_msg('profildə qrup yoxdursa və göndərilməyibsə girişli istifadəçi mesaj göndərə bilmir',
  $q$select public.send_staff_message('00000000-0000-0000-0000-00000000000e', 'Qrupsuz', 'Mesaj mətni burada')$q$, 'invalid-sender-group');
select public.send_staff_message('00000000-0000-0000-0000-00000000000e', 'Qrupla', 'Mesaj mətni burada', 'Saxta Ad', 'KŞATS 25/01');
select t.back();
select t.ok('profildə qrup yoxdursa daxil edilən qrup saxlanır, ad yenə profildən gəlir',
  exists (select 1 from public.staff_messages
          where subject = 'Qrupla' and sender_id = '00000000-0000-0000-0000-00000000000b' and sender_group = 'KŞATS 25/01' and sender_name = 'Bəhruz Quliyev'));

-- Snapshot: profil sonradan dəyişsə köhnə mesaj dəyişmir
update public.profiles set first_name = 'Yeni', last_name = 'Adlı' where id = '00000000-0000-0000-0000-00000000000a';
select t.ok('profil dəyişsə köhnə mesajdakı ad və qrup dəyişmir',
  exists (select 1 from public.staff_messages
          where subject = 'Profil snapshot' and sender_name <> 'Yeni Adlı' and sender_group = 'Sİ26/01SB'));

select t.as_user('00000000-0000-0000-0000-00000000000a');
select t.ok('tələbə yalnız öz girişli mesajlarını görür', t.cnt('select 1 from public.staff_messages') = 1);
select t.back();
select t.as_user('00000000-0000-0000-0000-00000000000b');
select t.ok('başqa tələbə yalnız özünün mesajını görür', t.cnt('select 1 from public.staff_messages') = 1);
select t.throws('tələbə cədvələ birbaşa yaza bilmir',
  $q$insert into public.staff_messages (recipient_id, subject, message) values ('00000000-0000-0000-0000-00000000000e', 'Mövzu', 'Mesaj mətni')$q$, '42501');
select t.back();

-- Qonaq sürət limiti: eyni IP saatda ən çox 5 mesaj, ad dəyişməklə keçilmir
delete from public.staff_messages;
select t.as_service();
do $$
begin
  for i in 1..5 loop
    perform t.guest_send('00000000-0000-0000-0000-00000000000e', 'Qonaq ' || i, 'Qonaq sürət limiti testi', 'Qonaq Ad ' || i, 'Q ' || i, 'ip-A');
  end loop;
end $$;
select t.throws_msg('eyni IP saatda 5-dən çox qonaq mesajı göndərə bilmir',
  $q$select t.guest_send('00000000-0000-0000-0000-00000000000e', 'Artıq', 'Qonaq sürət limiti testi', 'Qonaq Ad 1', 'Q 1', 'ip-A')$q$, 'message-rate-limit');
select t.throws_msg('ad və qrupu dəyişməklə IP limitini keçmək olmur',
  $q$select t.guest_send('00000000-0000-0000-0000-00000000000e', 'Artıq', 'Qonaq sürət limiti testi', 'Tamam Başqa Ad', 'Başqa Qrup', 'ip-A')$q$, 'message-rate-limit');
select t.throws_msg('başqa alıcıya göndərməklə də IP limiti keçilmir',
  $q$select t.guest_send('00000000-0000-0000-0000-00000000000e', 'Artıq', 'Qonaq sürət limiti testi', 'Başqa Ad', 'Başqa Qrup', 'ip-A')$q$, 'message-rate-limit');
select t.guest_send('00000000-0000-0000-0000-00000000000e', 'Başqa IP', 'Başqa IP mesajı burada', 'Digər Qonaq', 'Q 2', 'ip-B');
select t.back();
select t.ok('başqa IP-nin limiti ayrıca hesablanır', (select count(*) from public.staff_messages where sender_name = 'Digər Qonaq') = 1);

delete from public.staff_messages;
select t.as_service();
do $$
begin
  for i in 1..30 loop
    perform t.guest_send('00000000-0000-0000-0000-00000000000e', 'Yük ' || i, 'Alıcı limiti testi', 'Qonaq ' || i, 'Q ' || i, 'ip-yuk-' || i);
  end loop;
end $$;
select t.throws_msg('müxtəlif IP-lərdən bir əməkdaşa saatda 30-dan çox qonaq mesajı gedə bilmir',
  $q$select t.guest_send('00000000-0000-0000-0000-00000000000e', 'Artıq', 'Alıcı limiti testi', 'Yeni Qonaq', 'Q 99', 'ip-yeni')$q$, 'message-rate-limit');
select t.back();

delete from public.staff_messages;
select t.as_service();
do $$
begin
  for i in 1..5 loop
    perform t.guest_send('00000000-0000-0000-0000-00000000000e', 'Tək IP ' || i, 'Tək IP limiti testi', 'Spam ' || i, 'S ' || i, 'ip-spam');
  end loop;
  for i in 1..5 loop
    perform t.guest_send('00000000-0000-0000-0000-00000000000e', 'Digər IP ' || i, 'Digər IP-lərin limiti testi', 'Normal ' || i, 'N ' || i, 'ip-normal-' || i);
  end loop;
end $$;
select t.back();
select t.ok('bir IP-nin spamı digər IP-lərin alıcıya yazmasını bloklamır',
  (select count(*) from public.staff_messages where sender_id is null) = 10);
delete from public.staff_messages;

select t.as_user('00000000-0000-0000-0000-00000000000a');
select public.send_staff_message('00000000-0000-0000-0000-00000000000e', 'Doğrulanmış', 'Girişli tələbə mesajı', 'Saxta', 'Saxta');
select t.back();
select t.ok('girişli göndərənin mesajı təsdiqlənmiş (sender_verified), qonaq mesajı təsdiqlənməmiş sayılır',
  exists (select 1 from public.staff_messages where subject = 'Doğrulanmış' and sender_verified)
  and not exists (select 1 from public.staff_messages where sender_id is null and sender_verified));
select t.as_service();
select t.guest_send('00000000-0000-0000-0000-00000000000e', 'Təsdiqsiz', 'Qonaq mesajı təsdiq testi', 'Qonaq Ad', 'Q 1', 'ip-verify');
select t.back();
select t.ok('qonaq mesajı sender_verified = false ilə yazılır',
  exists (select 1 from public.staff_messages where subject = 'Təsdiqsiz' and sender_id is null and not sender_verified));
select t.as_user('00000000-0000-0000-0000-00000000000e');
select t.ok('əməkdaş sender_verified sahəsini oxuyur', t.cnt('select 1 from public.staff_messages where sender_verified is not null') = 2);
select t.throws('əməkdaş sender_verified-i dəyişə bilmir', $q$update public.staff_messages set sender_verified = true$q$, '42501');
select t.back();

delete from public.notifications where user_id = '00000000-0000-0000-0000-00000000000e';
delete from public.staff_messages;
select t.as_service();
do $$
begin
  for i in 1..4 loop
    perform t.guest_send('00000000-0000-0000-0000-00000000000e', 'Bildiriş ' || i, 'Bildiriş birləşdirmə testi', 'Eyni Qonaq', 'Q 1', 'ip-notify');
  end loop;
end $$;
select t.guest_send('00000000-0000-0000-0000-00000000000e', 'Başqa IP bildiriş', 'Başqa IP bildiriş testi', 'Başqa Qonaq', 'Q 2', 'ip-notify-2');
select t.back();
select t.ok('eyni IP-dən ardıcıl qonaq mesajları üçün yalnız bir bildiriş yaranır, başqa IP-dən yeni bildiriş gəlir',
  (select count(*) from public.notifications where user_id = '00000000-0000-0000-0000-00000000000e' and kind = 'message') = 2);
select t.ok('qonaq bildirişinin başlığı mesajın təsdiqlənməmiş olduğunu göstərir',
  exists (select 1 from public.notifications where user_id = '00000000-0000-0000-0000-00000000000e' and title like '%təsdiqlənməmiş qonaq mesajı%'));
delete from public.staff_messages;

-- Əməkdaşın hesabı downgrade olunarsa yeni mesaj qəbul etmir
update public.profiles set role = 'student' where id = '00000000-0000-0000-0000-00000000000e';
select t.as_user('00000000-0000-0000-0000-00000000000a');
select t.throws('rolu artıq admin/editor olmayan hesaba mesaj göndərmək olmaz',
  $q$select public.send_staff_message('00000000-0000-0000-0000-00000000000e', 'Mövzu', 'Mesaj mətni')$q$, '23514');
select t.back();
update public.profiles set role = 'editor' where id = '00000000-0000-0000-0000-00000000000e';

-- ---------- Material mətn parçaları və AI axtarışı (20261009000001_material_chunks.sql)
select t.back();
insert into public.materials (id, title, subject, url) values
  ('00000000-0000-0000-0000-0000000000c1', 'Sosial işçinin etik kodeksi', 'Sosial iş', 'https://e.com/c1'),
  ('00000000-0000-0000-0000-0000000000c2', 'Linkli material', 'Psixologiya', 'https://e.com/c2');
insert into public.material_chunks (material_id, chunk_index, page, content) values
  ('00000000-0000-0000-0000-0000000000c1', 0, 3, 'Sosial işçinin etik prinsipləri: məxfilik, hörmət və ədalət.'),
  ('00000000-0000-0000-0000-0000000000c1', 1, 4, 'Tamamilə başqa mövzu: kompüter şəbəkələri və protokollar.');

select t.ok('az_fold Azərbaycan hərflərini ASCII-yə endirir',
  public.az_fold('İŞÇİ Əhəmiyyət ığüöçş') = 'isci ehemiyyet iguocs' and public.az_fold(null) = '');

select t.as_user(null);
select t.ok('anon parçaları oxuya bilir (materials kimi ictimai)',
  (select count(*) from public.material_chunks) = 2);
select t.ok('axtarış: sual sözlərinin köklərinə görə doğru parça və səhifə birinci gəlir',
  (select page from public.search_material_chunks('Sosial işçinin etik prinsipləri hansılardır?') limit 1) = 3);
select t.ok('axtarış diakritiksiz yazılışa da işləyir',
  (select count(*) from public.search_material_chunks('isci etik prinsipler') where material_id = '00000000-0000-0000-0000-0000000000c1') = 1);
select t.ok('mətni olmayan (keçid) material ad/fənn üzrə tapılır',
  (select count(*) from public.search_material_chunks('psixologiya') where material_id = '00000000-0000-0000-0000-0000000000c2' and chunk_index = 0) = 1);
select t.ok('uyğunsuz, boş və null sorğu heç nə qaytarmır',
  (select count(*) from public.search_material_chunks('zzzzqqq')) = 0
  and (select count(*) from public.search_material_chunks('') ) = 0
  and (select count(*) from public.search_material_chunks(null)) = 0);
select t.ok('nəticə sayı match_count ilə (max 10) məhdudlaşır',
  (select count(*) from public.search_material_chunks('sosial etik prinsiplər mövzu şəbəkələri psixologiya', 1)) = 1
  and (select count(*) from public.search_material_chunks('sosial', 1000)) <= 10);
select t.throws('anon parça əlavə edə bilmir',
  $q$insert into public.material_chunks (material_id, chunk_index, content) values ('00000000-0000-0000-0000-0000000000c1', 9, 'x')$q$, '42501');
select t.throws('anon parça silə bilmir', 'delete from public.material_chunks', '42501');
select t.back();

select t.as_user('00000000-0000-0000-0000-00000000000e');
select t.throws('hətta redaktor da parça əlavə edə bilmir (yalnız service_role skripti)',
  $q$insert into public.material_chunks (material_id, chunk_index, content) values ('00000000-0000-0000-0000-0000000000c1', 9, 'x')$q$, '42501');
select t.throws('redaktor parçanı dəyişə bilmir', $q$update public.material_chunks set content = 'hack'$q$, '42501');
select t.back();

select t.throws('boş mətnli parça rədd edilir',
  $q$insert into public.material_chunks (material_id, chunk_index, content) values ('00000000-0000-0000-0000-0000000000c1', 9, '')$q$, '23514');
select t.throws('eyni materialda təkrar chunk_index rədd edilir',
  $q$insert into public.material_chunks (material_id, chunk_index, content) values ('00000000-0000-0000-0000-0000000000c1', 0, 'təkrar')$q$, '23505');
delete from public.materials where id = '00000000-0000-0000-0000-0000000000c1';
select t.ok('material silinəndə parçaları da silinir (cascade)', (select count(*) from public.material_chunks) = 0);
delete from public.materials where id = '00000000-0000-0000-0000-0000000000c2';

-- ---------- Bildiriş çatdırılması (20261121000005_notifications_delivered_at.sql)
select public.push_notification('00000000-0000-0000-0000-00000000000a', 'system', 'Çatdırılma testi', 'x', '/dashboard');
select t.ok('yeni bildirişdə delivered_at boşdur', exists (select 1 from public.notifications where title = 'Çatdırılma testi' and delivered_at is null));
select t.as_user('00000000-0000-0000-0000-00000000000a');
select t.throws('istifadəçi delivered_at-i dəyişə bilmir', $q$update public.notifications set delivered_at = now() where title = 'Çatdırılma testi'$q$, '42501');
select t.back();
grant select, update on public.notifications to service_role;
select t.as_service();
select t.ok('service_role bildirişi bir dəfə claim edir', t.affected($q$update public.notifications set delivered_at = now() where title = 'Çatdırılma testi' and delivered_at is null$q$) = 1);
select t.ok('ikinci claim heç bir sətri dəyişmir (dublikat qarşısı)', t.affected($q$update public.notifications set delivered_at = now() where title = 'Çatdırılma testi' and delivered_at is null$q$) = 0);
select t.back();
delete from public.notifications where title = 'Çatdırılma testi';

-- ---------- Qeydiyyat domen məhdudiyyəti (20261121000003_email_domain_allowlist.sql)
select t.ok('app.allowed_email_domains boşdursa istənilən domen qəbul edilir', public.email_domain_allowed('x@istenilen.com'));
select set_config('app.allowed_email_domains', 'College.az, student.college.az', true);
select t.ok('siyahıdakı domen qəbul edilir (registr nəzərə alınmır)', public.email_domain_allowed('Ali@COLLEGE.az') and public.email_domain_allowed('b@student.college.az'));
select t.ok('siyahıda olmayan, alt və oxşar domenlər rədd edilir',
  not public.email_domain_allowed('a@gmail.com') and not public.email_domain_allowed('a@mail.college.az')
  and not public.email_domain_allowed('a@college.az.evil.com') and not public.email_domain_allowed('yoxdur') and not public.email_domain_allowed(null));
select t.throws_msg('handle_new_user icazəsiz domendə qeydiyyatı rədd edir',
  $q$insert into auth.users (id, email, raw_user_meta_data) values ('00000000-0000-0000-0000-0000000000d1', 'x@gmail.com', '{"first_name":"X","last_name":"Y"}')$q$, 'email-domain-not-allowed');
insert into auth.users (id, email, raw_user_meta_data) values ('00000000-0000-0000-0000-0000000000d2', 'ok@college.az', '{"first_name":"Ok","last_name":"Y"}');
select t.ok('icazəli domen üçün profil yaranır, icazəsiz üçün yaranmır',
  exists (select 1 from public.profiles where id = '00000000-0000-0000-0000-0000000000d2')
  and not exists (select 1 from public.profiles where id = '00000000-0000-0000-0000-0000000000d1'));
delete from auth.users where id = '00000000-0000-0000-0000-0000000000d2';
select set_config('app.allowed_email_domains', '', true);
select t.as_user(null);
select t.throws('anon email_domain_allowed funksiyasını çağıra bilmir', $q$select public.email_domain_allowed('a@b.az')$q$, '42501');
select t.back();

-- ---------- Kollokvium (20261123000001_colloquium.sql)
-- Bu bölmə üçün ayrıca tələbələr (əvvəlki testlər a/b profillərinin adını dəyişir): a1 qrupu olan, b1 qrupu olmayan
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a1', 'ck-a@test.az', '{"first_name":"Aysel","last_name":"Əliyeva","specialty":"Sİ","group":"Sİ26/01SB"}'),
  ('00000000-0000-0000-0000-0000000000b1', 'ck-b@test.az', '{"first_name":"Bəhruz","last_name":"Quliyev"}');
select t.ok('_ck_fold: Azərbaycan hərfləri, registr və boşluqlar eyni sayılır',
  public._ck_fold('  ƏLİYEVA   Aysel ') = 'eliyeva aysel' and public._ck_fold('Əliyeva Könül') = public._ck_fold('ELIYEVA KONUL'));
select t.ok('_ck_group_key: Sİ26-01SB, Sİ26/01SB və boşluqlu yazılış eynidir',
  public._ck_group_key('Sİ26-01SB') = public._ck_group_key('Sİ26/01SB') and public._ck_group_key(' sI26-01sb ') = public._ck_group_key('Sİ26/01SB'));

select t.as_user(null);
select t.throws('anon kollokvium dərc edə bilmir', $q$select public.publish_colloquium('x', null, null, '[]'::jsonb)$q$, '42501');
select t.throws('anon my_colloquium çağıra bilmir', $q$select public.my_colloquium()$q$, '42501');
select t.throws('anon kollokvium cədvəllərini oxuya bilmir', $q$select 1 from public.colloquium_entries$q$, '42501');
select t.back();

select t.as_user('00000000-0000-0000-0000-0000000000a1');
select t.throws('tələbə kollokvium dərc edə bilmir',
  $q$select public.publish_colloquium('x', null, null, '[{"name":"Aaa Bbb","grp":"G","subject":"S","status":"pending"}]'::jsonb)$q$, '42501');
select t.ok('aktiv sessiya yoxdursa my_colloquium boş cavab qaytarır', (public.my_colloquium() -> 'session') = 'null'::jsonb);
select t.back();

select t.as_user('00000000-0000-0000-0000-00000000000c');
select t.throws('boş sətir siyahısı rədd edilir', $q$select public.publish_colloquium('x', null, null, '[]'::jsonb)$q$, 'P0001');
select t.throws_msg('tarixli status tarixsiz rədd edilir',
  $q$select public.publish_colloquium('x', null, null, '[{"name":"Aaa Bbb","grp":"G","subject":"S","status":"scheduled"}]'::jsonb)$q$, 'invalid-colloquium');
select t.throws_msg('tarixsiz status tarixlə rədd edilir',
  $q$select public.publish_colloquium('x', null, null, '[{"name":"Aaa Bbb","grp":"G","subject":"S","status":"pending","exam_date":"2026-11-20"}]'::jsonb)$q$, 'invalid-colloquium');
select t.throws_msg('yanlış saat rədd edilir',
  $q$select public.publish_colloquium('x', null, null, '[{"name":"Aaa Bbb","grp":"G","subject":"S","status":"scheduled","exam_date":"2026-11-20","start_time":"9:5"}]'::jsonb)$q$, 'invalid-colloquium');
select t.throws_msg('boş ad rədd edilir',
  $q$select public.publish_colloquium('   ', null, null, '[{"name":"Aaa Bbb","grp":"G","subject":"S","status":"pending"}]'::jsonb)$q$, 'invalid-colloquium');
select t.ok('uğursuz dərc heç nə yazmır', t.cnt('select 1 from public.colloquium_sessions') = 0 and t.cnt('select 1 from public.colloquium_entries') = 0);

select public.publish_colloquium('I kollokvium', 'fayl.xlsx', 'Qeyd', $j$[
  {"name":"Əliyeva Aysel Rəşad","grp":"Sİ26-01SB","subject":"Sosial iş","shift":1,"status":"scheduled","exam_date":"2026-11-20","start_time":"09:25","end_time":"09:40","format":"Test"},
  {"name":"ƏLİYEVA AYSEL Rəşad","grp":"Sİ26/01SB","subject":"Etika","shift":1,"status":"teacher","message":"II kollokvium müəllim tərəfindən keçiriləcək","format":"Yazılı"},
  {"name":"Əliyeva Aysella Nicat","grp":"Sİ26/01SB","subject":"Sosial iş","shift":1,"status":"scheduled","exam_date":"2026-11-20","start_time":"09:50","end_time":"10:05","format":"Test"},
  {"name":"Əliyeva Aysel Rəşad","grp":"Sİ26-02SB","subject":"Başqa qrupun fənni","shift":1,"status":"pending"},
  {"name":"Quliyev Bəhruz Elmar","grp":"Sİ26-01SB","subject":"Sosial iş","shift":1,"status":"scheduled","exam_date":"2026-11-20","start_time":"09:25","end_time":"09:40","format":"Test"}
]$j$::jsonb);
select t.ok('dərc: sessiya aktivdir, say və tarixlər hesablanıb',
  (select is_active and entry_count = 5 and student_count = 4 and group_count = 2 and first_date = '2026-11-20' and last_date = '2026-11-20'
     and groups = array['Sİ26/01SB', 'Sİ26/02SB'] from public.colloquium_sessions where title = 'I kollokvium'));
select t.ok('admin sətirləri birbaşa oxuyur', t.cnt('select 1 from public.colloquium_entries') = 5);
select t.ok('admin axtarışı: ad açarı ilə ilike işləyir', t.cnt($q$select 1 from public.colloquium_entries where student_key ilike '%aysel%'$q$) = 4);
select t.back();

select t.as_user('00000000-0000-0000-0000-0000000000a1');
select t.ok('tələbə birbaşa cədvəldən oxuya bilmir (RLS)', t.cnt('select 1 from public.colloquium_entries') = 0 and t.cnt('select 1 from public.colloquium_sessions') = 0);
select t.throws('tələbə cədvələ yaza bilmir',
  $q$insert into public.colloquium_entries (session_id, student_name, student_key, group_code, group_key, subject, status) values ((select id from public.colloquium_sessions limit 1), 'Xxx Yyy', 'xxx yyy', 'G', 'g', 'S', 'pending')$q$, '42501');
select t.ok('tələbə yalnız öz iki sətrini görür (qrup -/ və registr fərqinə baxmayaraq)',
  jsonb_array_length(public.my_colloquium() -> 'mine') = 2
  and (public.my_colloquium() -> 'mine' -> 0 ->> 'subject') = 'Sosial iş'
  and (public.my_colloquium() -> 'mine' -> 0 ->> 'date') = '2026-11-20'
  and (public.my_colloquium() -> 'mine' -> 0 ->> 'start') = '09:25'
  and (public.my_colloquium() -> 'mine' -> 1 ->> 'status') = 'teacher');
select t.ok('ad prefiksi başqa tələbəni gətirmir (Aysel ≠ Aysella), başqa qrupun sətri gəlmir',
  not (public.my_colloquium() -> 'mine')::text like '%Aysella%' and not (public.my_colloquium() -> 'mine')::text like '%Başqa qrupun%');
select t.ok('qrup cədvəli yalnız ümumi məlumatdır: tələbə adı yoxdur, sətir sayı düzgündür',
  jsonb_array_length(public.my_colloquium() -> 'group') = 2
  and public.my_colloquium()::text not like '%Aysella%' and public.my_colloquium()::text not like '%Quliyev%'
  and (select (e ->> 'students')::int from jsonb_array_elements(public.my_colloquium() -> 'group') e where e ->> 'subject' = 'Sosial iş') = 3);
select t.back();

select t.as_user('00000000-0000-0000-0000-0000000000b1');
select t.ok('qrupu olmayan istifadəçi avtomatik tapılmır: özünü seçməlidir, heç bir ad və vaxt görmür',
  (public.my_colloquium() -> 'identity' ->> 'state') = 'choose'
  and jsonb_array_length(public.my_colloquium() -> 'mine') = 0 and jsonb_array_length(public.my_colloquium() -> 'group') = 0
  and public.my_colloquium() -> 'groups' = '["Sİ26/01SB", "Sİ26/02SB"]'::jsonb
  and (public.my_colloquium() -> 'defaults' ->> 'query') = 'Quliyev'
  and public.my_colloquium()::text not like '%Elmar%' and public.my_colloquium()::text not like '%Aysel%');
select t.back();

-- ---------- Kollokvium (20261123000002_colloquium_students.sql): tələbə siyahısı, dəqiq uyğunlaşdırma
select t.as_user('00000000-0000-0000-0000-00000000000c');
select t.ok('dərc tələbə siyahısını yazır: hər (qrup, ad+ata adı) bir sətir',
  t.cnt('select 1 from public.colloquium_students') = 4
  and (select entry_count = 2 and scheduled_count = 1 from public.colloquium_students where student_key = 'eliyeva aysel resad' and group_key = 'si26/01sb'));
select t.ok('avtomatik əlaqə yalnız profil ad+qrupu qrupda təkdirsə qurulub (manual=false)',
  t.cnt($q$select 1 from public.colloquium_links where user_id = '00000000-0000-0000-0000-0000000000a1' and manual = false and student_key = 'eliyeva aysel resad'$q$) = 1);
select t.back();

select t.as_user('00000000-0000-0000-0000-0000000000a1');
select t.ok('tələbə siyahı və əlaqə cədvəllərini oxuya bilmir (RLS)', t.cnt('select 1 from public.colloquium_students') = 0 and t.cnt('select 1 from public.colloquium_links') = 0);
select t.throws('tələbə admin siyahısını çağıra bilmir', $q$select public.colloquium_roster_admin((select id from public.colloquium_sessions limit 1), null, null)$q$, '42501');
select t.throws('tələbə admin sıfırlamasını çağıra bilmir', $q$select public.admin_unlink_colloquium_student('x', 'y')$q$, '42501');
select t.back();
select t.as_user(null);
select t.throws('anon axtarış edə bilmir', $q$select public.search_colloquium_students('Sİ26/01SB', 'eliyeva')$q$, '42501');
select t.throws('anon özünü seçə bilmir', $q$select public.link_colloquium_student(1)$q$, '42501');
select t.throws('anon sıfırlaya bilmir', $q$select public.reset_colloquium_student()$q$, '42501');
select t.back();

-- Eyni qrupda eyni soyad+ad, fərqli ata adı: heç kim digərinin vaxtını görməməlidir
select t.as_user('00000000-0000-0000-0000-00000000000c');
select public.publish_colloquium('Dublikat testi', null, null, $j$[
  {"name":"Əliyeva Aysel Rəşad","grp":"Sİ26-01SB","subject":"Fənn A","status":"scheduled","exam_date":"2026-11-24","start_time":"10:00","end_time":"10:45"},
  {"name":"Əliyeva Aysel Elçin","grp":"Sİ26-01SB","subject":"Fənn A","status":"scheduled","exam_date":"2026-11-25","start_time":"11:00","end_time":"11:45"},
  {"name":"Əliyeva Aysel Elçin","grp":"Sİ26-01SB","subject":"Fənn B","status":"pending"},
  {"name":"Quliyev Bəhruz Elmar","grp":"Sİ26-01SB","subject":"Fənn A","status":"pending"}
]$j$::jsonb);
select t.back();

select t.as_user('00000000-0000-0000-0000-0000000000a1');
select t.ok('əlaqə saxlanılıb: yeni cədvəldə həmin ata adlı tələbə var → o göstərilir (Rəşad)',
  (public.my_colloquium() -> 'identity' ->> 'state') = 'matched' and (public.my_colloquium() -> 'identity' ->> 'name') = 'Əliyeva Aysel Rəşad'
  and (public.my_colloquium() -> 'mine' -> 0 ->> 'date') = '2026-11-24' and jsonb_array_length(public.my_colloquium() -> 'mine') = 1);
select t.ok('axtarış: qrupda eyni ad-soyadlı iki tələbə ata adı ilə ayrılır, yazılış fərqi (registr, Ə→E, artıq boşluq) əhəmiyyətsizdir',
  jsonb_array_length(public.search_colloquium_students('Sİ26-01SB', '  ELIYEVA   aysel ')) = 2);
select t.ok('axtarış: 3 hərfdən qısa sorğu və başqa qrup boş qaytarır',
  public.search_colloquium_students('Sİ26/01SB', 'el') = '[]'::jsonb and public.search_colloquium_students('Sİ26/02SB', 'eliyeva') = '[]'::jsonb);
select public.link_colloquium_student((select (e ->> 'id')::bigint from jsonb_array_elements(public.search_colloquium_students('Sİ26/01SB', 'eliyeva')) e where e ->> 'name' like '%Elçin'));
select t.ok('seçimdən sonra yalnız Elçin-in sətirləri: Rəşad-ın tarixi (24.11) görünmür',
  (public.my_colloquium() -> 'identity' ->> 'state') = 'matched' and (public.my_colloquium() -> 'identity' ->> 'manual') = 'true'
  and (public.my_colloquium() -> 'identity' ->> 'name') = 'Əliyeva Aysel Elçin'
  and jsonb_array_length(public.my_colloquium() -> 'mine') = 2
  and public.my_colloquium() -> 'mine' ->> 0 like '%2026-11-25%' and not (public.my_colloquium() -> 'mine')::text like '%2026-11-24%');
select t.ok('qrup cədvəli yenə də ad göstərmir',
  public.my_colloquium() -> 'group' = public.my_colloquium() -> 'group' and not (public.my_colloquium() -> 'group')::text like '%Aysel%'
  and not (public.my_colloquium() -> 'group')::text like '%Bəhruz%');
select t.throws('olmayan tələbə id-si seçilə bilmir', $q$select public.link_colloquium_student(-1)$q$, 'P0002');
select t.back();

select t.as_user('00000000-0000-0000-0000-00000000000c');
select t.ok('admin siyahısı: 3 tələbə, 2-si eyni ad-soyadlı, 1 hesab bağlıdır',
  (public.colloquium_roster_admin((select id from public.colloquium_sessions where is_active), null, null) -> 'stats') = '{"total": 3, "linked": 1, "sameName": 2}'::jsonb);
select t.ok('admin süzgəci: yalnız eyni ad-soyadlılar, qrup və ad üzrə axtarış',
  jsonb_array_length(public.colloquium_roster_admin((select id from public.colloquium_sessions where is_active), null, null, 'same') -> 'rows') = 2
  and jsonb_array_length(public.colloquium_roster_admin((select id from public.colloquium_sessions where is_active), 'Sİ26-01SB', 'QULIYEV') -> 'rows') = 1
  and jsonb_array_length(public.colloquium_roster_admin((select id from public.colloquium_sessions where is_active), 'Sİ26/02SB', null) -> 'rows') = 0);
select t.ok('admin süzgəci: hesabı bağlanmayanlar',
  jsonb_array_length(public.colloquium_roster_admin((select id from public.colloquium_sessions where is_active), null, null, 'unlinked') -> 'rows') = 2);
select t.ok('admin əlaqəni sıfırlayır: 1 hesab', public.admin_unlink_colloquium_student('si26/01sb', 'eliyeva aysel elcin') = 1);
select t.back();

select t.as_user('00000000-0000-0000-0000-0000000000a1');
select t.ok('sıfırlanandan sonra tələbə yenidən seçim ekranı görür (iki eyni ad)', (public.my_colloquium() -> 'identity' ->> 'state') = 'choose');
select t.back();

-- Köhnə sessiyaya qayıt: ad+qrup təkdir, amma «bu mən deyiləm» dedikdən sonra avtomatik uyğunlaşma işləmir
select t.as_user('00000000-0000-0000-0000-00000000000c');
select public.activate_colloquium_session((select id from public.colloquium_sessions where title = 'I kollokvium'));
select public.delete_colloquium_session((select id from public.colloquium_sessions where title = 'Dublikat testi'));
select t.back();
select t.as_user('00000000-0000-0000-0000-0000000000a1');
select public.link_colloquium_student((select (e ->> 'id')::bigint from jsonb_array_elements(public.search_colloquium_students('Sİ26/01SB', 'aysella')) e limit 1));
select t.ok('əl ilə seçim avtomatik uyğunlaşmanı üstələyir (Aysella Nicat)', (public.my_colloquium() -> 'identity' ->> 'name') = 'Əliyeva Aysella Nicat');
select public.reset_colloquium_student();
select t.ok('«bu mən deyiləm»: ad+qrup tək olsa belə avtomatik uyğunlaşma dayandırılır',
  (public.my_colloquium() -> 'identity' ->> 'state') = 'choose' and jsonb_array_length(public.my_colloquium() -> 'mine') = 0);
select public.link_colloquium_student((select (e ->> 'id')::bigint from jsonb_array_elements(public.search_colloquium_students('Sİ26/01SB', 'rəşad')) e limit 1));
select t.ok('düzgün tələbə seçildikdən sonra 2 sətir görünür', (public.my_colloquium() -> 'identity' ->> 'name') = 'Əliyeva Aysel Rəşad' and jsonb_array_length(public.my_colloquium() -> 'mine') = 2);
select t.back();

-- yeni dərc əvvəlkini əvəz edir; köhnə tarixçədə qalır, bərpa və silmə qaydaları
select t.as_user('00000000-0000-0000-0000-00000000000c');
select public.publish_colloquium('II kollokvium', null, null, '[{"name":"Əliyeva Aysel Rəşad","grp":"Sİ26/01SB","subject":"Yeni fənn","status":"pending"}]'::jsonb);
select t.ok('yalnız bir aktiv sessiya var, köhnə qalır',
  t.cnt('select 1 from public.colloquium_sessions where is_active') = 1 and t.cnt('select 1 from public.colloquium_sessions') = 2
  and (select title from public.colloquium_sessions where is_active) = 'II kollokvium');
select t.throws('aktiv sessiya silinə bilmir', $q$select public.delete_colloquium_session((select id from public.colloquium_sessions where is_active))$q$, 'P0002');
select t.throws('olmayan sessiya bərpa olunmur', $q$select public.activate_colloquium_session('00000000-0000-0000-0000-000000000000')$q$, 'P0002');
select public.activate_colloquium_session((select id from public.colloquium_sessions where title = 'I kollokvium'));
select t.ok('bərpa: I kollokvium yenidən aktivdir', (select title from public.colloquium_sessions where is_active) = 'I kollokvium');
select public.delete_colloquium_session((select id from public.colloquium_sessions where title = 'II kollokvium'));
select t.ok('aktiv olmayan sessiya silinir və sətirləri cascade ilə gedir',
  t.cnt('select 1 from public.colloquium_sessions') = 1 and t.cnt($q$select 1 from public.colloquium_entries where subject = 'Yeni fənn'$q$) = 0);
select t.back();

select t.as_user('00000000-0000-0000-0000-0000000000a1');
select t.throws('tələbə sessiya silə bilmir', $q$select public.delete_colloquium_session((select id from public.colloquium_sessions limit 1))$q$, '42501');
select t.throws('tələbə sessiya bərpa edə bilmir', $q$select public.activate_colloquium_session('00000000-0000-0000-0000-000000000000')$q$, '42501');
select t.back();

-- ---------- Kollokvium (20261123000004_colloquium_admin_edit.sql): admin sətir redaktəsi / silmə
select t.as_user('00000000-0000-0000-0000-0000000000a1');
select t.throws('tələbə sətri redaktə edə bilmir', $q$select public.admin_update_colloquium_entry(1, 'pending', null, null, null, null, null)$q$, '42501');
select t.throws('tələbə sətri silə bilmir', $q$select public.admin_delete_colloquium_entry(1)$q$, '42501');
select t.back();
select t.as_user(null);
select t.throws('anon sətri redaktə edə bilmir', $q$select public.admin_update_colloquium_entry(1, 'pending', null, null, null, null, null)$q$, '42501');
select t.back();

select t.as_user('00000000-0000-0000-0000-00000000000c');
select t.throws_msg('redaktə: tarixli status tarixsiz rədd edilir',
  $q$select public.admin_update_colloquium_entry((select min(id) from public.colloquium_entries), 'scheduled', null, null, null, null, null)$q$, 'invalid-colloquium');
select t.throws_msg('redaktə: tarixsiz status saatla rədd edilir',
  $q$select public.admin_update_colloquium_entry((select min(id) from public.colloquium_entries), 'pending', null, '09:00', '10:00', null, null)$q$, 'invalid-colloquium');
select t.throws_msg('redaktə: yalnız başlanğıc saatı rədd edilir',
  $q$select public.admin_update_colloquium_entry((select min(id) from public.colloquium_entries), 'scheduled', '2026-11-22', '09:00', null, null, null)$q$, 'invalid-colloquium');
select t.throws_msg('redaktə: başlanğıc ≥ son saat rədd edilir',
  $q$select public.admin_update_colloquium_entry((select min(id) from public.colloquium_entries), 'scheduled', '2026-11-22', '10:00', '09:00', null, null)$q$, 'invalid-colloquium');
select t.throws('redaktə: olmayan sətir', $q$select public.admin_update_colloquium_entry(-1, 'pending', null, null, null, null, null)$q$, 'P0002');

-- bir sətir: Quliyev-in tarixli fənni «tarix yoxdur» olur
select t.ok('redaktə: bir sətir yenilənir (1)',
  public.admin_update_colloquium_entry((select id from public.colloquium_entries where student_name like 'Quliyev%'), 'pending', null, null, null, null, null) = 1);
select t.ok('redaktə: tarix/saat təmizlənib, tələbənin tarixli sayı 0-dır',
  (select status = 'pending' and exam_date is null and start_time is null and end_time is null from public.colloquium_entries where student_name like 'Quliyev%')
  and (select scheduled_count = 0 from public.colloquium_students where student_name like 'Quliyev%'));

-- qrup + fənn üzrə hamısı: Sİ26/01SB «Sosial iş» (3 tələbə)
select t.ok('redaktə: eyni qrup+fənn üzrə 3 sətir yenilənir',
  public.admin_update_colloquium_entry((select id from public.colloquium_entries where student_name like 'Əliyeva Aysella%'), 'scheduled', '2026-11-22', '10:00', '10:30', ' Yazılı ', null, true) = 3);
select t.ok('redaktə: hamısında yeni tarix/saat/format, başqa qrup toxunulmaz',
  t.cnt($q$select 1 from public.colloquium_entries where group_key = 'si26/01sb' and subject = 'Sosial iş' and exam_date = '2026-11-22' and start_time = '10:00' and end_time = '10:30' and format = 'Yazılı'$q$) = 3
  and t.cnt($q$select 1 from public.colloquium_entries where group_key = 'si26/02sb' and status = 'pending'$q$) = 1);
select t.ok('redaktə: sessiya tarix aralığı yenidən hesablanıb',
  (select first_date = '2026-11-22' and last_date = '2026-11-22' and entry_count = 5 from public.colloquium_sessions where is_active));

-- silmə: Quliyev-in tək sətri → tələbə siyahıdan çıxır
select public.admin_delete_colloquium_entry((select id from public.colloquium_entries where student_name like 'Quliyev%'));
select t.ok('silmə: say azalır və başqa sətri olmayan tələbə siyahıdan çıxır',
  (select entry_count = 4 and student_count = 3 from public.colloquium_sessions where is_active)
  and t.cnt($q$select 1 from public.colloquium_students where student_name like 'Quliyev%'$q$) = 0);
select t.throws('silmə: olmayan sətir', $q$select public.admin_delete_colloquium_entry(-1)$q$, 'P0002');
select t.back();

-- tarixçə: aktivdən başqa son 5 sessiya
select t.as_user('00000000-0000-0000-0000-00000000000c');
select public.publish_colloquium('S' || g, null, null, '[{"name":"Aaa Bbb","grp":"G1","subject":"S","status":"pending"}]'::jsonb) from generate_series(1, 8) g;
select t.ok('tarixçə məhduddur: 1 aktiv + ən çox 5 köhnə', t.cnt('select 1 from public.colloquium_sessions') <= 6 and t.cnt('select 1 from public.colloquium_sessions where is_active') = 1);
select t.back();
delete from public.colloquium_sessions;
delete from auth.users where id in ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1');

-- ---------- Cascade
delete from auth.users where id = '00000000-0000-0000-0000-00000000000a';
select t.ok('istifadəçi silinəndə profil və şəxsi məlumatlar cascade ilə silinir',
  (select count(*) from public.profiles where id = '00000000-0000-0000-0000-00000000000a') = 0
  and (select count(*) from public.personal_notes) = 0
  and (select count(*) from public.saved_materials) = 0
  and (select count(*) from public.event_registrations) = 0);

rollback;
-- ---------- Qeydiyyat siyahısı (20261127000001_student_roster.sql)
insert into public.student_roster (full_name, full_key, group_code, group_key) values
  ('Gəraylı Fəqan Sadiq', public._ck_fold('Gəraylı Fəqan Sadiq'), 'KŞATS25-01SB', public._ck_group_key('KŞATS25-01SB'));
select t.ok('siyahı: ad+soyad+qrup uyğundur (ata adı, hərf fərqi və - / fərqi nəzərə alınmır)',
  public.student_roster_allows('FEQAN', 'geraylı', 'KŞATS25/01SB') and public.student_roster_allows('Fəqan', 'Gəraylı', 'ksats25-01sb'));
select t.ok('siyahı: səhv qrup, səhv ad və ya qısa ad rədd edilir',
  not public.student_roster_allows('Fəqan', 'Gəraylı', 'KŞATS25/02SB') and not public.student_roster_allows('Fəqa', 'Gəraylı', 'KŞATS25/01SB')
  and not public.student_roster_allows('', 'Gəraylı', 'KŞATS25/01SB') and not public.student_roster_allows('Fəqan', 'Gəraylı', null));
select t.throws('siyahı: siyahıda olmayan tələbə qeydiyyatdan keçə bilmir',
  $q$insert into auth.users (email, raw_user_meta_data) values ('r1@test.az', '{"first_name":"Başqa","last_name":"Şəxs","specialty":"KŞATS","group":"KŞATS25/01SB"}')$q$, '42501');
select t.throws('siyahı: qrupsuz qeydiyyat rədd edilir',
  $q$insert into auth.users (email, raw_user_meta_data) values ('r2@test.az', '{"first_name":"Fəqan","last_name":"Gəraylı"}')$q$, '42501');
insert into auth.users (email, raw_user_meta_data) values ('r3@test.az', '{"first_name":"Feqan","last_name":"geraylı","specialty":"KŞATS","group":"KŞATS25/01SB"}');
select t.ok('siyahı: siyahıdakı tələbənin hesabı açılır', exists (select 1 from public.profiles where email = 'r3@test.az' and role = 'student'));
select t.ok('siyahı: profilə siyahıdakı yazılış (Fəqan Gəraylı) yazılır',
  (select first_name || '|' || last_name from public.profiles where email = 'r3@test.az') = 'Fəqan|Gəraylı');
select t.ok('siyahı: qeyd hesaba bağlanır',
  (select claimed_by from public.student_roster where full_key = 'gerayli feqan sadiq') = (select id from auth.users where email = 'r3@test.az'));
select t.throws('siyahı: eyni qeyd ikinci hesaba verilmir',
  $q$insert into auth.users (email, raw_user_meta_data) values ('r4@test.az', '{"first_name":"Fəqan","last_name":"Gəraylı","specialty":"KŞATS","group":"KŞATS25/01SB"}')$q$, '42501');
select t.ok('siyahı: rədd edilən cəhd hesab və profil yaratmır',
  not exists (select 1 from auth.users where email = 'r4@test.az') and not exists (select 1 from public.profiles where email = 'r4@test.az'));
insert into public.student_roster (full_name, full_key, group_code, group_key) values
  ('Əliyev Orxan Rəşid', public._ck_fold('Əliyev Orxan Rəşid'), 'KŞATS25-01SB', public._ck_group_key('KŞATS25-01SB')),
  ('Əliyev Orxan Nazim', public._ck_fold('Əliyev Orxan Nazim'), 'KŞATS25-01SB', public._ck_group_key('KŞATS25-01SB'));
insert into auth.users (email, raw_user_meta_data) values ('r5@test.az', '{"first_name":"Orxan","last_name":"Əliyev","specialty":"KŞATS","group":"KŞATS25/01SB"}');
insert into auth.users (email, raw_user_meta_data) values ('r6@test.az', '{"first_name":"Orxan","last_name":"Əliyev","specialty":"KŞATS","group":"KŞATS25/01SB"}');
select t.throws('siyahı: eyni ad-soyadlı iki tələbədən artıq hesab açıla bilmir',
  $q$insert into auth.users (email, raw_user_meta_data) values ('r7@test.az', '{"first_name":"Orxan","last_name":"Əliyev","specialty":"KŞATS","group":"KŞATS25/01SB"}')$q$, '42501');
select t.ok('siyahı: eyni ad-soyadlı iki tələbə ayrı qeydlərə bağlanır',
  (select count(distinct claimed_by) from public.student_roster where full_key like 'eliyev orxan%' and claimed_by is not null) = 2);
insert into public.student_roster (full_name, full_key, group_code, group_key) values
  ('Hüseynov Elvin Tahir', public._ck_fold('Hüseynov Elvin Tahir'), 'KŞATS25-01SB', public._ck_group_key('KŞATS25-01SB'));
insert into auth.users (email, raw_user_meta_data) values ('r8@test.az', '{"first_name":"Elvin","last_name":"Hüseynov","specialty":"KŞATS","group":"KŞATS25/01SB"}');
select t.throws('siyahı: təsdiqsiz hesab bir saat ərzində qeydi tutub saxlayır',
  $q$insert into auth.users (email, raw_user_meta_data) values ('r9@test.az', '{"first_name":"Elvin","last_name":"Hüseynov","specialty":"KŞATS","group":"KŞATS25/01SB"}')$q$, '42501');
update auth.users set created_at = now() - interval '2 hours' where email = 'r8@test.az';
insert into auth.users (email, raw_user_meta_data) values ('r9@test.az', '{"first_name":"Elvin","last_name":"Hüseynov","specialty":"KŞATS","group":"KŞATS25/01SB"}');
select t.ok('siyahı: köhnəlmiş təsdiqsiz hesab silinir, qeyd yeni hesaba keçir',
  not exists (select 1 from auth.users where email = 'r8@test.az') and exists (select 1 from public.profiles where email = 'r9@test.az'));
update auth.users set created_at = now() - interval '2 hours', email_confirmed_at = now() where email = 'r9@test.az';
select t.throws('siyahı: təsdiqlənmiş hesabın qeydi götürülə bilmir',
  $q$insert into auth.users (email, raw_user_meta_data) values ('r10@test.az', '{"first_name":"Elvin","last_name":"Hüseynov","specialty":"KŞATS","group":"KŞATS25/01SB"}')$q$, '42501');
select t.ok('siyahı: anon və authenticated siyahı yoxlama funksiyasını çağıra bilmir',
  not has_function_privilege('anon', 'public.student_roster_allows(text,text,text)', 'execute')
  and not has_function_privilege('authenticated', 'public.student_roster_allows(text,text,text)', 'execute'));
delete from auth.users where email in ('r3@test.az', 'r5@test.az', 'r6@test.az', 'r9@test.az');
select t.ok('siyahı: hesab silinəndə qeyd azad olur', not exists (select 1 from public.student_roster where claimed_by is not null));
delete from public.student_roster;

\echo 'BÜTÜN RLS TESTLƏRİ KEÇDİ'

begin;
insert into public.student_roster (full_name, full_key, group_code, group_key, email) values
  ('Rzayev Tural Elman', public._ck_fold('Rzayev Tural Elman'), 'KŞATS25-01SB', public._ck_group_key('KŞATS25-01SB'), 'tural@x.az'),
  ('Quliyev Kamran Rauf', public._ck_fold('Quliyev Kamran Rauf'), 'KŞATS25-01SB', public._ck_group_key('KŞATS25-01SB'), null);

select t.throws('e-poçt: rəsmi e-poçtu olan qeyd başqa e-poçtla açılmır',
  $q$insert into auth.users (email, raw_user_meta_data) values ('other@x.az', '{"first_name":"Tural","last_name":"Rzayev","specialty":"KŞATS","group":"KŞATS25/01SB"}')$q$, '42501');
insert into auth.users (email, raw_user_meta_data) values ('Tural@X.az', '{"first_name":"Tural","last_name":"Rzayev","specialty":"KŞATS","group":"KŞATS25/01SB"}');
select t.ok('e-poçt: eyni e-poçtla (registrdən asılı olmayaraq) hesab açılır və kilidlənir',
  exists (select 1 from public.profiles where lower(email) = 'tural@x.az' and identity_locked));
insert into auth.users (email, raw_user_meta_data) values ('k@t.az', '{"first_name":"Kamran","last_name":"Quliyev","specialty":"KŞATS","group":"KŞATS25/01SB"}');
select t.ok('e-poçtsuz qeyd istənilən e-poçtla açılır', exists (select 1 from public.profiles where email = 'k@t.az' and identity_locked));

select t.as_user((select id from auth.users where email = 'k@t.az'));
select t.throws('profil: kilidli tələbə adı dəyişə bilmir',
  $q$update public.profiles set first_name = 'Başqa' where email = 'k@t.az'$q$, '42501');
select t.throws('profil: kilidli tələbə qrupu dəyişə bilmir',
  $q$update public.profiles set specialty = 'KŞATS', group_name = 'KŞATS25/02SB' where email = 'k@t.az'$q$, '42501');
select t.throws('profil: identity_locked bayrağı müştəri tərəfdən dəyişmir',
  $q$update public.profiles set identity_locked = false where email = 'k@t.az'$q$, '42501');
select t.throws('admin RPC: tələbə statistikaya baxa bilmir', $q$select * from public.admin_roster_stats()$q$, '42501');
select t.throws('admin RPC: tələbə qeydi azad edə bilmir', $q$select public.admin_roster_release(1)$q$, '42501');
select t.throws('admin RPC: tələbə qeydi düzəldə bilmir', $q$select public.admin_roster_update(1, 'Ad Soyad', 'X1', null)$q$, '42501');
select t.back();

update public.profiles set role = 'admin' where email = 'Tural@X.az';
select t.as_user((select id from auth.users where email = 'Tural@X.az'));
select t.ok('admin: statistika qrup üzrə sayı qaytarır',
  (select registered from public.admin_roster_stats() where group_code = 'KŞATS25-01SB') = 2);
select public.admin_roster_update((select id from public.student_roster where full_key like 'quliyev kamran%'), 'Quliyev Kamran Rauf oğlu', 'KŞATS25-02SB', null);
select t.back();
select t.ok('admin: qeyd düzəlişi profilə yayılır',
  (select group_name from public.profiles where email = 'k@t.az') = 'KŞATS25/02SB'
  and (select first_name from public.profiles where email = 'k@t.az') = 'Kamran');

select t.as_user((select id from auth.users where email = 'Tural@X.az'));
select public.admin_roster_release((select id from public.student_roster where full_key like 'rzayev tural%'));
select t.back();
select t.ok('admin: azad edilən qeyd hesabdan ayrılır, profil kilidi açılır',
  (select claimed_by from public.student_roster where full_key like 'rzayev tural%') is null
  and not (select identity_locked from public.profiles where email = 'Tural@X.az'));
select t.as_user((select id from auth.users where email = 'Tural@X.az'));
select t.ok('profil: kilidi açılmış hesab adını dəyişə bilir',
  t.affected($q$update public.profiles set first_name = 'Tural2' where email = 'Tural@X.az'$q$) = 1);
select t.back();

insert into public.student_roster (full_name, full_key, group_code, group_key) values
  ('Hacıyev Elçin Samir', public._ck_fold('Hacıyev Elçin Samir'), 'KŞATS25-03SB', public._ck_group_key('KŞATS25-03SB'));
insert into auth.users (email, raw_user_meta_data) values ('g@t.az', '{"first_name":"Elçin","last_name":"Hacıyev","specialty":"KŞATS","group":"KŞATS25/03SB"}');
update public.student_roster set listed = false;
insert into public.student_roster (full_name, full_key, group_code, group_key) values
  ('Quliyev Kamran Rauf oğlu', public._ck_fold('Quliyev Kamran Rauf oğlu'), 'KŞATS26-01SB', public._ck_group_key('KŞATS26-01SB'));
select t.ok('semestr keçidi: köçürmə, məzun və silinən sayları düzgündür',
  (select (moved, graduated, removed) from public.student_roster_carry_over()) = (1::bigint, 1::bigint, 1::bigint));
select t.ok('semestr keçidi: qeyd və profil yeni qrupa keçir',
  (select claimed_by from public.student_roster where group_key = public._ck_group_key('KŞATS26-01SB')) = (select id from auth.users where email = 'k@t.az')
  and (select group_name from public.profiles where email = 'k@t.az') = 'KŞATS26/01SB'
  and not exists (select 1 from public.student_roster where group_key = public._ck_group_key('KŞATS25-02SB')));
select t.ok('semestr keçidi: siyahıdan çıxan hesab qeydi saxlanır (məzun)',
  exists (select 1 from public.student_roster where full_key like 'haciyev elcin%' and claimed_by is not null and not listed));
select t.ok('semestr keçidi: anon və authenticated icra edə bilmir',
  not has_function_privilege('anon', 'public.student_roster_carry_over()', 'execute')
  and not has_function_privilege('authenticated', 'public.student_roster_carry_over()', 'execute'));

select t.as_user(null);
select public.log_registration_rejected('A', 'B', 'KŞATS25/01SB', 'x@y.az');
select t.throws('cəhd jurnalı: anon jurnalı oxuya bilmir', $q$select * from public.student_roster_attempts$q$, '42501');
select t.back();
select t.ok('cəhd jurnalı: anon yazı əlavə edə bilir', (select count(*) from public.student_roster_attempts) = 1);
insert into public.student_roster_attempts (first_name) select 'x' from generate_series(1, 199);
select public.log_registration_rejected('C', 'D', 'KŞATS25/01SB', 'z@y.az');
select t.ok('cəhd jurnalı: saatlıq limit aşıla bilmir', (select count(*) from public.student_roster_attempts) = 200);
rollback;
