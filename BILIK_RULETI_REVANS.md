# Bilik ruleti – animasiyalar, ilk izah, revanş

## Dəyişikliklər
- Rulet çarxı (giriş, lobbi, raund keçidi), dairəvi sayğac, can itirəndə silkələnmə, düz cavabda qığılcım, qalibə konfeti, səslər (söndürmək olar).
- 4 addımlı izah yalnız ilk girişdə çıxır (brauzerdə yadda qalır).
- Avatar seçimi bir düyməyə yığıldı.
- Oyun bitəndə sahib eyni kodla yeni oyun açır, hamı avtomatik keçir. Otaqdakı qələbələr sayılır.

## Tətbiq ardıcıllığı
1. `supabase/migrations/20261231000003_duel_rematch.sql` faylını bazada icra et (GitHub → Actions → "Supabase db push", `dry_run` söndürülmüş).
2. Frontend-i deploy et.
3. İki telefonla yoxla: oyun → revanş → ikinci oyun.

SQL və tam build burada işə salınmayıb. Sınaq: `supabase/tests/duel_smoke.sql` (sonuncu blok revanşı yoxlayır).
