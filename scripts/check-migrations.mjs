// PR-da supabase/migrations yoxlaması. İstifadə: node scripts/check-migrations.mjs <base-ref>   (məs. origin/main)
// Qaydalar: (1) ad formatı YYYYMMDDNNNNNN_ad.sql, (2) versiyalar unikaldır, (3) mövcud miqrasiya dəyişdirilmir/silinmir/adı dəyişmir,
// (4) yeni miqrasiya bazadakı ən son versiyadan SONRA gəlir (sıra pozulmasın).
import { execFileSync } from 'node:child_process';

const base = process.argv[2] ?? 'origin/main';
const DIR = 'supabase/migrations/';
const NAME_RE = /^(\d{14})_[a-z0-9_]+\.sql$/;
const git = (...a) => execFileSync('git', a, { encoding: 'utf8' }).trim();

const errors = [];
const baseFiles = git('ls-tree', '--name-only', `${base}`, '--', DIR).split('\n').filter(Boolean).map((p) => p.slice(DIR.length));
const lastBase = baseFiles.map((f) => NAME_RE.exec(f)?.[1]).filter(Boolean).sort().at(-1) ?? '';

const changes = git('diff', '--name-status', '-M', `${base}...HEAD`, '--', DIR).split('\n').filter(Boolean);
for (const line of changes) {
  const [status, ...paths] = line.split('\t');
  const file = paths[paths.length - 1].slice(DIR.length);
  if (status.startsWith('M') || status.startsWith('D') || status.startsWith('R')) {
    errors.push(`Mövcud miqrasiya dəyişdirilib/silinib/adı dəyişib (${status}): ${paths.join(' → ')}. Dəyişiklik üçün YENİ miqrasiya faylı yazın.`);
    continue;
  }
  const m = NAME_RE.exec(file);
  if (!m) { errors.push(`Ad formatı səhvdir: ${file} (gözlənilən: 20261101000001_aciqlama.sql)`); continue; }
  if (lastBase && m[1] <= lastBase) errors.push(`${file}: versiya (${m[1]}) bazadakı ən son versiyadan (${lastBase}) böyük olmalıdır.`);
}

const all = git('ls-files', DIR).split('\n').filter(Boolean).map((p) => p.slice(DIR.length));
const seen = new Map();
for (const f of all) {
  const v = NAME_RE.exec(f)?.[1];
  if (!v) continue;
  if (seen.has(v)) errors.push(`Təkrar versiya ${v}: ${seen.get(v)} və ${f}`);
  seen.set(v, f);
}

if (errors.length) { for (const e of errors) console.error(`::error::${e}`); process.exit(1); }
console.log(`Miqrasiya yoxlaması keçdi (${changes.length} dəyişiklik, ən son baza versiyası: ${lastBase || '—'}).`);
