# Bilik ruleti – mobil UX pass 3

- Raund panelində sağ qalan oyunçular arasından neçə nəfərin cavab verdiyi göstərilir.
- Cavab vaxtının zolağına `progressbar` semantikası və əlçatan dəyərlər əlavə edildi.
- Cavabını kilidləyən oyunçu üçün gözləmə vəziyyəti daha aydın göstərilir; qalan cavab sayı yenilənir.
- Gözləmə animasiyası kiçik CSS transform/opacity effektlərindən istifadə edir və reduced-motion rejimində dayanır.
- Oyun qaydaları, Supabase RPC-ləri və server məntiqi dəyişdirilməyib.

Qeyd: Bu dəyişikliklər vizual/əlçatanlıq qatındadır. Build və real cihaz testi ayrıca aparılmalıdır.
