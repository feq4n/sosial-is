# Sosial İş

Azərbaycan Dövlət Pedaqoji Kollecinin Sosial iş şöbəsinin tələbələri üçün platforma: elanlar, tədris materialları, dərs cədvəli, tədbirlər, şəxsi tələbə kabineti və admin paneli. İnterfeys Azərbaycan dilindədir.

**Stack:** React 19 · TypeScript · Vite · Tailwind CSS 4 · React Router 7 · Motion · Lucide · React Hook Form · Supabase (Auth + PostgreSQL + RLS)

## Quraşdırma və lokal işə salma

```bash
npm install
cp .env.example .env     # VITE_SUPABASE_URL və VITE_SUPABASE_PUBLISHABLE_KEY dəyərlərini doldurun
npm run dev              # http://localhost:3000
```

`.env` doldurulmasa sayt elan, material və tədbirlər üçün **nümunə məzmunla** açılır (“Nümunə məzmun” xəbərdarlığı ilə). Dərs cədvəli nümunə deyil, rəsmi Excel faylından gəlir və Supabase olmadan da işləyir. Giriş, qeydiyyat, əlaqə formu, kabinet və admin paneli yalnız Supabase qoşulduqda işləyir; qoşulmayıbsa aydın xəta göstərilir.

## Supabase qurulumu (bir dəfəlik)

