import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { contrast, isHex, normalizeHex } from '@/lib/color';
import { paletteFromBrand } from '@/lib/palette';
import { DEFAULT_CONFIG, DEFAULT_DARK, DEFAULT_LIGHT, ICON_NAMES, TOKEN_KEYS, changedKeys, configToRows, exportConfig, importConfig, normalizeConfig, sanitizeCss, validateDraft } from '@/lib/siteConfig';
import { buildThemeCss, buildThemeRules, splitRules } from '@/lib/themeCss';
import { ICONS } from '@/components/icons';
import { TEXTS } from '@/config/texts';

const css = readFileSync('src/index.css', 'utf8');
const block = (sel: string) => {
  const i = css.indexOf(`\n${sel} {`);
  return css.slice(i, css.indexOf('}', i));
};

describe('standart rənglər index.css ilə eynidir', () => {
  it.each([['light', ':root', DEFAULT_LIGHT], ['dark', '.dark', DEFAULT_DARK]] as const)('%s', (_n, sel, defs) => {
    const b = block(sel);
    for (const k of TOKEN_KEYS) {
      const m = new RegExp(`--${k}:\\s*(#[0-9a-fA-F]{6});`).exec(b);
      expect(m?.[1].toLowerCase(), `${sel} --${k}`).toBe(defs[k]);
    }
  });
});

describe('normalizeConfig', () => {
  it('boş giriş standart verir', () => { expect(normalizeConfig(null)).toEqual(DEFAULT_CONFIG); });
  it('yalnız hex rəngləri saxlayır', () => {
    const c = normalizeConfig({ theme: { light: { brand: '#ABC', ink: 'red', bg: 'url(x)', surface: '#112233;color:red' }, dark: { brand: '#112233' } } });
    expect(c.theme.light).toEqual({ brand: '#aabbcc' });
    expect(c.theme.dark).toEqual({ brand: '#112233' });
  });
  it('naməlum şrift, mətn açarı və qeyri-təhlükəsiz keçidləri atır', () => {
    const c = normalizeConfig({
      theme: { fontSans: 'Comic Evil', fontDisplay: 'Inter', fontScale: 999, containerWidth: 10 },
      texts: { 'home.hero.login': '  Giriş  ', 'yox.acar': 'x', 'home.hero.register': '' },
      nav: { items: [{ id: 'a', label: 'OK', to: '/x' }, { id: 'b', label: 'Pis', to: 'javascript:alert(1)' }, { id: 'c', label: 'Yad', to: '//evil.com' }, { id: 'd', label: 'Xarici', to: 'https://a.az' }] },
      branding: { logoUrl: 'http://x/y.png', faviconUrl: 'https://x.supabase.co/a.png' },
    });
    expect(c.theme.fontSans).toBe('');
    expect(c.theme.fontDisplay).toBe('Inter');
    expect(c.theme.fontScale).toBe(130);
    expect(c.theme.containerWidth).toBe(960);
    expect(c.texts).toEqual({ 'home.hero.login': 'Giriş' });
    expect(c.nav.map((n) => n.id)).toEqual(['a', 'd']);
    expect(c.branding.logoUrl).toBe('');
    expect(c.branding.faviconUrl).toBe('https://x.supabase.co/a.png');
  });
  it('ana səhifə bölmələri həmişə tam və təkrarsızdır', () => {
    const c = normalizeConfig({ home: { sections: [{ id: 'events', visible: false }, { id: 'events' }, { id: 'zzz' }] } });
    expect(c.home.sections.map((s) => s.id)).toEqual(['events', 'hero', 'quick', 'specialties', 'announcements', 'materials']);
    expect(c.home.sections[0].visible).toBe(false);
  });
  it('xüsusi CSS təmizlənir', () => {
    expect(sanitizeCss('@import url(x.css); a{color:red} <style>')).toBe(' a{color:red} ');
  });
});

describe('CSS qurucusu', () => {
  it('standart konfiqurasiya CSS yaratmır', () => { expect(buildThemeRules(DEFAULT_CONFIG)).toEqual([]); });
  it('açıq və tünd qaydalar ayrıdır, panel əlavə olunur', () => {
    const c = normalizeConfig({ theme: { light: { brand: '#123456' }, dark: { brand: '#abcdef' } } });
    const out = buildThemeCss(c);
    expect(out).toContain(':root:not(.dark), :root:not(.dark) .studio{--brand:#123456}');
    expect(out).toContain('.dark, .dark .studio{--brand:#abcdef}');
    const noPanel = buildThemeCss(normalizeConfig({ theme: { applyToPanel: false, light: { brand: '#123456' } } }));
    expect(noPanel).not.toContain('.studio');
  });
  it('forma, şrift və en tənzimləmələri', () => {
    const out = buildThemeCss(normalizeConfig({ theme: { fontSans: 'Inter', radius: 'sharp', shadow: 'none', fontScale: 110, containerWidth: 1400, animations: false, heroPattern: false } }));
    for (const s of ['--user-font-sans:"Inter"', '--radius-xl:', 'font-size:110%', '--container-7xl:1400px', '--shadow:none', 'animation:none', '.hero-pattern{display:none}']) expect(out).toContain(s);
  });
  it('splitRules mötərizə üzrə bölür', () => {
    expect(splitRules('a{b:c} @media (x){d{e:f}} g{h:i}')).toEqual(['a{b:c}', '@media (x){d{e:f}}', 'g{h:i}']);
  });
});

describe('rəng köməkçiləri və palitra', () => {
  it('hex yoxlaması', () => { expect(isHex('#abc')).toBe(true); expect(isHex('abc')).toBe(false); expect(normalizeHex('#ABC')).toBe('#aabbcc'); });
  it('tünd tema üçün brend rəngi oxunaqlı olur', () => {
    const p = paletteFromBrand('#1d4ed8');
    expect(contrast(p.dark.brand!, DEFAULT_DARK.bg)).toBeGreaterThanOrEqual(6);
    expect(contrast(p.light['brand-ink']!, p.light.brand!)).toBeGreaterThanOrEqual(4.5);
  });
});

describe('idxal / ixrac / yoxlama', () => {
  it('dövrə eyni nəticə verir', () => {
    const c = normalizeConfig({ theme: { light: { brand: '#123456' } }, texts: { 'home.hero.login': 'X' } });
    expect(importConfig(exportConfig(c))).toEqual(c);
    expect(changedKeys(DEFAULT_CONFIG, c).sort()).toEqual(['texts', 'theme']);
    expect(Object.keys(configToRows(c)).length).toBe(13);
  });
  it('səhv fayl rədd olunur', () => { expect(() => importConfig('xx')).toThrow(); expect(() => importConfig('{"a":1}')).toThrow(); });
  it('validateDraft səhvləri tapır', () => {
    const c = { ...DEFAULT_CONFIG, nav: [{ id: 'a', label: 'X', to: 'javascript:1', visible: true }], css: 'a{', features: { ...DEFAULT_CONFIG.features, banner: { enabled: true, text: '', url: '', tone: 'brand' as const, startsAt: '', endsAt: '' } } };
    expect(validateDraft(c).length).toBe(3);
    expect(validateDraft(DEFAULT_CONFIG)).toEqual([]);
  });
});

describe('reyestrlər', () => {
  it('ikon siyahısı komponentlərlə üst-üstə düşür', () => { expect(Object.keys(ICONS).sort()).toEqual([...ICON_NAMES].sort()); });
  it('mətn açarları təkrarsızdır', () => { expect(new Set(TEXTS.map((t) => t.key)).size).toBe(TEXTS.length); });
});
