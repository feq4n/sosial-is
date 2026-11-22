import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const dir = 'supabase/email-templates';
const files = ['confirm-signup', 'recovery', 'magic-link', 'invite', 'email-change', 'reauthentication'];
const read = (n: string) => readFileSync(`${dir}/${n}.html`, 'utf8');

describe('rəsmi məktub loqosu', () => {
  it('public/email-logo.png mövcuddur və PNG-dir', () => {
    expect(existsSync('public/email-logo.png')).toBe(true);
    expect(readFileSync('public/email-logo.png').subarray(0, 4).toString('hex')).toBe('89504e47');
  });
});

describe('Supabase Auth məktub şablonları', () => {
  it.each(files)('%s: loqo, rəsmi ad, Azərbaycan dili və yalnız öz domenimiz', (name) => {
    const html = read(name);
    expect(html).toContain('https://sosial-is.info/email-logo.png');
    expect(html).toContain('ADPU-nun nəzdində Azərbaycan Dövlət Pedaqoji Kolleci');
    expect(html).toContain('lang="az"');
    expect(html).not.toMatch(/<script/i);
    const hosts = [...html.matchAll(/https?:\/\/([^/"'\s<]+)/g)].map((m) => m[1]);
    expect(hosts.every((h) => h === 'sosial-is.info')).toBe(true);
  });

  it.each(files.filter((f) => !['reauthentication', 'confirm-signup', 'recovery'].includes(f)))('%s: təsdiq keçidi dəyişəni var', (name) => {
    expect(read(name)).toContain('{{ .ConfirmationURL }}');
  });

  it.each(['reauthentication', 'confirm-signup', 'recovery'])('%s: 6 rəqəmli kodu göstərir', (name) => {
    expect(read(name)).toContain('{{ .Token }}');
  });

  it.each(['confirm-signup', 'recovery'])('%s: keçid yoxdur, yalnız kod', (name) => {
    expect(read(name)).not.toContain('{{ .ConfirmationURL }}');
  });

  it('email-change köhnə və yeni ünvanı göstərir', () => {
    const html = read('email-change');
    expect(html).toContain('{{ .Email }}');
    expect(html).toContain('{{ .NewEmail }}');
  });
});
