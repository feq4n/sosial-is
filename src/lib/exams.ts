import type { CellValue, Sheet, Workbook } from './xlsx';
import { normalize } from '@/utils/format';
import { canonicalGroup, clean, cleanStudentName, fileSlug, groupKey, isoToDotted, minutes, nameKey, parseDateText, parseTimeRange, personKey, serialToIso } from './schedule';
import type { Issue } from './colloquium';

export interface ExamRow {
  name: string;
  grp: string;
  subject: string;
  exam_date: string | null;
  start_time: string | null;
  end_time: string | null;
  format: string | null;
  place: string | null;
}

export interface ExamImportResult {
  rows: ExamRow[];
  issues: Issue[];
  stats: { sheets: string[]; rows: number; students: number; groups: number; firstDate: string | null; lastDate: string | null };
}

type Col = 'name' | 'subject' | 'group' | 'date' | 'time' | 'note' | 'status';
type Header = { row: number; cols: Partial<Record<Col, number>> };

const MATCH: [Col, (t: string) => boolean][] = [
  ['name', (t) => t.startsWith('telebe') && t !== 'telebe sayi'],
  ['subject', (t) => t.startsWith('fenn')],
  ['group', (t) => t === 'qrup'],
  ['date', (t) => t === 'tarix'],
  ['time', (t) => t === 'saat'],
  ['note', (t) => t === 'qeyd' || t === 'imtahan formasi'],
  ['status', (t) => t === 'cedvel statusu'],
];

function findHeader(sheet: Sheet): (Header & { main: boolean }) | null {
  for (let r = 1; r <= Math.min(sheet.maxRow, 15); r++) {
    const cols: Header['cols'] = {};
    let main = false;
    for (let c = 1; c <= sheet.maxCol; c++) {
      const text = normalize(clean(sheet.cell(r, c)));
      const hit = text ? MATCH.find(([key, test]) => cols[key] === undefined && test(text)) : undefined;
      if (!hit) continue;
      cols[hit[0]] = c;
      if (hit[0] === 'name') main = text.includes('soyad');
    }
    if (cols.name && cols.subject && cols.group && cols.date) return { row: r, cols, main };
  }
  return null;
}

export function parseExamTime(text: string): { start: string; end: string; place: string | null } | null {
  const m = /^(\d{1,2}[:.]\d{2}\s*[-–—]\s*\d{1,2}[:.]\d{2})(?:\s+(.+))?$/.exec(clean(text));
  const range = m ? parseTimeRange(m[1]) : null;
  return range && minutes(range.start) < minutes(range.end) ? { ...range, place: m?.[2]?.slice(0, 120) ?? null } : null;
}

const toDate = (v: CellValue) => (typeof v === 'number' ? serialToIso(v) : parseDateText(clean(v)));
const rowKey = (name: string, grp: string, subject: string) => `${groupKey(grp)}|${nameKey(name)}|${nameKey(subject)}`;

