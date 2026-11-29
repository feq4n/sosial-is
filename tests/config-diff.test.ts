import { describe, expect, it } from 'vitest';
import { diffConfig } from '@/lib/configDiff';
import { DEFAULT_CONFIG, normalizeConfig, type SiteConfig } from '@/lib/siteConfig';

const base = (): SiteConfig => normalizeConfig({});
const edit = (fn: (c: SiteConfig) => SiteConfig): SiteConfig => fn(structuredClone(base()));

describe('diffConfig', () => {
  it('eyni konfiqurasiya fərq vermir', () => {
    expect(diffConfig(base(), base())).toEqual([]);
  });

  it('rəng: ad və dəyərlər (qurulmayan rəng “standart” göstərilir)', () => {
    const after = edit((c) => ({ ...c, theme: { ...c.theme, light: { brand: '#1d4ed8' } } }));
    expect(diffConfig(base(), after)).toEqual([{ key: 'theme', label: 'Rəng (açıq rejim): Əsas rəng (düymələr, keçidlər)', from: 'standart', to: '#1d4ed8' }]);
    expect(diffConfig(after, base())[0]).toMatchObject({ from: '#1d4ed8', to: 'standart' });
  });

  it('elan zolağı söndürüldü', () => {
    const on = edit((c) => ({ ...c, features: { ...c.features, banner: { ...c.features.banner, enabled: true, text: 'Qəbul' } } }));
    const off = edit((c) => ({ ...c, features: { ...c.features, banner: { ...c.features.banner, enabled: false, text: 'Qəbul' } } }));
    expect(diffConfig(on, off)).toEqual([{ key: 'features', label: 'Elan zolağı', from: 'aktiv', to: 'söndürülüb' }]);
  });

  it('mətn dəyişikliyi admin etiketi ilə göstərilir', () => {
    const after = edit((c) => ({ ...c, texts: { ...c.texts, 'home.hero.login': 'Giriş' } }));
    const [d] = diffConfig(base(), after);
    expect(d.label).toBe('Mətn: Giriş düyməsi');
    expect([d.from, d.to]).toEqual(['standart', 'Giriş']);
  });

  it('menyu: əlavə, silmə, ad dəyişikliyi və gizlətmə', () => {
    const b = base();
    const first = b.nav[0];
    const after = edit((c) => ({ ...c, nav: [{ ...c.nav[0], label: 'Yeni ad', visible: false }, ...c.nav.slice(2), { id: 'x', label: 'Qəbul', to: '/p/qebul', visible: true }] }));
    const d = diffConfig(b, after);
    expect(d.find((x) => x.label.endsWith(': Qəbul'))).toMatchObject({ to: 'əlavə olundu' });
    expect(d.find((x) => x.label === `Menyu “Yeni ad”: ad`)).toMatchObject({ from: first.label, to: 'Yeni ad' });
    expect(d.find((x) => x.label === `Menyu “Yeni ad”: görünür`)).toMatchObject({ from: 'aktiv', to: 'söndürülüb' });
    expect(d.some((x) => x.to === 'silindi')).toBe(true);
  });

  it('sadə siyahı: domen əlavə/çıxarma', () => {
    const a = edit((c) => ({ ...c, auth: { ...c.auth, allowedDomains: ['adpk.edu.az'] } }));
    const b = edit((c) => ({ ...c, auth: { ...c.auth, allowedDomains: ['adpk.edu.az', 'mail.az'] } }));
    expect(diffConfig(a, b)).toEqual([{ key: 'auth', label: 'İcazəli e-poçt domenləri', from: '—', to: 'əlavə olundu: mail.az' }]);
  });

  it('xüsusi CSS yalnız uzunluqla göstərilir (məzmun sızmır)', () => {
    const after = edit((c) => ({ ...c, css: '.a{color:red}' }));
    expect(diffConfig(DEFAULT_CONFIG, after)).toEqual([{ key: 'custom_css', label: 'Xüsusi CSS', from: '0 simvol', to: '13 simvol' }]);
  });

  it('uzun mətn kəsilir', () => {
    const long = 'a'.repeat(200);
    const after = edit((c) => ({ ...c, features: { ...c.features, banner: { ...c.features.banner, text: long } } }));
    expect(diffConfig(base(), after)[0].to.length).toBeLessThanOrEqual(80);
  });
});
