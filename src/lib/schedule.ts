import type { CellValue } from './xlsx';
import { normalize } from '@/utils/format';

export const clean = (v: CellValue): string => (v === null || v === undefined ? '' : String(v)).replace(/[\s\u00a0]+/g, ' ').trim();

export const canonicalGroup = (v: string) => clean(v).replace(/\s+/g, '').replace(/-/g, '/');

export const groupKey = (v: string) => normalize(canonicalGroup(v)).replace(/\s+/g, '');
export const nameKey = (v: string) => normalize(clean(v));

export const personKey = (v: string) => nameKey(v).split(' ').slice(0, 2).join(' ');

const escapeRe = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function cleanStudentName(raw: string, grp: string): string {
  let n = clean(raw);
  const prefix = /^[^\d]+/.exec(clean(grp).replace(/\s+/g, ''))?.[0];
  if (prefix) n = n.replace(new RegExp(`\\s*/?\\s*${escapeRe(prefix)}\\d{2}\\s*[/-]\\s*\\d{2}\\p{L}*$`, 'iu'), '');
  n = n.replace(/\s*\/\s*\p{L}+\d{2}\s*[/-]\s*\d{2}\p{L}*$/u, '');
  return clean(n);
}

const pad = (n: number) => String(n).padStart(2, '0');

export function serialToIso(n: number): string | null {
  if (!Number.isFinite(n) || n < 20000 || n > 80000) return null;
  const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(n) * 86400000);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

function validIso(y: number, m: number, d: number): string | null {
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return `${y}-${pad(m)}-${pad(d)}`;
}

export function parseDateText(s: string): string | null {
  let m = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/.exec(s);
  if (m) return validIso(Number(m[3]), Number(m[2]), Number(m[1]));
  m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
  return m ? validIso(Number(m[1]), Number(m[2]), Number(m[3])) : null;
}

export function parseTimeRange(s: string): { start: string; end: string } | null {
  const m = /^(\d{1,2})[:.](\d{2})\s*[-–—]\s*(\d{1,2})[:.](\d{2})$/.exec(s);
  if (!m) return null;
  const [h1, m1, h2, m2] = [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])];
  if (h1 > 23 || h2 > 23 || m1 > 59 || m2 > 59) return null;
  return { start: `${pad(h1)}:${pad(m1)}`, end: `${pad(h2)}:${pad(m2)}` };
}

export const minutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));

export function shiftFromSheetName(name: string): 1 | 2 | null {
  if (/(^|[^A-Za-zƏəİıŞşÇçĞğÖöÜü])II([^A-Za-zƏəİıŞşÇçĞğÖöÜü]|$)/.test(name)) return 2;
  if (/(^|[^A-Za-zƏəİıŞşÇçĞğÖöÜü])I([^A-Za-zƏəİıŞşÇçĞğÖöÜü]|$)/.test(name)) return 1;
  return null;
}

const MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avqust', 'sentyabr', 'oktyabr', 'noyabr', 'dekabr'];
const WEEKDAYS = ['bazar', 'bazar ertəsi', 'çərşənbə axşamı', 'çərşənbə', 'cümə axşamı', 'cümə', 'şənbə'];

export function dayLabel(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}
export function weekdayLabel(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
}
export const todayIso = (now = new Date()) => `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;

export function daysBetween(a: string, b: string): number {
  const t = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return Date.UTC(y, m - 1, d); };
  return Math.round((t(b) - t(a)) / 86400000);
}
export function countdownLabel(iso: string, today: string): string | null {
  const n = daysBetween(today, iso);
  if (n < 0) return null;
  if (n === 0) return 'Bu gün';
  if (n === 1) return 'Sabah';
  return `${n} gün qalıb`;
}

export const isoToDotted = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}`;

export const fileSlug = (title: string) => title.toLocaleLowerCase('az')
  .replace(/ə/g, 'e').replace(/ı/g, 'i').replace(/ş/g, 's').replace(/ç/g, 'c').replace(/ğ/g, 'g').replace(/ö/g, 'o').replace(/ü/g, 'u')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
