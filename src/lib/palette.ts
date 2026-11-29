import { contrast, darken, lighten, mix, normalizeHex, readableOn } from '@/lib/color';
import { DEFAULT_DARK, DEFAULT_LIGHT, type TokenMap } from '@/lib/siteConfig';

/** Bir əsas rəngdən açıq və tünd tema üçün uyğun palitra hazırlayır (yalnız brend/vurğu tokenləri; neytral fonlar toxunulmaz qalır). */
export function paletteFromBrand(input: string): { light: TokenMap; dark: TokenMap } {
  const brand = normalizeHex(input);

  // Tünd temada əsas rəng tünd fonda oxunaqlı olmalıdır (kontrast ≥ 6): lazım olsa açılır.
  let darkBrand = brand;
  for (let t = 0; contrast(darkBrand, DEFAULT_DARK.bg) < 6 && t < 20; t++) darkBrand = lighten(darkBrand, 0.08);

  return {
    light: {
      brand,
      'brand-dark': darken(brand, 0.25),
      'brand-ink': readableOn(brand),
      'brand-soft': lighten(brand, 0.9),
      accent: brand,
      'accent-soft': lighten(brand, 0.86),
      'accent-ink': darken(brand, 0.5),
    },
    dark: {
      brand: darkBrand,
      'brand-dark': darken(darkBrand, 0.15),
      'brand-ink': readableOn(darkBrand),
      'brand-soft': mix(DEFAULT_DARK.bg, darkBrand, 0.16),
      accent: lighten(darkBrand, 0.12),
      'accent-soft': mix(DEFAULT_DARK.bg, darkBrand, 0.2),
      'accent-ink': readableOn(lighten(darkBrand, 0.12)),
    },
  };
}

export const PRESETS: { id: string; label: string; brand: string | null }[] = [
  { id: 'default', label: 'Standart (yaşıl)', brand: null },
  { id: 'blue', label: 'Mavi', brand: '#1d4ed8' },
  { id: 'ocean', label: 'Okean', brand: '#0e7490' },
  { id: 'violet', label: 'Bənövşəyi', brand: '#6d28d9' },
  { id: 'orange', label: 'Narıncı', brand: '#c2410c' },
  { id: 'red', label: 'Qırmızı', brand: '#b91c1c' },
  { id: 'pink', label: 'Çəhrayı', brand: '#be185d' },
  { id: 'mono', label: 'Qara-ağ', brand: '#262626' },
];

/** Oxunaqlılıq yoxlaması üçün cütlər: [mətn, fon, izah]. WCAG AA: adi mətn üçün ≥ 4.5. */
export const CONTRAST_PAIRS: [keyof typeof DEFAULT_LIGHT, keyof typeof DEFAULT_LIGHT, string][] = [
  ['ink', 'bg', 'Əsas mətn / səhifə fonu'],
  ['muted', 'bg', 'İkinci dərəcəli mətn / səhifə fonu'],
  ['muted', 'surface', 'İkinci dərəcəli mətn / kart'],
  ['brand-ink', 'brand', 'Düymə mətni / əsas rəng'],
  ['brand', 'bg', 'Keçid mətni (əsas rəng) / səhifə fonu'],
  ['danger-ink', 'danger', 'Silmə düyməsi mətni / xəta rəngi'],
  ['warn', 'warn-soft', 'Xəbərdarlıq mətni / fonu'],
  ['accent-ink', 'accent-soft', 'Vurğu mətni / fonu'],
  ['placeholder', 'field', 'Sahə izahı / sahə fonu'],
];
