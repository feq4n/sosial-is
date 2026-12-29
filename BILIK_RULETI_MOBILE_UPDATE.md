# Bilik ruleti – mobil yeniləmə

## Dəyişikliklər

- Oyun giriş ekranı mobil ölçülər üçün yenidən quruldu.
- Lobbi kodu və dəvət linki bir toxunuşla kopyalanır.
- Sual variantları telefonda böyük toxunma sahələri ilə göstərilir; geniş ekranda iki sütuna keçir.
- Raund, qalan vaxt, sağ qalan oyunçular və canlar aydın görünür.
- Cavabdan sonra gözləmə, raund nəticəsi və oyun sonu vəziyyətləri ayrıca vizuallaşdırılır.
- Animasiya `prefers-reduced-motion` parametrinə hörmət edir.
- Oyun bitdikdən sonra periodik sorğular dayandırılır; lobby üçün sorğu intervalı bir qədər azaldılıb.
- Sual cavabının indeksini serverdə yoxlayan SQL sərtləşdirməsi əlavə edildi.
- 60 raund limiti götürüldü; 30-cu raunddan sonra mövcud qəfil ölüm qaydası oyunu yekunlaşdırmağa davam edir.

## Dəyişən fayllar

- `src/pages/dashboard/Duel.tsx`
- `supabase/migrations/20261230000002_duel_hardening.sql` (yeni)

## Tətbiq ardıcıllığı

1. Yeni SQL migration-u Supabase verilənlər bazasında icra et.
2. Frontend dəyişikliklərini GitHub-a göndər və Vercel deploy et.
3. İki ayrı hesab/telefonla lobby yaratma, qoşulma, cavab vermə, vaxtın bitməsi və oyunun sonunu yoxla.

Migration-u tətbiq etmədən frontend-i deploy etmək olar, amma server tərəfdə yeni cavab validasiyası və raund limiti düzəlişi aktiv olmayacaq.

## Yoxlama qeydi

TSX sintaksis yoxlaması uğurludur. Tam TypeScript/build/test yoxlaması bu mühitdə tamamlanmadı: `npm ci` vaxt limitinə çatdı və quraşdırma bitmədi. Supabase migration-u canlı verilənlər bazasında icra edilməyib.