export function importExams(wb: Workbook, opts: { groups?: string[] } = {}): ExamImportResult {
  const issues: Issue[] = [];
  const rows: ExamRow[] = [];
  const sheets: string[] = [];
  const allowed = opts.groups?.length ? new Set(opts.groups.map(groupKey)) : null;
  const seen = new Set<string>();
  const subjects = new Set<string>();
  const removedKeys = new Set<string>();
  const others: { sheet: Sheet; header: Header }[] = [];
  const added: string[] = [];
  let outside = 0;
  let removed = 0;
  let duplicates = 0;

  for (const sheet of wb.sheets) {
    const header = findHeader(sheet);
    if (!header) continue;
    if (!header.main) { others.push({ sheet, header }); continue; }
    sheets.push(sheet.name);
    const { cols } = header;
    const before = new Set(subjects);
    const first = sheets.length === 1;
    let extra = 0;
    for (let r = header.row + 1; r <= sheet.maxRow; r++) {
      const get = (c?: number) => (c ? sheet.cell(r, c) : null);
      const raw = clean(get(cols.name));
      const subject = clean(get(cols.subject));
      const grpRaw = clean(get(cols.group));
      if (!raw && !subject && !grpRaw) continue;
      const where = `${sheet.name}, sətir ${r}`;
      const name = cleanStudentName(raw, grpRaw);
      if (name.length < 3 || name.length > 200 || !subject || subject.length > 300 || !grpRaw || grpRaw.length > 30) {
        issues.push({ level: 'warning', message: 'Sətir buraxıldı: ad, fənn və ya qrup boşdur və ya uzunluğu düzgün deyil.', where });
        continue;
      }
      const grp = canonicalGroup(grpRaw);
      if (allowed && !allowed.has(groupKey(grp))) { outside++; continue; }
      const key = rowKey(name, grp, subject);
      const status = clean(get(cols.status));
      if (normalize(status).startsWith('cixarilib')) { removed++; removedKeys.add(key); continue; }
      const dateCell = get(cols.date);
      const date = toDate(dateCell);
      if (!date && clean(dateCell)) issues.push({ level: 'warning', message: `Tarix tanınmadı: «${clean(dateCell)}».`, where });
      const timeText = clean(get(cols.time));
      const time = date && timeText ? parseExamTime(timeText) : null;
      if (date && timeText && !time) issues.push({ level: 'warning', message: `Saat tanınmadı: «${timeText}».`, where });
      const dedupe = `${key}|${date}|${time?.start}`;
      if (seen.has(dedupe)) { duplicates++; continue; }
      seen.add(dedupe);
      if (!first && !before.has(key)) { extra++; issues.push({ level: 'warning', message: `Bu sətir yalnız «${sheet.name}» vərəqindədir: ${name} (${grp}), «${subject}». Yoxlayın.`, where }); }
      subjects.add(key);
      rows.push({
        name, grp, subject, exam_date: date, start_time: time?.start ?? null, end_time: time?.end ?? null,
        format: clean(get(cols.note)).slice(0, 120) || null,
        place: (/:\s*(.+)$/.exec(status)?.[1] ?? time?.place ?? '').slice(0, 120) || null,
      });
    }
    if (extra) added.push(`${sheet.name}: ${extra}`);
  }

  for (const { sheet, header } of others) {
    let missing = 0;
    for (let r = header.row + 1; r <= sheet.maxRow; r++) {
      const get = (c?: number) => clean(c ? sheet.cell(r, c) : null);
      const [name, grp, subject] = [get(header.cols.name), get(header.cols.group), get(header.cols.subject)];
      if (!name || !grp || !subject || (allowed && !allowed.has(groupKey(grp)))) continue;
      const key = rowKey(cleanStudentName(name, grp), canonicalGroup(grp), subject);
      if (!subjects.has(key) && !removedKeys.has(key)) missing++;
    }
    if (missing) issues.push({ level: 'warning', message: `«${sheet.name}» vərəqi idxal edilmir, amma oradakı ${missing} sətir əsas siyahıda yoxdur. Bu imtahanlar tələbələrə görünməyəcək.` });
  }

  const byStudent = new Map<string, ExamRow[]>();
  const persons = new Map<string, Set<string>>();
  for (const row of rows) {
    const k = `${groupKey(row.grp)}|${nameKey(row.name)}`;
    byStudent.set(k, [...(byStudent.get(k) ?? []), row]);
    const p = `${groupKey(row.grp)}|${personKey(row.name)}`;
    persons.set(p, (persons.get(p) ?? new Set()).add(k));
  }
  let overlaps = 0;
  let split = 0;
  for (const list of byStudent.values()) {
    const timed = list.filter((x) => x.exam_date && x.start_time).sort((a, b) => `${a.exam_date}${a.start_time}`.localeCompare(`${b.exam_date}${b.start_time}`));
    for (let i = 1; i < timed.length; i++) if (timed[i].exam_date === timed[i - 1].exam_date && timed[i].start_time! < timed[i - 1].end_time!) overlaps++;
    split += list.length - new Set(list.map((x) => nameKey(x.subject))).size;
  }
  const same = [...persons.values()].filter((s) => s.size > 1).length;
  const undated = rows.filter((r) => !r.exam_date).length;
  if (overlaps) issues.push({ level: 'warning', message: `${overlaps} halda eyni tələbənin imtahanları üst-üstə düşür.` });
  if (split) issues.push({ level: 'warning', message: `${split} halda eyni tələbənin eyni fənni üçün bir neçə vaxt var.` });
  if (undated) issues.push({ level: 'warning', message: `${undated} sətirdə tarix yoxdur.` });
  if (same) issues.push({ level: 'note', message: `${same} halda eyni qrupda eyni soyad və adlı tələbələr var. Onların hesabını «Tələbələr» bölməsində bağlayın.` });
  if (outside) issues.push({ level: 'note', message: `${outside} sətir şöbəyə aid olmayan qruplara görə buraxıldı.` });
  if (removed) issues.push({ level: 'note', message: `${removed} sətir buraxıldı: cədvəldən çıxarılıb (buraxılmır, xaric, azad və s.).` });
  if (duplicates) issues.push({ level: 'note', message: `${duplicates} təkrar sətir bir dəfə sayıldı.` });
  if (added.length) issues.push({ level: 'note', message: `Əlavə vərəqlərdən gələn yeni sətirlər (${added.join(', ')}).` });
  if (!rows.length) issues.push({ level: 'error', message: 'İmtahan sətri tapılmadı. Sütunlar: «Tələbənin soyadı, adı…», «Fənnin adı», «Qrup», «Tarix».' });
  if (rows.length > 30000) issues.push({ level: 'error', message: 'Ən çox 30000 sətir yüklənə bilər.' });

  const dates = rows.map((r) => r.exam_date).filter((d): d is string => !!d).sort();
  return {
    rows,
    issues,
    stats: {
      sheets, rows: rows.length, students: byStudent.size, groups: new Set(rows.map((r) => groupKey(r.grp))).size,
      firstDate: dates[0] ?? null, lastDate: dates[dates.length - 1] ?? null,
    },
  };
}

export const EXAM_HEADER: CellValue[] = ['№', 'Tələbənin soyadı, adı, atasının adı', 'Fənnin adı', 'Qrup', 'Tarix', 'Saat', 'Qeyd'];

export interface ExamExport {
  studentName: string; subject: string; groupCode: string;
  examDate?: string; startTime?: string; endTime?: string; format?: string; place?: string;
}

export const examSheetRows = (entries: ExamExport[]): CellValue[][] => [
  EXAM_HEADER,
  ...entries.map((e, i): CellValue[] => [
    i + 1, e.studentName, e.subject, e.groupCode, e.examDate ? isoToDotted(e.examDate) : null,
    e.startTime && e.endTime ? `${e.startTime}–${e.endTime}${e.place ? ` ${e.place}` : ''}` : null, e.format ?? null,
  ]),
];

export const examFileName = (title: string) => `imtahan-${fileSlug(title) || 'cedvel'}.xlsx`;
