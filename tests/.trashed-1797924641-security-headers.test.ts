import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const config = JSON.parse(readFileSync('vercel.json', 'utf8')) as { headers: { source: string; headers: { key: string; value: string }[] }[] };
const globalHeaders = config.headers.find((h) => h.source === '/(.*)')!.headers;
const header = (k: string) => globalHeaders.find((h) => h.key === k)?.value;

const directives = (csp: string) => Object.fromEntries(csp.split(';').map((d) => d.trim()).filter(Boolean).map((d) => { const [name, ...v] = d.split(/\s+/); return [name, v]; }));

describe('vercel.json təhlükəsizlik başlıqları', () => {
  const csp = directives(header('Content-Security-Policy') ?? '');

  it('CSP enforce rejimindədir, Report-Only qalmayıb', () => {
    expect(header('Content-Security-Policy')).toBeTruthy();
    expect(header('Content-Security-Policy-Report-Only')).toBeUndefined();
  });

  it('skript yalnız eyni mənşədən gəlir (inline və eval yoxdur)', () => {
    expect(csp['script-src']).toEqual(["'self'", 'https://challenges.cloudflare.com']); // yalnız Turnstile CAPTCHA
    expect(JSON.stringify(csp)).not.toContain('unsafe-eval');
    expect(csp['script-src']).not.toContain("'unsafe-inline'");
  });

  it('lazım olan mənbələr icazəlidir', () => {
    expect(csp['style-src']).toEqual(expect.arrayContaining(["'self'", 'https://fonts.googleapis.com']));
    expect(csp['font-src']).toContain('https://fonts.gstatic.com');
    expect(csp['img-src']).toEqual(expect.arrayContaining(["'self'", 'data:', 'https://*.supabase.co']));
    expect(csp['connect-src']).toEqual(expect.arrayContaining(["'self'", 'https://*.supabase.co', 'wss://*.supabase.co', 'https://challenges.cloudflare.com']));
    expect(csp['frame-src']).toEqual(['https://challenges.cloudflare.com']);
  });

  it('çərçivə, base və object məhdudiyyətləri var', () => {
    expect(csp['frame-ancestors']).toEqual(["'none'"]);
    expect(csp['base-uri']).toEqual(["'self'"]);
    expect(csp['object-src']).toEqual(["'none'"]);
    expect(csp['default-src']).toEqual(["'self'"]);
  });

  it('HSTS təyin olunub', () => {
    expect(header('Strict-Transport-Security')).toMatch(/^max-age=\d{7,}/);
  });

  it('index.html-də inline skript yoxdur (CSP ilə uyğundur)', () => {
    const html = readFileSync('index.html', 'utf8');
    const inline = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>/g)];
    expect(inline).toHaveLength(0);
    expect(html).toContain('/theme-init.js');
  });

  it('theme-init.js mövcuddur və rewrite-dan çıxarılıb', () => {
    expect(readFileSync('public/theme-init.js', 'utf8')).toContain('sosial-is-theme');
    expect(JSON.stringify(config)).toContain('theme-init');
  });
});
