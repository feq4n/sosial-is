import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const run = (env: Record<string, string>) => spawnSync('node', ['scripts/bootstrap-super-admin.mjs'], { env: { PATH: process.env.PATH ?? '', ...env }, encoding: 'utf8' });

describe('scripts/bootstrap-super-admin.mjs', () => {
  it('kodda e-poçt sabit yazılmayıb', () => {
    const src = readFileSync('scripts/bootstrap-super-admin.mjs', 'utf8');
    expect(src).not.toMatch(/@gmail\.com/);
    expect(src).toContain('process.env.SUPER_ADMIN_EMAIL');
  });

  it('SUPABASE_URL və açar olmadan dayanır', () => {
    const r = run({});
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('SUPABASE_URL');
  });

  it('SUPER_ADMIN_EMAIL olmadan və ya yanlış formatda dayanır, şəbəkəyə çıxmır', () => {
    const base = { SUPABASE_URL: 'http://127.0.0.1:1', SUPABASE_SERVICE_ROLE_KEY: 'k' };
    const missing = run(base);
    expect(missing.status).toBe(1);
    expect(missing.stderr).toContain('SUPER_ADMIN_EMAIL');
    const bad = run({ ...base, SUPER_ADMIN_EMAIL: 'yanlis' });
    expect(bad.status).toBe(1);
    expect(bad.stderr).toContain('SUPER_ADMIN_EMAIL');
  });
});
