import { readZip } from '@/lib/zip';
import { readXlsx } from '@/lib/xlsx';
import type { Level, Question } from '@/lib/quiz';

/** c = -1: düzgün cavab tapılmayıb, admin əl ilə seçir. */
export interface Line { text: string; red?: boolean }
export const ACCEPT = '.docx,.pdf,.xlsx,.pptx,.txt,.md,.csv';

const Q = /^(\d{1,4})\s*[.)]\s*(.+)$/;
const O = /^([*+])?\s*[A-Ha-h]\s*[).]\s*(.+)$/;
const ANSWER = /^(?:düzgün\s+)?cavab\s*[:-]\s*([A-H])\b/i;

export function parseLines(lines: Line[], wrapped = false): Question[] {
  const out: Question[] = [];
  let cur: Question | undefined;
  let level: Level | undefined;
  for (const { text, red } of lines) {
    const head = /^(asan|orta|çətin)\s+suallar/.exec(text.trim().toLocaleLowerCase('az'));
    if (head) { level = head[1] === 'asan' ? 1 : head[1] === 'orta' ? 2 : 3; cur = undefined; continue; }
    // "A) x   B) y" bir sətirdə olarsa ayrılır
    for (const part of text.trim().split(/\s+(?=[*+]?[B-H]\)\s)/)) {
      const q = Q.exec(part), o = O.exec(part), a = ANSWER.exec(part);
      if (q) out.push((cur = { n: Number(q[1]), q: q[2], o: [], c: -1, level }));
      else if (!cur || !part) continue;
      else if (o) {
        const star = !!o[1] || /\s*\*$/.test(o[2]);
        if (star || red) cur.c = cur.o.length;
        cur.o.push(o[2].replace(/\s*\*$/, ''));
      } else if (a) {
        const n = a[1].toUpperCase().charCodeAt(0) - 65;
        if (n < cur.o.length) cur.c = n;
      } else if (wrapped && part !== part.toUpperCase()) {
        if (cur.o.length) cur.o[cur.o.length - 1] += ` ${part}`; else cur.q += ` ${part}`;
      }
    }
  }
  // Problemli suallar atılmır: admin onları görüb düzəldir
  return out;
}

const xmlDoc = (s: string) => new DOMParser().parseFromString(s, 'application/xml');
const tags = (el: Element | Document, t: string) => Array.from(el.getElementsByTagName(t));
const isRed = (v?: string | null) => /^(FF0000|C00000|EE0000)$/i.test(v ?? '');

async function docxLines(buf: Uint8Array): Promise<Line[]> {
  const zip = readZip(buf);
  const body = await zip.text('word/document.xml');
  if (!body) throw new Error('Word faylı oxunmadı.');
  // Word-un avtomatik nömrələməsi mətndə görünmür, numbering.xml-dən bərpa edilir
  const num = xmlDoc((await zip.text('word/numbering.xml')) ?? '<x/>');
  const val = (el: Element | undefined, t: string) => (el ? tags(el, `w:${t}`)[0]?.getAttribute('w:val') : undefined);
  const format = (p: Element) => {
    const id = val(p, 'numId'), lvl = val(p, 'ilvl') ?? '0';
    const ref = val(tags(num, 'w:num').find((n) => n.getAttribute('w:numId') === id), 'abstractNumId');
    const abs = tags(num, 'w:abstractNum').find((n) => n.getAttribute('w:abstractNumId') === ref);
    return val(abs && tags(abs, 'w:lvl').find((l) => l.getAttribute('w:ilvl') === lvl), 'numFmt');
  };
  return tags(xmlDoc(body), 'w:p').map((p) => {
    const runs = tags(p, 'w:r').map((r) => ({ t: tags(r, 'w:t').map((t) => t.textContent).join(''), red: isRed(val(r, 'color')) }));
    let text = runs.map((r) => r.t).join('').trim();
    const f = text && !Q.test(text) && !O.test(text) ? format(p) : undefined;
    if (f === 'decimal') text = `1. ${text}`; else if (f && /letter/i.test(f)) text = `A) ${text}`;
    return { text, red: runs.some((r) => r.red && r.t.trim()) };
  });
}

