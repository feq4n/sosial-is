import { DEFAULT_CONTAINER, DEFAULT_DARK, DEFAULT_LIGHT, FONTS, TOKEN_KEYS, type SiteConfig, type TokenMap } from '@/lib/siteConfig';

/**
 * Konfiqurasiyadan CSS qaydaları qurur. CSP `<style>` elementini bloklayır (style-src 'self'), ona görə nəticə
 * CSSOM ilə (adoptedStyleSheets / insertRule) tətbiq olunur; inline atribut isə yalnız style-src-attr ilə icazəlidir.
 *
 * Seçici ehtiyatı: `:root:not(.dark)` (açıq) və `.dark` (tünd) bir-birinə qarışmır, yəni yalnız açıq rəng dəyişdirilibsə
 * tünd tema standart qalır. `.studio` (kabinet/admin) qaydaları index.css-dəki `.studio` bloklarından sonra gəlir və onları əzir.
 */

const decl = (m: TokenMap) => TOKEN_KEYS.filter((k) => m[k]).map((k) => `--${k}:${m[k]}`).join(';');

const RADIUS_MULT = { sharp: 0.25, default: 1, soft: 1.4, round: 2 } as const;
const rem = (n: number) => `${Math.round(n * 1000) / 1000}rem`;

const SHADOWS = {
  none: { sm: 'none', lg: 'none' },
  soft: { sm: '0 1px 2px rgb(0 0 0 / 0.04)', lg: '0 6px 16px -8px rgb(0 0 0 / 0.14)' },
  strong: { sm: '0 2px 4px rgb(0 0 0 / 0.1), 0 10px 24px -8px rgb(0 0 0 / 0.22)', lg: '0 4px 8px rgb(0 0 0 / 0.12), 0 28px 56px -16px rgb(0 0 0 / 0.4)' },
} as const;

export function buildThemeRules(cfg: SiteConfig): string[] {
  const t = cfg.theme;
  const rules: string[] = [];
  const panel = t.applyToPanel;

  const light = decl(t.light);
  if (light) rules.push(`:root:not(.dark)${panel ? ', :root:not(.dark) .studio' : ''}{${light}}`);
  const dark = decl(t.dark);
  if (dark) rules.push(`.dark${panel ? ', .dark .studio' : ''}{${dark}}`);

  const fonts: string[] = [];
  if (t.fontSans && FONTS[t.fontSans]) fonts.push(`--user-font-sans:${FONTS[t.fontSans].stack}`);
  if (t.fontDisplay && FONTS[t.fontDisplay]) fonts.push(`--user-font-display:${FONTS[t.fontDisplay].stack}`);
  if (fonts.length) rules.push(`:root{${fonts.join(';')}}`);

  if (t.fontScale !== 100) rules.push(`html{font-size:${t.fontScale}%}`);

  if (t.radius !== 'default') {
    const m = RADIUS_MULT[t.radius];
    rules.push(`:root{--radius-md:${rem(0.375 * m)};--radius-lg:${rem(0.5 * m)};--radius-xl:${rem(0.75 * m)};--radius-2xl:${rem(m)};--radius-3xl:${rem(1.5 * m)}}`);
    if (panel) rules.push(`.studio .rounded-3xl,.studio .rounded-2xl{border-radius:${rem(0.625 * m)}}.studio .rounded-xl{border-radius:${rem(0.5 * m)}}`);
  }

  if (t.shadow !== 'default') {
    const s = SHADOWS[t.shadow];
    rules.push(`:root:not(.dark),.dark,:root:not(.dark) .studio,.dark .studio{--shadow:${s.sm};--shadow-lg:${s.lg}}`);
  }

  if (t.containerWidth !== DEFAULT_CONTAINER) rules.push(`:root{--container-7xl:${t.containerWidth}px}`);
  if (!t.animations) rules.push('*,*::before,*::after{animation:none!important;transition:none!important}html{scroll-behavior:auto}');
  if (!t.heroPattern) rules.push('.hero-pattern{display:none}');

  if (cfg.css) rules.push(...splitRules(cfg.css));
  return rules;
}

export const buildThemeCss = (cfg: SiteConfig) => buildThemeRules(cfg).join('\n');

/** Üst səviyyəli `}` üzrə qaydalara bölür (insertRule ehtiyat yolu üçün). Mötərizə balansı pozulubsa qalan hissə atılır. */
export function splitRules(css: string): string[] {
  const out: string[] = [];
  let depth = 0, start = 0;
  for (let i = 0; i < css.length; i++) {
    const c = css[i];
    if (c === '{') depth++;
    else if (c === '}') {
      depth = Math.max(0, depth - 1);
      if (depth === 0) { const r = css.slice(start, i + 1).trim(); if (r) out.push(r); start = i + 1; }
    } else if (c === ';' && depth === 0) {
      const r = css.slice(start, i + 1).trim();
      if (r) out.push(r);
      start = i + 1;
    }
  }
  return out;
}

/** Brauzerin `<meta name="theme-color">` dəyəri (açıq: əsas rəng, tünd: tünd fon). */
export const themeColors = (cfg: SiteConfig) => ({
  light: cfg.theme.light.brand ?? DEFAULT_LIGHT.brand,
  dark: cfg.theme.dark.bg ?? DEFAULT_DARK.bg,
});

/** Səhifə yüklənərkən (React-dən əvvəl) tətbiq olunan kiçik keş: rəng "yanıb-sönməsinin" qarşısını alır. */
export const BOOT_KEY = 'sosial-is-site-boot';
export interface BootPayload { css: string; mode: 'system' | 'light' | 'dark'; light: string; dark: string }
export const bootPayload = (cfg: SiteConfig): BootPayload => ({ css: buildThemeCss(cfg), mode: cfg.theme.defaultMode, ...themeColors(cfg) });

/* ------------------------------ CSSOM tətbiqi ------------------------------ */

declare global { interface Window { __siteSheet?: CSSStyleSheet } }

let fallbackEl: HTMLStyleElement | null = null;

/** CSS qaydalarını CSP-yə uyğun yolla tətbiq edir. */
export function applyCss(rules: string[]): void {
  if (typeof document === 'undefined') return;
  const css = rules.join('\n');
  const doc = document as Document & { adoptedStyleSheets?: CSSStyleSheet[] };
  if (typeof CSSStyleSheet !== 'undefined' && 'replaceSync' in CSSStyleSheet.prototype && Array.isArray(doc.adoptedStyleSheets)) {
    const sheet = window.__siteSheet ?? new CSSStyleSheet();
    sheet.replaceSync(css);
    if (!doc.adoptedStyleSheets.includes(sheet)) doc.adoptedStyleSheets = [...doc.adoptedStyleSheets, sheet];
    window.__siteSheet = sheet;
    return;
  }
  // Ehtiyat: boş <style> yaradılır, qaydalar CSSOM ilə əlavə olunur (məzmun mətni deyil, ona görə CSP bloklamır).
  if (!fallbackEl || !fallbackEl.isConnected) { fallbackEl = document.createElement('style'); fallbackEl.setAttribute('data-site-theme', ''); document.head.appendChild(fallbackEl); }
  const sheet = fallbackEl.sheet;
  if (!sheet) return;
  while (sheet.cssRules.length) sheet.deleteRule(0);
  for (const r of rules) { try { sheet.insertRule(r, sheet.cssRules.length); } catch { /* səhv qayda atlanır */ } }
}
