# Bilik Yarışı V4

## Yeniliklər
- Realtime trigger artıq `race_rooms` və `race_players` sətirlərini yayımlamır. Yalnız `kind: invalidate` siqnalı göndərir.
- Broadcast serverdə və klientdə açıq kanal rejimində uyğunlaşdırılıb. Siqnalda cavab, profil və oyunçu məlumatı yoxdur; otağın real vəziyyəti yalnız üzv yoxlaması edən `race_state` RPC-si ilə oxunur.
- Trasın mövqeləri artıq cari liderə görə dəyişən miqyasdan istifadə etmir; sabit 10.000 m şkalası tətbiq edilib.
- Şəxsi irəliləyiş, cari mövqe, cavab verən oyunçuların sayı və sual vaxtının vizual göstəricisi əlavə edilib.
- Nəticə ekranında ilk üçlük podiumu və oyunçuların düzgün cavab sayı göstərilir.

## Yeni migration
`supabase/migrations/20261230000008_bilik_yarisi_safe_broadcast.sql`

Əvvəlki 00005, 00006 və 00007 migration-ları tətbiq olunubsa, yalnız 00008 migration-ını icra edin:

```bash
psql "$DATABASE_URL" -f supabase/migrations/20261230000008_bilik_yarisi_safe_broadcast.sql
```

## Yoxlama qeydi
- TypeScript transpile sintaksis yoxlaması aparılıb.
- Tam Vite build və ESLint yoxlaması aparıla bilmədi: bu iş mühitində `vite` və `eslint` executable-ləri yoxdur.
- Canlı Supabase üzərində multiplayer sınağı aparılmayıb.
