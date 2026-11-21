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