1. [supabase.com](https://supabase.com)-da layihə yaradın. **Project Settings → API** bölməsindən *Project URL* və *Publishable key*-i `.env`-ə yazın. `service_role`/secret açarını `.env`-ə **yazmayın**.
2. **SQL Editor**-də `supabase/migrations/` qovluğundakı faylları **tarix ardıcıllığı ilə** işə salın: `20261003000001_initial_schema.sql`, sonra `20261004000001_adpk_placement.sql` (və ya `supabase link` + `supabase db push`). Birinci fayl artıq işə salınıbsa, yalnız ikincisini işə salın; mövcud profillər qorunur.
3. **Authentication → Sign In / Providers → Email** aktiv olsun. **E-poçt təsdiqi** (Confirm email) açıqdırsa, qeydiyyatdan sonra istifadəçiyə təsdiq mesajı göstərilir.
4. **Authentication → URL Configuration**: *Site URL* = `https://sosial-is.info`; *Redirect URLs* siyahısına `https://sosial-is.info/login` və `https://sosial-is.info/reset-password` (və lokal üçün `http://localhost:3000/**`) əlavə edin.
5. **İlk admini təyin edin.** Rol interfeysdən və ya qeydiyyatdan verilə bilməz. Sayta qeydiyyatdan keçin, sonra **SQL Editor**-də:
   ```sql
   update public.profiles set role = 'admin' where email = 'sizin@eposta.az';
   ```
   Sonrakı rolları admin paneldən (“İstifadəçilər”) verə bilərsiniz.
6. Real istifadəçilərə e-poçt göndərmək üçün **Authentication → SMTP Settings**-də öz SMTP serverinizi qoşun (daxili xidmətin saatlıq limiti çox azdır).

Köhnə Firebase məlumatını köçürmək üçün `migration/README.md`-yə baxın.

### Rollar
| Rol | İcazə |
|---|---|
| `student` | Kabinet, yadda saxlama, qeydlər, tədbirə qeydiyyat |
| `editor` | + elan, material, tədbir idarəetməsi |
| `admin` | + istifadəçi rolları, əlaqə mesajları |

İcazələr Postgres **Row Level Security** siyasətləri ilə (`supabase/migrations/`) serverdə yoxlanılır; interfeysdəki gizlətmə yalnız rahatlıq üçündür.

## Dərs cədvəli

Cədvəl rəsmi Excel faylından (hər iki növbə vərəqi) oxunur və `src/data/timetable.json` faylına çevrilir. Yeni cədvəl gəldikdə:

```bash
pip install openpyxl
python3 scripts/import-timetable.py "Sİ_şöbəsi__dərs_cədvəli_2026-2027_rəna.xlsx" 2026/2027 payız
npm test
# Supabase SQL Editor-də işə salın (təkrar işlətmək təhlükəsizdir):
#   supabase/seed/groups.sql
```

- Skript iki formatı tanıyır. Şöbənin geniş cədvəli (**«ÜMUMİ»** vərəqi: sətir = qrup və dərs yeri, sütunlar = I–V gün × Fənn/Müəllim/otaq) cari mənbədir: “ÜST/ALT” üst/alt həftəni, bir xanada iki müəllim adı 1-ci/2-ci yarımqrupu bildirir; bu faylda dərs növü olmadığı üçün saytda göstərilmir. Mənbədəki aşkar yazılış səhvləri (məs. “Phyton”) skriptdə `SUBJECT_FIXES`/`TEACHER_FIXES` cədvəllərində sadalanıb və hər işlədəndə “DÜZƏLİŞ” sətri ilə çap olunur. Köhnə tabular format isə Excel faylının **«Hamısı»** vərəqini oxuyur (hər sətir bir dərs: Qrup, Gün, Dərs №, Başlama, Bitmə, Həftə, Yarımqrup, Fənn, Növ, Müəllim, Otaq). Qrup üzrə vərəqlər və «Müəllimlər» vərəqi yalnız görünüşdür, oxunmur. Üst/alt həftə, yarımqrup və dərs növü (Mühazirə/Seminar/Praktika) saytda dərs kartında göstərilir.
- Qrupun ixtisası kodun prefiksindən (Sİ, KŞATS, KŞŞİ), növbəsi isə dərsin saatından təyin edilir.
- **Otaq üzrə axtarış:** `/schedule?view=rooms` (Dərs cədvəli səhifəsində «Otaq üzrə» tabı). Otaq nömrəsi yazılır (məs. `210`), gün və həftə (üst/alt) seçilir; həmin otaqdakı dərslər saat, fənn, müəllim və qrup ilə göstərilir. `210` yazanda `210m`/`210s` kimi variantlar da tapılır. Məlumat `src/data/timetable.json`-dan gəlir, ayrıca bazaya ehtiyac yoxdur. Məntiq: `src/data/timetable.ts` (`roomMatches`, `lessonsInRoom`), interfeys: `src/components/RoomSearch.tsx`.

- Eyni qrupun eyni yerində iki dərs yazılması, eyni vaxtda müəllim və ya otaq toqquşması xəta sayılmır: mənbə olduğu kimi köçürülür, skript isə “DİQQƏT” sətri ilə xəbər verir. Düzəliş Excel faylında edilib skript yenidən işlədilməlidir.
- “XXX” kimi qeydlər (olarsa) olduğu kimi saxlanılır, saytda “Fənn hələ təyin olunmayıb” kimi göstərilir. Boş xanalar doldurulmur.
- İxtisasların tam adları `scripts/specialty-names.json` faylında yalnız təsdiqlənmiş olduqda yazılır; qalanları kodla göstərilir.
- Skript `supabase/seed/groups.sql` faylını da yeniləyir. Qeydiyyatda və profildə ixtisas-qrup əlaqəsi serverdə `public.groups` cədvəli (composite FK + tətik) ilə yoxlanılır, buna görə həmin SQL yenidən işlədilməlidir. Siyahıdan çıxan qruplar silinmir, `active=false` olur: köhnə profillər qalır, amma yeni seçim/qeydiyyat üçün qəbul edilmir. `npm test` seed-in `timetable.json` ilə üst-üstə düşdüyünü yoxlayır.
- İstifadəçinin `profiles` sətrində yalnız `specialty` və `group_name` saxlanılır; növbə cədvəldən hesablanır. Tələbə bileti nömrəsi və kurs saxlanılmır (aşağıdakı “Yeniləmə” bölməsinə baxın).
- `schedule_entries` cədvəli (köhnə admin cədvəli) tətbiqdə artıq istifadə olunmur; məlumat itməsin deyə saxlanılır.

## Kollokvium (dərs cədvəlindən ayrı sistem)

Admin kollokvium cədvəlini Excel (.xlsx) ilə yükləyir; **cədvəldəki hər tələbə (ad + ata adı + qrup) sistemə ayrıca yazılır** və yalnız **öz** fənn, tarix və saatını görür. Eyni qrupda eyni soyad+ad olan tələbələr də qarışmır: onları ata adı ayırır.

**Quraşdırma (bir dəfə, sırayla):** Supabase SQL Editor-də `supabase/migrations/20261123000001_colloquium.sql`, sonra `supabase/migrations/20261123000002_colloquium_students.sql` işə salın (sonrakı `…03_colloquium_lock.sql` və `…04_colloquium_admin_edit.sql` da sırayla) (yeni mühit dəyişəni yoxdur). Dərs cədvəlinə, `groups` cədvəlinə və profillərə toxunmur. İkinci fayl artıq dərc olunmuş cədvəl varsa onun tələbə siyahısını avtomatik doldurur.

**Admin:** İdarəetmə paneli → Kollokvium → Excel faylı seç → sistem yoxlayır (xəta/xəbərdarlıq siyahısı, qrup üzrə icmal, eyni ad-soyadlı tələbələr) → Dərc et. Yeni cədvəl əvvəlkini əvəz edir; son 5 köhnə sessiya tarixçədə qalır. Dərc edildikdən sonra:
- **Tələbə siyahısı** kartı: hər tələbə ata adı ilə, qrup/növbə/fənn sayı ilə; «eyni ad ×N» nişanı; hansı tələbənin hesabı bağlıdır; süzgəclər (eyni ad-soyadlılar, hesabı bağlanmayanlar). Səhv seçilmiş əlaqə «sıfırla» düyməsi ilə silinir (hesab sahibi özünü yenidən seçir).
- **Aktiv cədvəldə axtarış**: ad, qrup, tarixlə sətir-sətir.

**Excel formatı:** sütunlar `№ | Tələbənin soyadı, adı, atasının adı | Fənnin adı | Qrup | Tarix | Saat | Qeyd`; başlıq sətri və sütun sırası avtomatik tapılır, bir neçə vərəq (I/II növbə) birlikdə oxunur. Tarix xanası: tarix → vaxt göstərilir; mətn (məs. «II kollokvium müəllim tərəfindən keçiriləcək») → mesaj kimi göstərilir; boş → «tarix hələ təyin olunmayıb». Qrup kodu `Sİ25-03SB` yazılışı `Sİ25/03SB` ilə eyni sayılır. Adın sonuna qarışmış qrup kodu (məs. `Rabil/FTM23/02SB`, `RəfailRəng25/02SB`) avtomatik silinir və bu qeyd olunur.

**Admin imkanları (mobil uyğun):** «Aktiv cədvəldə axtarış və redaktə» bölməsində ad/qrup/tarix/status üzrə axtarış; hər sətir **redaktə** (status, tarix, saat, format, mesaj) və **silinə** bilir. «Eyni qrup və fənn üzrə bütün tələbələrə tətbiq et» seçimi tarixi bir dəfəyə hamıya yazır (məs. «tarix yoxdur» fənnə sonradan tarix qoymaq). Dəyişiklik Excel-i yenidən yükləmədən dərhal tələbələrə çatır; sessiyanın və tələbə siyahısının sayları avtomatik yenilənir (`admin_update_colloquium_entry`, `admin_delete_colloquium_entry`). «Excel kimi yüklə» aktiv cədvəli idxal formatında çıxarır (düzəldib yenidən yükləmək olar); «Boş şablonu yüklə» nümunə fayl verir. Telefonda cədvəllər kart siyahısına keçir, redaktə pəncərəsi aşağıdan açılır.

**Tələbə necə tapılır:** Tələbə kabineti → Kollokvium.
1. *Avtomatik*: profildəki soyad+ad və qrup cədvəlin həmin qrupunda **cəmi bir** tələbə ilə üst-üstə düşürsə, hesab ona bağlanır (Ə/İ/Ş… və registr fərqinə həssas deyil).
2. *Özü seçir*: avtomatik tapılmasa (profildə qrup yoxdur, ad fərqli yazılıb, eyni ad-soyadlı iki tələbə var) «Özünüzü tapın» ekranı açılır: qrupu seçir, soyadını yazır (ən azı 3 hərf) və siyahıdan **ata adı ilə tam adını** seçir. Qrupun bütün siyahısı göstərilmir: ən çox 8 nəticə.
3. Seçim yadda qalır və sonrakı kollokviumlarda da işləyir. «Bu mən deyiləm» seçimi silir və avtomatik uyğunlaşdırmanı bu hesab üçün dayandırır.

Kollokvium profildəki qrupdan **asılı deyil**: dərs cədvəlində olmayan qrupların (DM, DTS, FTM, MKTT, Rəng, TİT, TMTT) tələbələri də qrupu və adı ilə özünü tapır. Tələbə səhifəsində qalan gün sayğacı, «Bu gün» nişanı və tarixi/saatı olan fənlər üçün «Təqvimə əlavə et» (.ics) var. «Qrupun cədvəli» başqa tələbələrin adı olmadan fənn/tarix/saatı göstərir.

**Təhlükəsizlik:** tələbə adları şəxsi məlumatdır. `colloquium_entries`, `colloquium_students`, `colloquium_links` və `colloquium_sessions` cədvəllərini yalnız admin oxuyur; tələbələr yalnız RPC-lərlə (`my_colloquium`, `search_colloquium_students`, `link_colloquium_student`, `reset_colloquium_student`) öz məlumatına çıxır; yazma yalnız SECURITY DEFINER funksiyalarla. Anon heç nə görmür. Məhdudiyyət: sistem hesabı tələbə kartı ilə təsdiqləmir; kimsə başqasının adını seçərsə onun kollokvium vaxtlarını görə bilər (yalnız fənn/tarix/saat, soyadı və qrupu bilməlidir). Admin bunu «Hesab» sütununda görür (bir tələbəyə ikidən çox hesab bağlıdırsa) və əlaqəni sıfırlaya bilər.

**Testlər:** `tests/colloquium.test.ts` (Excel oxuyucu, ad təmizləmə, eyni ad-soyadlı tələbələr, .ics), `tests/colloquiumAdmin.test.ts` (redaktə doğrulaması, ixrac/şablon), `supabase/tests/rls_smoke.sql` (kollokvium bölmələri: RLS, avtomatik/əl ilə uyğunlaşdırma, eyni ad-soyadlı tələbələr, admin siyahısı, tarixçə).

## Test və yoxlama

```bash
npm run lint    # tsc --noEmit
npm test        # vitest (utils, servis qatı, AuthProvider, route-lar, qorunan səhifələr, rollar)
npm run build

# RLS siyasətləri (lokal PostgreSQL tələb edir):
sudo -u postgres bash supabase/tests/run-local-pg.sh
# Data miqrasiyası skriptinin testləri:
cd migration && npm install && npm test
```

> RLS testləri sadə PostgreSQL-də Supabase `auth` sxemini təqlid edir. Real Supabase layihəsində də qısa əl ilə yoxlama aparın (bax: hesabat).

## Vercel-ə yerləşdirmə

1. Repozitoriyanı Vercel-ə qoşun (Framework: Vite; `vercel.json` hazırdır, SPA yönləndirməsi və təhlükəsizlik başlıqları daxildir).
2. **Environment Variables** bölməsinə `.env.example`-dakı bütün `VITE_*` dəyərlərini əlavə edin. Saytın ünvanı (`https://sosial-is.info`) kodda sabitdir; `SITE_URL` dəyişəni lazım deyil. Build zamanı (`prebuild`) `scripts/generate-seo.mjs` `public/robots.txt` və `public/sitemap.xml` faylını `src/routes/AppRoutes.tsx`-dəki ictimai marşrutlardan avtomatik yaradır.
3. Deploy edin. Vercel yalnız frontend-i yayımlayır (serverless funksiya və ya ikinci layihə yoxdur); verilənlər bazası, giriş, fayllar və formlar Supabase-dədir.

## Struktur

```
src/
  components/   ui kit (ui/), cards, Toast, admin/CrudPage
  context/      Auth, Theme
  data/         timetable.json (rəsmi cədvəl, skriptlə yaradılır), timetable.ts, content.ts (statik mətnlər), sample.ts (yalnız nümunə rejimi)
  hooks/        useAsync, useSeo, useSaved, useNotifications
  layouts/      PublicLayout, AppShell (Dashboard/Admin)
  pages/        public/ auth/ dashboard/ admin/
  routes/       AppRoutes, guards
  services/     db (ortaq), content (CRUD), profiles, personal, users, contact
  types/ utils/ lib/ config/
scripts/        import-timetable.py, specialty-names.json, generate-seo.mjs
supabase/       migrations/ (SQL sxem + RLS), seed/groups.sql (qrup siyahısı), tests/ (RLS testləri)
migration/      birdəfəlik Firebase → Supabase data miqrasiyası (ayrı paket)
```

## Məzmun haqqında

- “İxtisas haqqında” səhifəsindəki mətnlər ümumi təsvirdir; şöbəyə aid rəsmi məlumatlar `src/data/content.ts`-də yenilənməlidir.
- Materiallar fayl yükləmə əvəzinə **https keçidi** kimi əlavə olunur (layihə fayl saxlama istifadə etmir). Yalnız `https://` keçidlər açılır.
- Rəsmi əlaqə məlumatları `VITE_CONTACT_*` dəyişənləri ilə göstərilir; boşdursa, göstərilmir.

## CAPTCHA (Cloudflare Turnstile)

Giriş, qeydiyyat, şifrə bərpası və hesabsız (qonaq) mesaj göndərmə Turnstile ilə qorunur.

1. Cloudflare → Turnstile → widget yaradın (domen: `sosial-is.info`), **Managed** rejimi.
2. Vercel mühit dəyişənləri: `VITE_TURNSTILE_SITE_KEY` (sayt açarı) və `TURNSTILE_SECRET_KEY` (secret, yalnız server). Yenidən deploy edin.
3. Supabase → Authentication → Attack Protection → **Enable CAPTCHA protection** → Turnstile və eyni secret. Bu, giriş/qeydiyyat/şifrə bərpasını serverdə yoxlayır; sayt açarı təyin olunmadan Supabase-də aktiv etməyin, əks halda giriş işləməz.
4. `/api/guest-message` tokeni Cloudflare `siteverify` ilə yoxlayır (Cloudflare cavab verməsə sorğu rədd edilir). `TURNSTILE_SECRET_KEY` boşdursa server tərəfi CAPTCHA söndürülür.
5. Açarlar boşdursa (lokal inkişaf, testlər) widget göstərilmir.

Qeyd: `/f/:slug` anonim formları hələ CAPTCHA ilə qorunmur (`submit_form` RPC birbaşa brauzerdən çağırılır).

## Təhlükəsizlik qeydləri

- Repoda məxfi açar yoxdur; `.env` Git-ə əlavə edilmir. Supabase URL və publishable açar açıq məlumatdır, qoruma RLS siyasətləri ilədir; `service_role` açarı brauzerə verilmir.
- Əlaqə və qonaq mesajları brauzerdən birbaşa cədvələ yazılmır: `anon` üçün `contact_messages` insert və `send_staff_message` icazəsi ləğv edilib. Mesaj `api/guest-message.ts` serverless funksiyasına gedir, o IP-ni (`x-vercel-forwarded-for`) `IP_HASH_SALT` (boşdursa `SUPABASE_SERVICE_ROLE_KEY`) ilə HMAC-SHA256 edib `client_key` kimi `send_guest_staff_message` / `submit_contact_message` funksiyalarına ötürür (yalnız `service_role` çağıra bilər). Limitlər verilənlər bazasındadır: qonaq mesajı IP üzrə saatda 5, alıcı üzrə (bütün IP-lər) saatda 30; əlaqə mesajı IP üzrə saatda 3, ümumi saatda 60. Eyni IP-dən 15 dəqiqə ərzində ardıcıl qonaq mesajları yalnız bir bildiriş yaradır. Qonağın yazdığı ad və qrup `sender_verified = false` ilə saxlanılır və admin qutusunda «Təsdiqlənməmiş» kimi göstərilir. Formalarda gizli honeypot sahəsi (`website`) var: doldurulubsa mesaj saxlanmır, amma uğurlu cavab qaytarılır (hazırda əlaqə səhifəsindəki yeganə forma `StaffMessageForm`-dur; `contact_messages` üçün interfeys forması yoxdur, `sendContactMessage` eyni endpoint-ə yazır). Vercel mühitində `SUPABASE_SERVICE_ROLE_KEY` təyin olunmalıdır.
- `vercel.json` bütün cavablara `Content-Security-Policy` (skript yalnız `'self'`, Supabase `https://*.supabase.co` və `wss://*.supabase.co`, Google Fonts, `frame-ancestors 'none'`) və `Strict-Transport-Security` əlavə edir. Tema skripti CSP-yə görə inline deyil, `public/theme-init.js`-dir. Yeni xarici mənbə (şəkil, şrift, API) əlavə edəndə `vercel.json`-dakı siyasəti yeniləyin; `tests/security-headers.test.ts` əsas qaydaları yoxlayır.
- Axtarış sistemləri üçün `robots.txt` kabinet/admin/auth yollarını bağlayır, həmin səhifələr `noindex` meta və `X-Robots-Tag` ilə də qorunur.


## Keyfiyyət yoxlamaları

- `npm run lint` (ESLint: typescript-eslint, react-hooks + `tsc --noEmit`), `npx vitest run`, `npm run build`. Eyni addımlar `.github/workflows/ci.yml`-də push və pull request-lərdə işləyir.
- `npm run build` həmişə əvvəlcə `scripts/generate-seo.mjs` işlədir: `robots.txt` və `sitemap.xml` (ictimai marşrutlar, dərc olunmuş elanların detal səhifələri, hər səhifə üçün real `lastmod`) yaradılır. Elanlar build zamanı publishable açarla Supabase-dən oxunur; `VITE_SUPABASE_*` təyin olunmayıbsa və ya sorğu uğursuzdursa yalnız statik marşrutlar yazılır, build dayanmır. Sayt ünvanının tək mənbəyi `src/config/site.ts`-dəki `SITE_URL`-dir (`generate-seo.mjs` oradan oxuyur; `api/notify.ts` serverless funksiyası fayl oxuya bilmədiyi üçün eyni sabiti saxlayır, `tests/seo.test.ts` bərabərliyi yoxlayır).
- `migration/firebase-legacy/` və `firebase_uid` / `firebase_id` istifadə olunan fayllar (silinməyib, yalnız siyahıdır): `migration/README.md`, `migration/lib/runner.mjs`, `migration/lib/transform.mjs`, `migration/runner.test.mjs`, `migration/transform.test.mjs`, `src/services/db.ts` (`firebase_id` interfeysə buraxılmır), `tests/services.test.ts`, `supabase/migrations/20261003000001_initial_schema.sql`, `20261004000001_adpk_placement.sql`, `20261005000001_detach_student_id_and_course.sql`, `20261005000002_super_admin.sql` (`profiles_guard` içində `firebase_uid`), `20261121000002_contact_messages_rate_limit.sql` (köçürülmüş sətirlər üçün limitdən keçid), `supabase/tests/rls_smoke.sql`.

## İxtisaslar (Sosial İş, KŞATS, KŞŞİ)

- Məlumat mənbəyi: `src/data/specialties.ts` (ilkin/fallback) və Supabase `public.specialties` cədvəli (`supabase/migrations/20261004000002_specialties.sql`). Sayt cədvəl varsa ondan, yoxdursa ilkin məlumatdan oxuyur.
- Qrup siyahısı mərkəzi `src/data/timetable.json` + `public.groups` cədvəlindədir (29 qrup: Sİ 12, KŞATS 6, KŞŞİ 11). Qeydiyyat və cədvəl filtrləri buradan qidalanır; əl ilə təkrarlanmır.
- Admin paneli → **İxtisaslar** (yalnız admin): ad, tam ad, kod, təsvir, müddət, semestr, kredit, qəbul balları, təsdiq bayrağı və aktivlik. Yeni ixtisas əlavə etmək SQL ilə aparılır (qruplara bağlıdır).
- Qəbul balları yalnız `admission_confirmed = true` olduqda göstərilir. Rəsmi mənbə: https://adpk.edu.az/tedris/ixtisaslar
- Yeni miqrasiyanı Supabase SQL Editor-də `20261004000001`-dən SONRA bir dəfə işə salın. Əvvəlki miqrasiyaları təkrar işlətməyin.


## Formlar (sorğu və qeydiyyat formları)

Tələbə göndərdiyi cavabları yalnız oxuya bilir (`/dashboard/forms`, `/dashboard/forms/:formId`); redaktə, silmə və yenidən göndərmə yoxdur. Bunun üçün `supabase/migrations/20261006000001_my_form_responses.sql` (yalnız `my_form_responses()` funksiyası; cədvəllər və məlumatlar dəyişmir) `20261005000006`-dan sonra işə salınmalıdır.

Ayrıca xidmət yoxdur: formlar portalın içində, Supabase cədvəllərində işləyir (`supabase/migrations/20261004000003_native_forms.sql`).

- **Admin → Formlar:** yeni form (başlıq, təsvir, suallar, status, son tarix), auditoriya (bütün tələbələr və ya seçilmiş ixtisas/qruplar), önizləmə, paylaşım linki, cavab cədvəli, xülasə və CSV ixracı.
- **Sual növləri:** qısa mətn, uzun mətn, ədəd, e-poçt, tarix, bir seçim (düymə/siyahı), çox seçim, qiymət (1–5). Hər sual məcburi ola bilər.
- **Tələbə:** Kabinet → Formlar (yalnız öz ixtisas/qrupuna açıq olanlar) və ya paylaşım linki `/f/<kod>` (giriş tələb ETMİR: qeydiyyatsız istifadəçi formu birbaşa doldurur, ad/e-poçt soruşulmur).
- **Təhlükəsizlik (hamısı serverdə, RLS + `submit_form`):** tələbə yalnız dərc olunmuş və öz auditoriyasına aid formu görür; cavab sualların təyininə görə yoxlanılır (məcburilik, variant, tarix, e-poçt, 1–5); qeydiyyatlı istifadəçi bir dəfə doldura bilər (qonağı təkrardan qorumaq mümkün deyil); qaralama və vaxtı bitmiş formlar qəbul olunmur; yalnız admin form yarada/dəyişə/cavablara baxa bilər.
- **Cavab verən:** girişli istifadəçinin cavabında `respondent_name`/`respondent_email` serverdə profildən yazılır və admin cavablar səhifəsində, CSV-də görünür. Giriş etməyən (qonaq) cavabı anonimdir: ad, soyad və e-poçt soruşulmur və saxlanılmır. Qonaq yalnız auditoriyası «hamı» olan formu görür; ixtisas/qrup üçün məhdud formlar giriş tələb edir. Əvvəlki cavablar anonim qalır.
- **Məhdudiyyət:** cavab tələbələrə göstərilmir; fayl yükləmə yoxdur; formu dərc etdikdən sonra sualları dəyişsəniz köhnə cavablar yeni suallarla uyğun gəlməyə bilər.

## Yeniləmə: Super Admin, admin tərəfindən idarə olunan məzmun, material faylları

### Miqrasiyalar (SQL Editor-də, ardıcıllıqla, hər biri bir dəfə)

0. `20261004000003_native_forms.sql` (formlar): `20261004000002_specialties.sql`-dən sonra işə salınır, aşağıdakılardan asılı deyil. Əvvəllər artıq işə salıbsınızsa, təkrar işə salmayın.
1. `20261005000001_detach_student_id_and_course.sql`: bilet nömrəsi yazılmasını dayandırır (məlumat silmir).
2. `20261005000002_super_admin.sql`: dəyişdirilməz Super Admin (RLS + tətiklər). Hesab hələ yoxdursa heç kimi yüksəltmir.
3. `20261005000003_site_content.sql`: `site_settings`, `faq_items`, `footer_links`, `team_members`, `team-photos` bucket-i. İlkin məlumat yalnız boş cədvələ yazılır.
4. `20261005000004_materials_files.sql`: material faylları (`materials` bucket-i, ixtisas/qrup sütunları). Mövcud materiallar toxunulmaz qalır.
5. Yeni frontend-i yerləşdirin (Vercel), yoxlayın, **sonra** `20261005000005_drop_legacy_profile_columns.sql`. Bu, `profiles.student_id` və `profiles.course` sütunlarını silir; dolu dəyərlər əvvəlcə `_legacy_profile_columns_backup` cədvəlinə köçürülür. Köhnə frontend sütunları hələ yazdığı üçün bu fayl frontend-dən ƏVVƏL işlədilməməlidir.

### Qeydiyyat kimlər üçün açıqdır?

Susmaya görə **hamı üçün**: Supabase Auth-da e-poçt ilə qeydiyyat aktivdirsə, istənilən e-poçtla hesab yaradıla bilər; hesab həmişə `student` rolu ilə açılır (rolu `handle_new_user` tətiyi təyin edir). Məhdudlaşdırmaq üçün:
- Frontend: `VITE_ALLOWED_EMAIL_DOMAINS=college.az,student.college.az` (vergüllə ayrılmış domenlər; boşdursa məhdudiyyət yoxdur). Qeydiyyat formu və `register()` bu siyahını yoxlayır.
- Server: eyni siyahını verilənlər bazasında `alter database postgres set app.allowed_email_domains = 'college.az,student.college.az';` ilə təyin edin. `handle_new_user` tətiyi icazəsiz domendə qeydiyyatı rədd edir (Supabase bu halda istifadəçiyə ümumi «Database error saving new user» xətası göstərir; aydın mesajı forma verir). İki siyahını eyni saxlayın. Frontend yoxlaması yalnız rahatlıqdır, həqiqi qoruma serverdədir. `signUp` API-sinə birbaşa sorğu da tətikdə dayanır.
- **Tələbə siyahısı ilə doğrulama** (`20261127000001_student_roster.sql`, `…0002_student_roster_claim.sql`, `…0003_student_roster_admin.sql`): qeydiyyatda ad, soyad və qrup `public.student_roster` ilə `handle_new_user` tətiyində yoxlanılır; uyğun tələbə yoxdursa hesab açılmır. Uyğun qeyd hesaba bağlanır (`claimed_by`): bir qeyd yalnız bir hesaba verilir, eyni ad-soyadlı tələbələr ayrı qeydlərə bağlanır, qeydin rəsmi e-poçtu (`email`) varsa qeydiyyat yalnız həmin e-poçtla mümkündür. Profilə yazılan ad və soyad siyahıdakı yazılışdır (`Feqan` yazılsa da `Fəqan` saxlanır) və `profiles.identity_locked` ilə kilidlənir: tələbə ad, soyad, ixtisas və qrupu dəyişə bilmir, dəyişiklik yalnız admin panelindən (`/admin/roster`) edilir. Təsdiqlənməyən hesabın qeydi bir saatdan sonra azad olur (hesab silinir). `student_roster_allows()` yalnız `service_role` üçün açıqdır; rədd olunanda forma ümumi mesaj göstərir və cəhd `student_roster_attempts` jurnalına yazılır (saatda ən çox 200 sətir). Admin paneli: siyahı, qeydi düzəltmək və hesabdan ayırmaq, qrup üzrə qeydiyyat statistikası, rədd edilən cəhdlər. Siyahı şəxsi məlumatdır və git-də saxlanılmır: `python3 scripts/import-roster.py <excel.xlsx> [--email-col E]` → `supabase/seed/student_roster.sql` yaradır, SQL Editor-də işə salın. Fayl TAM siyahıdır: qrupu dəyişən tələbə hesabı və profili ilə yeni qrupa keçirilir, siyahıdan çıxan hesablar «Siyahıda yoxdur» kimi qalır, bağlanmamış köhnə qeydlər silinir. Siyahı boşdursa yoxlama işləmir; super admin e-poçtu yoxlanılmır; müvəqqəti söndürmək: `alter database postgres set app.student_roster_enforced = 'off';`.

### Super Admin

- Hesab e-poçtu kodda və ya miqrasiyada sabit deyil: `public.super_admin_email()` verilənlər bazası parametri `app.super_admin_email`-i oxuyur. Bir dəfə təyin edin: SQL Editor-də `alter database postgres set app.super_admin_email = 'sizin@eposta.az';` (təyin olunmayıbsa funksiya `null` qaytarır və `bootstrap_super_admin()` heç kimi yüksəltmir; artıq təyin olunmuş Super Admin dəyişmir). Hesab Supabase Auth-dakı real UID ilə tanınır (`profiles.is_super_admin`). E-poçt, rol və ya `user_metadata` heç vaxt Super Admin vermir.
- Hesab yoxdursa: `SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... SUPER_ADMIN_EMAIL=... SUPER_ADMIN_PASSWORD='...' node scripts/bootstrap-super-admin.mjs`. Hesab artıq varsa və e-poçtu təsdiqlənibsə, SQL Editor-də `select public.bootstrap_super_admin();` kifayətdir. Parol heç yerdə saxlanılmır, `service_role` açarı frontend-ə verilmir.
- Qorunur: silinmə (`auth.users` cascade daxil), rol dəyişikliyi, deaktiv/ban, bayrağın dəyişdirilməsi, ikinci Super Admin. Qoruma SQL tətikləri ilə `service_role` üçün də tətbiq olunur. Yeganə yol: layihə sahibi SQL Editor-də `set local app.allow_super_admin_changes = 'on';` təyin edir (API müştəriləri bunu edə bilmir).

### Admin paneli

`/admin/site` (sayt adı, ana səhifə mətnləri, əlaqə, footer mətni), `/admin/faq`, `/admin/footer`, `/admin/team`, `/admin/materials` (fayl yükləmə). Bu bölmələrin yazma icazəsi yalnız `admin` rolundadır (materiallar: redaktor və admin). Developer qeydi (“Developed by Feqan Gəraylı”, https://feqan.dev) kodda sabitdir (`src/config/site.ts`), admin paneli onu dəyişə bilmir.

### Fayl yükləmə

Dəstəklənən tiplər: PDF, DOC, DOCX, PPT, PPTX, XLS, XLSX, TXT, ZIP (≤ 25 MB); komanda şəkli: JPG, PNG, WEBP (≤ 2 MB). Yoxlama iki qatdadır: brauzerdə uzantı, MIME və faylın ilk baytları; serverdə Storage bucket-in ölçü/MIME limiti, `storage.objects` siyasətləri (rol, ad şablonu `<uuid>.<uzantı>`) və `materials` tətiyi (fayl mövcuddur, ölçü və MIME Storage-dən götürülür, uzantıya uyğundur). **Məhdudiyyət:** Storage MIME-i sorğu başlığından götürür və baytlara baxmır, ona görə bayt (magic bytes) yoxlaması yalnız brauzerdədir. Yalnız adminin/redaktorun yükləyə bildiyini nəzərə alsaq, risk aşağıdır; tam server tərəfi yoxlama üçün Edge Function lazımdır. Bucket-lər ictimai oxunur (materiallar da ictimaidir).

### Testlər

`bash supabase/tests/run-local-pg.sh` (lokal PostgreSQL; Super Admin, məzmun, Storage və material siyasətlərini əhatə edir), `npm test`, `npm run lint`, `cd migration && npm test`.

## Şöbə əməkdaşlarına mesaj göndərmə

Hər kəs (**qeydiyyat və ya giriş olmadan da**) `/contact` səhifəsində əməkdaşı seçib, yaxud `/staff` səhifəsində əməkdaşın kartındakı **«Mesaj göndər»** düyməsi ilə **konkret əməkdaşa** müraciət göndərə bilər. Hər iki yol eyni `StaffMessageForm` komponentindən istifadə edir: giriş etmiş istifadəçi `send_staff_message` RPC-sinə, qonaq isə `/api/guest-message` endpoint-inə (IP hash-i ilə limit, `send_guest_staff_message`) yazır. Bu, chat deyil: realtime, əlavə fayl, e-poçt bildirişi yoxdur. Axın: əməkdaşı seç → ad və soyad → qrup → mövzu → mesaj → göndər → əməkdaş görsün → «Oxundu».

### Quraşdırma (bir dəfə)
1. SQL Editor-də `supabase/migrations/20261007000001_staff_messages.sql`, sonra `supabase/migrations/20261008000001_staff_messages_guest.sql` və `20261121000001_guest_message_hardening.sql` fayllarını işə salın (əvvəlki miqrasiyalardan sonra). Vercel-də `SUPABASE_SERVICE_ROLE_KEY` və (istəyə görə) `IP_HASH_SALT` təyin edin; onsuz qonaq mesajı göndərilmir.
2. **Admin paneli → Şöbə əməkdaşları**: əməkdaşı redaktə edib **«Mesaj üçün hesab»** sahəsində onun hesabını (admin və ya redaktor rolu olan istifadəçi) seçin. Hesaba bağlı olmayan kartda «Mesaj göndər» düyməsi görünmür; mesaj ümumi şöbəyə yox, yalnız bu hesaba çatır. Bir hesab yalnız bir karta bağlana bilər.

### İstifadəçi tərəfi
- Giriş etmiş istifadəçi: ad və soyad (və profildə varsa qrup) profildən avtomatik doldurulur və dəyişdirilə bilmir; profildə qrup yoxdursa qrupu özü yazır. Mesajlarını **Kabinet → Göndərdiyim mesajlar** (`/dashboard/messages`) bölməsində görür: kimə, mövzu, tarix, status (Göndərildi / Oxundu) və tam mətn; redaktə, silmə və yönləndirmə yoxdur.
- Qonaq: ad və soyad, qrup, mövzu, mesaj və alıcı məcburidir; giriş və qeydiyyat tələb olunmur, tarixçə yoxdur, göndərildikdən sonra «Mesajınız göndərildi.» bildirişi göstərilir.
- Əməkdaş (admin/redaktor): **İdarəetmə paneli → Mesajlarım** (`/admin/inbox`). Oxunmamışlar fərqlənir və yan menyuda sayı görünür; mesaj açılanda avtomatik «Oxundu» olur. Mesajda göndərən, qrup, mövzu və tarix, sonra mesajın özü göstərilir; qonaq mesajı da anonim görünmür (ad və qrup məcburidir). Mövcud **Mesajlar** bölməsi (admin) sayt «Əlaqə» formundan gələn mesajlardır və dəyişməyib.

### Təhlükəsizlik (Postgres RLS + tətiklər; frontend-ə güvənilmir)
- Cədvələ birbaşa INSERT icazəsi yoxdur (nə `anon`, nə `authenticated`); yazmaq yalnız `public.send_staff_message(...)` RPC-si ilə olur. RPC-də `sender_id` parametri yoxdur: giriş etmiş istifadəçidə `auth.uid()`, qonaqda `NULL` olur, başqasının adından göndərmək olmaz.
- `status`, `read_at`, `created_at`, `sender_name`, `sender_group`, `recipient_name` serverdə (tətikdə) təyin olunur. Giriş etmiş istifadəçidə ad profildən götürülür, müştəri dəyəri nəzərə alınmır; qrup profildə varsa oradan, yoxdursa göndərilən dəyərdən. Qonaqda ad və qrup yoxlanılır (boş və ya yalnız boşluq olmaz, ad ≤ 100, qrup ≤ 50 simvol, ardıcıl boşluqlar birləşdirilir). Alıcı yoxlanır: hesaba bağlı **aktiv** kartın sahibi, rolu admin/editor, göndərən özü deyil.
- Snapshot: ad və qrup mesajın özündə saxlanır; profil sonradan dəyişsə köhnə mesaj dəyişmir.
- Sürət limiti: bir göndərən saatda ən çox 20 mesaj (giriş etmişdə `sender_id`, qonaqda ad və qrupdan hesablanan `sender_key` üzrə); qonaqlardan bir əməkdaşa ümumilikdə saatda ən çox 30 mesaj. IP/cihaz səviyyəsində qorunma üçün `staff_messages.client_key` sütunu və `public.staff_message_client_key()` funksiyası hazırdır (hazırda `NULL` qaytarır, limit onu avtomatik nəzərə alacaq). CAPTCHA yoxdur.
- Tələbə yalnız öz mesajlarını görür; UPDATE/DELETE icazəsi yoxdur. Əməkdaş yalnız ona göndəriləni görür və yeganə dəyişiklik `sent → read`-dir. Admin bütün mesajları görə və silə bilər (moderasiya).
- Limitlər: mövzu 3–150, mesaj 5–3000 simvol (həm interfeysdə, həm bazada).

### Gələcək e-poçt bildirişi
Əlavə sxem dəyişikliyi tələb olunmur: `staff_messages` üzərində `AFTER INSERT` tətiki və ya Supabase Database Webhook ilə `recipient_id → profiles.email` istifadə edilə bilər.

### Testlər
`supabase/tests/rls_smoke.sql` (kart bağlantısı, giriş etmiş və qonaq göndərməsi, saxta `sender_id`, validation, snapshot, icazələr, oxundu keçidi, sürət limitləri), `tests/staff-messages.test.tsx`, `tests/staff-messages-service.test.ts`, `tests/routes.test.tsx` (yeni marşrutların qorunması).

## Sosial İş AI (süni intellekt köməkçisi)

Saytın sağ aşağı küncündə tədris köməkçisi çatı: server tərəfi Groq çağırışı (`api/chat.ts`), saytdakı materiallardan mənbəli cavab (RAG), rate limit və təhlükəsizlik qoruyucuları. Qurulum, mühit dəyişənləri (`GROQ_API_KEY`, `GROQ_MODEL`), materialların mətnini çıxarma skripti və deploy yoxlaması: **[AI_ASSISTANT.md](./AI_ASSISTANT.md)**.

## Görünüş və tənzimləmələr (admin)

`/admin/appearance` (yalnız admin): rənglər (açıq/tünd, hazır sxemlər, kontrast yoxlaması), şrift, forma, mətnlər, menyu, ana səhifə, funksiya açarları, elan zolağı, loqo/favicon, xüsusi CSS, JSON ehtiyat. `/admin/pages`: əlavə səhifələr (`/p/<slug>`).

- Verilənlər: `site_config` (açar → JSON), `custom_pages`, `site-assets` bucket-i (`20261129000001_site_customization.sql`). Yazma yalnız admin (RLS).
- Hər dəyər `src/lib/siteConfig.ts › normalizeConfig`-dən keçir (yalnız hex rənglər, icazəli şriftlər, təhlükəsiz keçidlər).
- CSP `<style>` elementini bloklayır, ona görə CSS CSSOM ilə tətbiq olunur (`src/lib/themeCss.ts`); `public/theme-init.js` keşdən rəngi React-dən əvvəl qoyur.
- Yeni redaktə olunan mətn əlavə etmək: `src/config/texts.ts`-ə açar yazın, komponentdə `useText()('açar')` işlədin.
- Developer qeydi (`DEVELOPER`) əvvəlki qərara uyğun olaraq kodda sabit qalır.
- Sosial şəbəkə keçidləri (`branding.social`) və texniki iş rejimi (`features.maintenance`) də `site_config`-dədir; yeni miqrasiya tələb etmir.
