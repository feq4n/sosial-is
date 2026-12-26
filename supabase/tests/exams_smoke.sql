\set ON_ERROR_STOP on
begin;
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000e1', 'ex-a@test.az', '{"first_name":"Aysel","last_name":"Sınaqova"}'),
  ('00000000-0000-0000-0000-0000000000e2', 'ex-b@test.az', '{"first_name":"Nigar","last_name":"Sınaqova"}'),
  ('00000000-0000-0000-0000-0000000000e3', 'ex-c@test.az', '{"first_name":"Aysel","last_name":"Sınaqova"}'),
  ('00000000-0000-0000-0000-0000000000ef', 'ex-admin@test.az', '{"first_name":"Test","last_name":"Admin"}');
update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-0000000000ef';
insert into public.student_roster (full_name, full_key, group_code, group_key, claimed_by)
select n, public._ck_fold(n), g, public._ck_group_key(g), u::uuid from (values
  ('Sınaqova Aysel Bir', 'Sİ26/01SB', '00000000-0000-0000-0000-0000000000e1'),
  ('Sınaqova Nigar Bir', 'Sİ26/01SB', '00000000-0000-0000-0000-0000000000e2'),
  ('Sınaqova Nigar İki', 'Sİ26/01SB', null)) v(n, g, u);

select t.as_user(null);
select t.throws('imtahan: anon my_exams çağıra bilmir', $q$select public.my_exams()$q$, '42501');
select t.throws('imtahan: anon cədvəli oxuya bilmir', $q$select 1 from public.exam_entries$q$, '42501');
select t.back();
select t.as_user('00000000-0000-0000-0000-0000000000e1');
select t.throws('imtahan: tələbə dərc edə bilmir', $q$select public.publish_exams('x', null, null, '[]'::jsonb)$q$, '42501');
select t.back();

select t.as_user('00000000-0000-0000-0000-0000000000ef');
select t.throws_msg('imtahan: boş siyahı rədd edilir', $q$select public.publish_exams('x', null, null, '[]'::jsonb)$q$, 'invalid-exams');
select public.publish_exams('Birinci', 'f.xlsx', null, $j$[
  {"name":"Sınaqova Aysel Bir","grp":"Sİ26-01SB","subject":"Etika","exam_date":"2026-12-29","start_time":"09:00","end_time":"11:00","format":"Test","place":"zal"},
  {"name":"Sınaqova Nigar Bir","grp":"Sİ26-01SB","subject":"Fəlsəfə","exam_date":"2026-12-30"},
  {"name":"Sınaqova Nigar İki","grp":"Sİ26-01SB","subject":"Tarix","exam_date":"2026-12-30"}]$j$::jsonb);
select t.ok('imtahan: sayğaclar', (select entry_count = 3 and student_count = 3 and group_count = 1 from public.exam_sessions where is_active));
select t.ok('imtahan: kollokvium cədvəllərinə toxunulmur', t.cnt($q$select 1 from public.colloquium_entries where subject in ('Etika','Tarix')$q$) = 0);
select t.back();

select t.as_user('00000000-0000-0000-0000-0000000000e1');
select t.ok('imtahan: təsdiqdən əvvəl sətirlər görünmür',
  public.my_exams() ->> 'state' = 'matched' and jsonb_array_length(public.my_exams() -> 'items') = 0);
select public.confirm_exam_student();
select t.ok('imtahan: təsdiqdən sonra yalnız öz sətri',
  jsonb_array_length(public.my_exams() -> 'items') = 1 and public.my_exams()::text not like '%Nigar%');
select t.throws('imtahan: təsdiqli seçim dəyişmir', $q$select public.reset_exam_student()$q$, '42501');
select t.ok('imtahan: tələbə cədvəldən birbaşa oxuya bilmir', t.cnt('select 1 from public.exam_entries') = 0);
select t.throws('imtahan: tələbə admin funksiyasını çağıra bilmir', $q$select public.admin_link_exam_student('si26/01sb', 'sinaqova nigar bir', 'ex-a@test.az')$q$, '42501');
select t.back();
select t.as_user('00000000-0000-0000-0000-0000000000e3');
select t.ok('imtahan: uyğunluq yoxdursa tələbə özü seçir',
  public.my_exams() ->> 'state' = 'choose' and jsonb_array_length(public.my_exams() -> 'items') = 0
  and jsonb_array_length(public.search_exam_students('Sİ26/01SB', 'sinaqova')) = 3);
select public.link_exam_student((public.search_exam_students('Sİ26/01SB', 'aysel') -> 0 ->> 'id')::bigint);
select public.confirm_exam_student();
select t.ok('imtahan: seçim və təsdiqdən sonra görünür', jsonb_array_length(public.my_exams() -> 'items') = 1);
select t.back();

select t.as_user('00000000-0000-0000-0000-0000000000ef');
select public.admin_link_exam_student('si26/01sb', 'sinaqova nigar iki', 'ex-b@test.az');
select t.back();
select t.as_user('00000000-0000-0000-0000-0000000000e2');
select t.ok('imtahan: admin bağlantısından sonra düzgün tələbə görünür',
  public.my_exams() -> 'items' -> 0 ->> 'subject' = 'Tarix' and jsonb_array_length(public.my_exams() -> 'items') = 1);
select t.back();

select t.as_user('00000000-0000-0000-0000-0000000000ef');
select t.ok('imtahan: admin siyahısı', jsonb_array_length(public.exam_students_admin((select id from public.exam_sessions where is_active), null, null, 'same')) = 2);
select public.admin_update_exam_entry((select id from public.exam_entries where subject = 'Etika'), '2027-01-05', '10:00', '11:00', 'Test', null);
select public.admin_delete_exam_entry((select id from public.exam_entries where subject = 'Fəlsəfə'));
select t.ok('imtahan: redaktə və silmə sayğacları yeniləyir', (select entry_count = 2 and last_date = '2027-01-05' from public.exam_sessions where is_active));
select public.publish_exams('İkinci', null, null, '[{"name":"Sınaqova Aysel Bir","grp":"Sİ26/01SB","subject":"Yeni"}]'::jsonb);
select public.activate_exam_session((select id from public.exam_sessions where title = 'Birinci'));
select t.ok('imtahan: əvvəlki sessiya bərpa olunur', (select title = 'Birinci' from public.exam_sessions where is_active));
select t.throws_msg('imtahan: aktiv sessiya silinmir', $q$select public.delete_exam_session((select id from public.exam_sessions where is_active))$q$, 'exam-session-not-found');
select t.back();
rollback;
