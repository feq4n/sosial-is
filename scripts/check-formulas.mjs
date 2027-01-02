import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

const file = process.argv[2];
if (!file) {
  console.error('İstifadə: node scripts/check-formulas.mjs suallar.json');
  process.exit(2);
}
const data = JSON.parse(readFileSync(file, 'utf8'));
const questions = [data].flat().flatMap((x) => x.questions ?? [x]);
const server = await createServer({
  configFile: false,
  root: fileURLToPath(new URL('..', import.meta.url)),
  logLevel: 'error',
  server: { middlewareMode: true, hmr: false, ws: false },
  optimizeDeps: { noDiscovery: true },
  esbuild: { jsx: 'automatic' },
});
const { default: MathText } = await server.ssrLoadModule('/src/components/MathText.tsx');
const raw = /\\[A-Za-z]+|\$|\^|[\p{L}∫∑]_[({\d]|sqrt|<=|>=|\[\[|\]\]/u;
let found = 0;
questions.forEach((question, i) => {
  for (const text of [question.q, ...(question.o ?? [])]) {
    const shown = renderToStaticMarkup(createElement(MathText, { text: String(text ?? '') })).replace(/<[^>]+>/g, '').replaceAll('&lt;', '<').replaceAll('&gt;', '>');
    if (!raw.test(shown)) continue;
    found++;
    console.log(`Sual ${question.n ?? i + 1}: ${text}`);
  }
});
console.log(`${questions.length} sual yoxlandı, ${found} mətn xam görünə bilər.`);
await server.close();