async function pptxLines(buf: Uint8Array): Promise<Line[]> {
  const zip = readZip(buf), out: Line[] = [];
  for (let i = 1; zip.has(`ppt/slides/slide${i}.xml`); i++) {
    for (const p of tags(xmlDoc((await zip.text(`ppt/slides/slide${i}.xml`))!), 'a:p')) {
      out.push({ text: tags(p, 'a:t').map((t) => t.textContent).join(''), red: tags(p, 'a:srgbClr').some((c) => isRed(c.getAttribute('val'))) });
    }
  }
  return out;
}

/** PDF-də rəng mətn qatında yoxdur, ona görə səhifə çəkilib sətrin pikselləri yoxlanır. */
async function pdfLines(buf: Uint8Array): Promise<Line[]> {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  const task = pdfjs.getDocument({ data: buf });
  const doc = await task.promise, out: Line[] = [];
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n), viewport = page.getViewport({ scale: 1.5 });
    canvas.width = viewport.width; canvas.height = viewport.height;
    await page.render({ canvas, viewport }).promise;
    let y: number | undefined, line: Line = { text: '' };
    for (const item of (await page.getTextContent()).items) {
      if (!('str' in item)) continue;
      const [px, py] = viewport.convertToViewportPoint(item.transform[4], item.transform[5]);
      if (y === undefined || Math.abs(py - y) > 4) { out.push((line = { text: '' })); y = py; }
      line.text += item.str;
      if (!item.str.trim()) continue;
      const d = ctx.getImageData(px, py - item.height * 1.5, Math.max(1, item.width * 1.5), Math.max(1, item.height * 1.5)).data;
      for (let i = 0; i < d.length; i += 4) if (d[i] > 150 && d[i + 1] < 90 && d[i + 2] < 90) { line.red = true; break; }
    }
  }
  await task.destroy();
  return out;
}

/** Cədvəl: Sual | A | B | C ... | (istəyə görə) düzgün hərf. */
export function parseRows(rows: string[][]): Question[] {
  return rows.flatMap((row) => {
    const cells = row.map((c) => c.trim()).filter(Boolean);
    const last = cells[cells.length - 1] ?? '';
    const letter = cells.length > 3 && /^[A-H]$/i.test(last) ? last.toUpperCase().charCodeAt(0) - 65 : -1;
    if (letter >= 0) cells.pop();
    const [q, ...raw] = cells;
    if (raw.length < 2 || /^sual$/i.test(q)) return [];
    const star = raw.findIndex((x) => /^\*|\*$/.test(x));
    const c = star >= 0 ? star : letter < raw.length ? letter : -1;
    return [{ q: q.replace(/^\d+\s*[.)]\s*/, ''), o: raw.map((x) => x.replace(/^\*\s*|\s*\*$/g, '')), c }];
  });
}

export async function importQuiz(file: File): Promise<Question[]> {
  if (file.size > 15 * 1024 * 1024) throw new Error('Fayl 15 MB-dan böyükdür.');
  const ext = file.name.split('.').pop()?.toLowerCase();
  const buf = new Uint8Array(await file.arrayBuffer());
  if (ext === 'docx') return parseLines(await docxLines(buf));
  if (ext === 'pptx') return parseLines(await pptxLines(buf));
  if (ext === 'pdf') return parseLines(await pdfLines(buf), true);
  if (ext === 'xlsx') {
    const book = await readXlsx(buf);
    return parseRows(book.sheets.flatMap((s) => Array.from(s.rows.values(), (r) => Array.from(r.entries()).sort((a, b) => a[0] - b[0]).map(([, v]) => String(v ?? '')))));
  }
  if (ext && ['txt', 'md', 'csv'].includes(ext)) {
    const lines = new TextDecoder().decode(buf).split(/\r?\n/);
    const asText = parseLines(lines.map((text) => ({ text })));
    return ext === 'csv' && !asText.length ? parseRows(lines.map((l) => l.split(l.includes(';') ? ';' : ','))) : asText;
  }
  throw new Error('Bu format oxunmur. Mətni kopyalayıb aşağıdakı xanaya yapışdırın.');
}
