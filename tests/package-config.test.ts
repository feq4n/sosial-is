import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as { scripts: Record<string, string>; dependencies: Record<string, string>; devDependencies: Record<string, string> };

describe('package.json', () => {
  it('build alətləri yalnız devDependencies-dədir', () => {
    for (const name of ['vite', '@vitejs/plugin-react', '@tailwindcss/vite']) {
      expect(pkg.dependencies[name]).toBeUndefined();
      expect(pkg.devDependencies[name]).toBeDefined();
    }
  });

  it('dev skripti şəbəkəyə açılmır', () => {
    expect(pkg.scripts.dev).not.toContain('--host');
  });

  it('vite həssas olmayan versiyadadır (>6.4.3)', () => {
    const lock = JSON.parse(readFileSync('package-lock.json', 'utf8')) as { packages: Record<string, { version: string }> };
    const [major, minor, patch] = lock.packages['node_modules/vite'].version.split('.').map(Number);
    expect(major > 6 || (major === 6 && (minor > 4 || (minor === 4 && patch > 3)))).toBe(true);
  });
});

describe('lint və CI', () => {
  it('lint skripti ESLint işlədir və lazım olan paketlər quraşdırılıb', () => {
    expect(pkg.scripts.lint).toContain('eslint');
    for (const name of ['eslint', 'typescript-eslint', 'eslint-plugin-react-hooks']) expect(pkg.devDependencies[name]).toBeDefined();
    expect(readFileSync('eslint.config.js', 'utf8')).toContain('react-hooks/rules-of-hooks');
  });

  it('GitHub Actions workflow-u npm ci, tsc, vitest və build addımlarını işlədir', () => {
    const yml = readFileSync('.github/workflows/ci.yml', 'utf8');
    for (const step of ['npm ci', 'tsc --noEmit', 'vitest run', 'npm run build']) expect(yml).toContain(step);
  });
});

describe('manifest.webmanifest', () => {
  const manifest = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8')) as { icons: { src: string; sizes: string; purpose?: string }[] };

  it('maskable ikonlar var və fayllar mövcuddur', () => {
    const maskable = manifest.icons.filter((i) => i.purpose === 'maskable');
    expect(maskable.map((i) => i.sizes).sort()).toEqual(['192x192', '512x512']);
    for (const i of maskable) expect(existsSync(`public${i.src}`)).toBe(true);
  });

  it('adi ikonlar purpose any-dir və maskable ilə qarışdırılmayıb', () => {
    const plain = manifest.icons.filter((i) => !i.purpose);
    expect(plain.map((i) => i.src)).toEqual(['/icon-192.png', '/icon-512.png']);
    expect(manifest.icons.every((i) => !(i.purpose ?? '').includes('any maskable'))).toBe(true);
  });
});

describe('vite.config.ts', () => {
  it('production build-də Supabase dəyişənləri yoxdursa dayanır (səssiz nümunə rejimin qarşısı)', () => {
    const cfg = readFileSync('vite.config.ts', 'utf8');
    expect(cfg).toContain('require-supabase-env');
    expect(cfg).toContain('ALLOW_SAMPLE_BUILD');
  });
});
