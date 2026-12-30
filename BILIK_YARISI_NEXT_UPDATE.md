# Bilik Yarışı – növbəti yeniləmə

## Əlavə edildi
- 3 ardıcıl düzgün cavabdan sonra Nitro krediti.
- Nitro-nu oyunçu özü aktivləşdirir.
- Aktiv Nitro növbəti düzgün cavabda məsafəni 2 dəfə artırır.
- Səhv cavab Nitro-nu sərf etmir; növbəti düzgün cavaba qədər aktiv qalır.
- Sual ekranında seriya və Nitro sayı göstərilir.
- Yarış trasına yüngül perspektiv və vizual dərinlik effektləri əlavə edildi.

## Migration
`supabase/migrations/20261230000006_bilik_yarisi_nitro.sql`

Migration əvvəlki Bilik Yarışı migration-ından sonra icra edilməlidir.

## Yoxlama qeydi
Bu mühitdə `npm ci` vaxt limitinə düşdüyünə görə TypeScript, lint, test və production build nəticələri təsdiqlənməyib. Supabase migration da canlı bazada icra edilməyib.
