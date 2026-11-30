# Sosial İş Design Notes

Derived from UI/UX Pro Max searches (color, typography, landing, ux domains), adapted to the existing React 19, Tailwind 4 and token system.

## Typography
- Original fonts kept: Bricolage Grotesque (headings) and Manrope (body).

## Public site
- Tokens (`src/index.css`): placeholder, accent and input border colors raised to WCAG contrast; warm `warn` tone for important announcements.
- Home: hero with institution chip, real-data proof counts (materials and upcoming events only, hidden in sample mode), quick access tiles, stronger section headers.
- Layout: institution strip above the header on large screens, footer with brand rule, 44px touch targets.

## Panel (student cabinet and admin), Supabase Studio inspired
- Scoped `.studio` tokens in `src/index.css`: neutral light and dark surfaces, green accent, tighter radii, flat cards. Contrast checked: light brand #14754c (5.71:1 on white), dark brand #3ecf8e (8.54:1 on #1c1c1c).
- `src/layouts/AppShell.tsx`: floating pill dock (Supabase style round icon buttons, tooltips on desktop) on every screen size: first 4 items on mobile, 6 on wider screens, plus a "Menyu" popover with the rest, account and logout. Slim top bar with breadcrumb.
- Chat button (mobile) and toasts sit above the dock.
- No Supabase, routing, auth, data or business logic was changed.

## Jurnal, seçmə bərpa, zolaq növbəsi, önizləmə, statik SEO (v5)

- **Miqrasiya:** `20261130000001_audit_log_and_previews.sql` (yeni cədvəllər `admin_audit_log`, `site_config_previews`, tətiklər, `get_site_preview`). Deploydan əvvəl Supabase-də işə salın.
- **Hərəkət jurnalı** (`/admin/activity`): "Sayt tənzimləmələri" (tarixçə + müəllif + fərq + iki versiyanın müqayisəsi) və "Məzmun əməliyyatları" (elan, material, tədbir, form, ixtisas, əməkdaş, əlavə səhifə, rol). Məzmun jurnalını bazadakı tətiklər yazır (müştəri yaza bilməz); giriş etməmiş kontekst (service_role, skriptlər) jurnala düşmür. Son 5000 sətir saxlanılır.
- **Seçmə bərpa:** tarixçədə "Bu versiyaya qayıt" bölmələr üzrə fərqi göstərir; yalnız seçilən bölmələr qaytarılır.
- **Zolaq növbəsi:** `features.bannerQueue` (≤10). Göstərilən zolaq: əvvəlcə əsas zolaq, görünmürsə növbədən vaxtı çatmış ilk zolaq; başlama/bitmə anında özü dəyişir.
- **Önizləmə linki:** Görünüş səhifəsində "Önizləmə linki" saxlanmamış qaralamanı 48 saatlıq qeyd kimi yazır; `/?preview=<uuid>` açan brauzer həmin qaralamanı görür (noindex, "Bağla" düyməsi). Yalnız admin yaradır; ziyarətçi yalnız id ilə `get_site_preview` vasitəsilə oxuyur.
- **Statik SEO:** `api/seo.ts` yalnız bot istifadəçi agentləri üçün (`vercel.json` rewrite) index.html-in başlıq/təsvir/şəkil teqlərini admin SEO tənzimləməsinə və elan başlığına görə doldurur. Adi istifadəçilərə təsir etmir. Mühit: mövcud `SUPABASE_URL`/`VITE_SUPABASE_URL` və publishable açar.
- **Bundle limiti:** ümumi JS limiti 380 → 395 KB (cari 388 KB).

### Təhlükəsizlik baxışı (v6)
- Miqrasiya real Postgres 16-da (Supabase kimi rollar/`auth.uid()` stub ilə) yoxlandı: jurnalı yalnız admin oxuyur; admin də daxil müştəri yaza/dəyişə/silə bilmir; trigger funksiyaları RPC ilə çağırıla bilmir; prune 5000-də saxlayır; `auth.uid()` boş kontekst (service_role/skript) jurnala düşmür; önizləmə yalnız admin tərəfindən `snapshot` sütunu ilə yazılır, anon yalnız `get_site_preview(id)` ilə və vaxtı bitməyibsə oxuyur, böyük snapshot rədd olunur, köhnə önizləmələr təmizlənir.
- Düzəlişlər: `admin_audit_log.actor_id`-də FK götürüldü (hesab silinəndə jurnal yazısı məzmun əməliyyatını bloklamasın, sətir qalır); `api/seo.ts` yalnız öz host-larından (`SITE_URL`, `*.vercel.app`, Vercel host dəyişənləri) `index.html` götürür; SEO tənzimləməsindən yalnız məlum səhifə id-ləri oxunur (`__proto__` və s. nəzərə alınmır).
- Qalan risk (qəbul olunub): `/api/seo` hər elan id-si üçün bir Supabase sorğusu edir; CDN keşi (5 dəq) və publishable açar riski məhdudlaşdırır. Çox sorğu görsəniz Vercel WAF rate-limit əlavə edin.
