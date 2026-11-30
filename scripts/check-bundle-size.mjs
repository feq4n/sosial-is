// Build-dən sonra dist/assets/*.js ölçüsünü (gzip) yoxlayır. İstifadə: node scripts/check-bundle-size.mjs [dist]
// Limitlər cari ölçüdən (~125 KB tək fayl, ~388 KB cəmi: jurnal, önizləmə, zolaq növbəsi və fərq admin səhifələri əlavə olundu) bir qədər yuxarıdır; yeni böyük asılılıq əlavə olunanda PR-ı dayandırır.
import { readdirSync, readFileSync, appendFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join } from 'node:path';

const MAX_FILE_KB = Number(process.env.MAX_FILE_KB ?? 125);
const MAX_TOTAL_KB = Number(process.env.MAX_TOTAL_KB ?? 395);
const dir = join(process.argv[2] ?? 'dist', 'assets');

const files = readdirSync(dir).filter((f) => f.endsWith('.js')).map((f) => ({ f, kb: gzipSync(readFileSync(join(dir, f))).length / 1024 }));
files.sort((a, b) => b.kb - a.kb);
const total = files.reduce((s, x) => s + x.kb, 0);

const lines = [
  '| Fayl | gzip (KB) |', '|---|---|',
  ...files.slice(0, 8).map((x) => `| ${x.f} | ${x.kb.toFixed(1)} |`),
  `| **Cəmi (${files.length} fayl)** | **${total.toFixed(1)}** (limit ${MAX_TOTAL_KB}) |`,
];
console.log(lines.join('\n'));
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Bundle ölçüsü\n${lines.join('\n')}\n`);

let bad = false;
for (const x of files) if (x.kb > MAX_FILE_KB) { console.error(`::error::${x.f} ${x.kb.toFixed(1)} KB > ${MAX_FILE_KB} KB`); bad = true; }
if (total > MAX_TOTAL_KB) { console.error(`::error::Cəmi JS ${total.toFixed(1)} KB > ${MAX_TOTAL_KB} KB`); bad = true; }
process.exit(bad ? 1 : 0);
