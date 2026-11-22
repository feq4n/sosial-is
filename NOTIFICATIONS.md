# Bildirişlər: daimi cədvəl, brauzer push, e-poçt

## Necə işləyir
1. **Tətiklər** (`20261011000001_notifications_push_email.sql`) yeni mesaj, cavab, mesajın oxunması və yeni formun dərc olunması zamanı `public.notifications` cədvəlinə sətir yazır. Müştəri bu cədvələ yaza bilmir; istifadəçi yalnız öz sətirlərini görür, `read_at`-ı dəyişir və silir.
2. **Realtime**: `notifications` cədvəli `supabase_realtime` publikasiyasına əlavə olunur. Bildiriş siyahısı və nişan canlı yenilənir.
3. **Çatdırılma**: `notifications`-a INSERT olanda Supabase Database Webhook `POST /api/notify` çağırır (`20261121000005_notifications_delivered_at.sql` və `20261122000002_notification_delivery_leases.sql` tətbiq olunmalıdır: `delivered_at` tamamlanmış çatdırılmanı, `processing_until` isə 60 saniyəlik emal icarəsini göstərir. Paralel webhook-lardan yalnız biri emala başlayır; uğursuz kanal varsa icarə boşaldılır ki, webhook yenidən çağırılanda cəhd təkrarlansın. Push provayderində qismən uğursuzluq olduqda əvvəl uğurla göndərilmiş cihaz push-u təkrar ala bilər; payload-dakı sabit `tag` və `id` bu təkrarı vizual olaraq birləşdirməyə kömək edir. Endpoint:
   - istifadəçinin `push_subscriptions` abunəliklərinə Web Push göndərir (sayt bağlı olsa da);
   - `message` və `reply` növləri üçün Resend ilə e-poçt göndərir.
   İstifadəçi seçimləri (`notification_prefs`) nəzərə alınır; ölmüş abunəliklər silinir.

## Quraşdırma (bir dəfə)
1. VAPID açarları: `npx web-push generate-vapid-keys`.
2. Vercel → Environment Variables (hamısı **Production**): `VITE_VAPID_PUBLIC_KEY`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `NOTIFY_WEBHOOK_SECRET`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY`, `NOTIFY_EMAIL_FROM`. Sonra yenidən deploy.
3. Supabase SQL Editor-da migrasiyanı işə salın: `supabase/migrations/20261011000001_notifications_push_email.sql`.
4. Supabase → Database → Webhooks → **Create**: cədvəl `public.notifications`, hadisə **Insert**, tip **HTTP Request**, metod `POST`, URL `https://sosial-is.info/api/notify`, başlıq `x-webhook-secret: <NOTIFY_WEBHOOK_SECRET>`.
5. Resend-də göndərən domeni təsdiqləyin (SPF/DKIM).

## Təhlükəsizlik qeydləri
- `SUPABASE_SERVICE_ROLE_KEY` yalnız `api/notify.ts`-də (serverdə) oxunur. Bu açar RLS-i keçir: Vercel-də yalnız Server dəyişəni kimi saxlayın, `VITE_` prefiksi vermeyin.
- Endpoint gizli başlıq olmadan 401 qaytarır; gövdədəki məzmuna güvənmir, yalnız `record.id` götürüb sətri bazadan oxuyur.
- iPhone/iPad-də Web Push yalnız sayt "Əsas ekrana əlavə et" ilə quraşdırıldıqdan sonra işləyir.

## Yeni bildiriş növü əlavə etmək
SQL-də istənilən tətikdən `public.push_notification(user_id, kind, title, body, href)` çağırın (`kind` cədvəlin `check` siyahısındadır: `schedule` və `system` artıq hazırdır). Dərs cədvəli dəyişəndə qrupa bildiriş üçün eyni funksiyadan istifadə edilə bilər.


## Bir neçə Resend hesabı (limit olduqda avtomatik keçid)

`RESEND_ACCOUNTS` dəyişəni ilə istənilən sayda hesab əlavə edilir: `açar|domen` qeydləri `;` və ya yeni sətirlə ayrılır.

```
RESEND_ACCOUNTS=re_aaa|mail.sosial-is.info;re_bbb|mail1.sosial-is.info;re_ccc|mail2.sosial-is.info
```

- Hər açarın hesabında həmin alt domen **təsdiqlənmiş** (SPF/DKIM) olmalıdır; göndərən ünvan avtomatik `Sosial İş <noreply@domen>` olur (`NOTIFY_EMAIL_FROM_NAME`, `NOTIFY_EMAIL_LOCAL` ilə dəyişir).
- Sıra ilə işləyir: ilk hesab, o limitə düşsə (429), 401/403 və ya 5xx/şəbəkə xətası versə, növbətisi. Köhnə `RESEND_API_KEY` + `NOTIFY_EMAIL_FROM` varsa, siyahının əvvəlində yer alır.
- Xətalı hesab müvəqqəti kənarda saxlanır (saniyəlik limit 10 san, gündəlik kvota UTC gecəyarısına qədər, aylıq 6 saat, açar/domen xətası 15 dəq, 5xx 1 dəq). Bu, yaddaşdadır və instansa görə qurulur.
- Bir mesaj üçün ən çox 8 hesab yoxlanılır. Hamısı uğursuzdursa bildiriş təkrar cəhd üçün qalır.
- Yalnız bu saytın bildirişləri üçündür. Şifrə bərpası/qeydiyyat təsdiqi məktubları Supabase-in SMTP ayarı ilə gedir (tək server).
- Yeni hesab əlavə etmək: yeni qeydi siyahının sonuna yazın və yenidən deploy edin.


## Rəsmi məktub şablonu, loqo və Supabase Auth məktubları

Bütün məktublar eyni rəsmi şablondadır: üstdə kollecin loqosu və adı (`public/email-logo.png` → `https://sosial-is.info/email-logo.png`), məzmun, düymə, xəbərdarlıq qeydi və "avtomatik göndərilib, cavab yazmayın" altlığı. Mətn versiyası da göndərilir.

| Məktub | Haradan gedir | Rotasiya |
| --- | --- | --- |
| Əməkdaşa mesaj / cavab bildirişi | `api/notify.ts` | Bəli |
| Qeydiyyat təsdiqi, şifrə bərpası, giriş keçidi, dəvət, e-poçt dəyişikliyi, təsdiq kodu | `api/auth-email.ts` (Supabase Send Email Hook) | Bəli |

### Auth məktublarını rotasiyaya qoşmaq (Send Email Hook)

1. Vercel: `SEND_EMAIL_HOOK_SECRET` (aşağıdakı 3-cü addımda alınır) və artıq təyin etdiyiniz `SUPABASE_URL`, `RESEND_ACCOUNTS`. Yenidən deploy edin.
2. Supabase → Authentication → **Hooks** → **Send Email** → HTTPS: URL `https://sosial-is.info/api/auth-email`.
3. **Generate secret** edib `v1,whsec_...` dəyərini `SEND_EMAIL_HOOK_SECRET`-ə yazın.
4. Hook aktiv olanda Supabase-in öz SMTP-si və Email Templates işləmir: bütün Auth məktubları bu endpoint-dən gedir. Endpoint xəta qaytarsa qeydiyyat/şifrə bərpası alınmaz, ona görə əvvəlcə test hesabı ilə yoxlayın.
5. Hook cavabı üçün Supabase qısa vaxt (təxminən 5 saniyə) gözləyir: hər Resend cəhdi 2,5 san, ən çox 3 hesab yoxlanılır.

### Hook olmadan (Supabase SMTP ilə)

`supabase/email-templates/*.html` faylları eyni dizaynda hazır Supabase şablonlarıdır (mövzular `README.md`-dədir). Onları Authentication → Email Templates bölməsinə yapışdırın. Bu yolda rotasiya yoxdur (Supabase-də tək SMTP server yazılır). Şablonları yenidən yaratmaq: `node scripts/build-email-templates.mjs`.

### Qeydiyyat: 6 rəqəmli kodla təsdiq

Qeydiyyatdan sonra sayt e-poçta 6 rəqəmli kod göndərir və tələbə onu qeydiyyat səhifəsindəki sahəyə yazır; kod təsdiqlənəndə hesab açılır və tələbə kabinetə düşür. Kodu yenidən göndərmək üçün 60 saniyəlik gözləmə var (CAPTCHA aktivdirsə o da tələb olunur).

Supabase tərəfi: Authentication → Sign In / Providers → **Email** → **Confirm email** aktiv, **Email OTP Length = 6**. Authentication → URL Configuration → **Site URL = https://sosial-is.info** (şifrə bərpası keçidi buna görə yönləndirir). Qeydiyyat təsdiqi məktubunda keçid yoxdur, yalnız kod var. Şifrə bərpası keçidlə qalır.
