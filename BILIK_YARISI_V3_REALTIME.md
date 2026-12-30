# Bilik Yarışı V3 – Realtime yeniləməsi

## Dəyişikliklər
- Yarış otağı və oyunçu cədvəllərində dəyişikliklər üçün Supabase Realtime Broadcast trigger-ləri əlavə edildi.
- Brauzer `race:<ROOM_CODE>` kanalına qoşulur və hadisə gələndə authoritative `race_state` snapshot-ını yeniləyir.
- Broadcast qaçırılarsa raund deadline-larının irəliləməsi üçün 1.5 saniyəlik ehtiyat polling saxlanılıb.
- Polling sorğuları üst-üstə düşməsin deyə eyni anda yalnız bir state yeniləməsinə icazə verilir.
- Cədvəllərə birbaşa client çıxışı açılmır; oyun vəziyyəti əvvəlki security-definer RPC-lərdən oxunur.

## Yeni migration
`supabase/migrations/20261230000007_bilik_yarisi_realtime.sql`

Bu migration `race_rooms` və `race_players` dəyişikliklərini `realtime.broadcast_changes` vasitəsilə otaq kanalına yayımlayır.

## Tətbiq
Migration-ları əvvəlki qaydada tətbiq et. Əgər `00005` və `00006` artıq icra olunubsa, yalnız `00007` migration-ını icra etmək kifayətdir.

## Yoxlama qeydi
Bu mühitdə layihənin `node_modules` qovluğunda ESLint/Vitest icra faylları mövcud deyil və ZIP-də `.git` qovluğu yoxdur. Buna görə lint, build və migration checker nəticələri təsdiqlənməyib. Real Supabase layihəsində iki və ya daha çox cihazla Realtime testi ayrıca aparılmalıdır.
