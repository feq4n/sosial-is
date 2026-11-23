/**
 * Kollokvium cədvəli: Excel (.xlsx) oxuma və yoxlama (dərs cədvəlindən ayrı sistem).
 *
 * Gözlənilən format (hər vərəq ayrı növbə/filial ola bilər; başlıq sətri avtomatik tapılır):
 *   № | Tələbənin soyadı, adı, atasının adı | Fənnin adı | Qrup | Tarix | Saat | Qeyd
 * Hər sətir BİR tələbənin BİR fəndən kollokvium vaxtıdır. Tarix xanası:
 *   - tarix (Excel tarixi və ya 20.11.2026)         → status «scheduled»
 *   - mətn (məs. «II kollokvium müəllim tərəfindən keçiriləcək») → status «teacher», mətn mesaj kimi saxlanılır
 *   - boş                                               → status «pending» (tarix hələ təyin olunmayıb)
 * Sistem heç nə uydurmur: tarix/saat olmayanda boş qalır, problem isə yoxlama siyahısında göstərilir.
 */
import type { Workbook, Sheet, CellValue } from './xlsx';
import { normalize } from '@/utils/format';

export type ColloquiumStatus = 'scheduled' | 'teacher' | 'pending';

/** Bazaya göndərilən sətir (publish_colloquium p_rows). */
export interface ColloquiumRow {
  name: string;
  grp: string;
  subject: string;
  shift: 1 | 2 | null;
  status: ColloquiumStatus;
  exam_date: string | null;
  start_time: string | null;
  end_time: string | null;
  format: string | null;
  message: string | null;
}

export type IssueLevel = 'error' | 'warning' | 'note';
export interface Issue { level: IssueLevel; message: string; where?: string }

export interface GroupSummary { group: string; students: number; subjects: number; dates: string[] }

export interface ColloquiumImportResult {
  rows: ColloquiumRow[];
  issues: Issue[];
  stats: {
    sheets: string[];
    rows: number;
    students: number;
    groups: number;
    scheduled: number;
    teacher: number;
    pending: number;
    /** Eyni qrupda eyni soyad+ad, fərqli ata adı olan tələbə qrupları (bunlar özlərini ata adı ilə seçir) */
    sameName: number;
    firstDate: string | null;
    lastDate: string | null;
  };
  perGroup: GroupSummary[];
}

export const MAX_ROWS = 30000;
const MAX_TEXT = 300;
const HEADER_SCAN_ROWS = 15;

// ---------------------------------------------------------------------------
// Köməkçilər
// ---------------------------------------------------------------------------
/** Artıq boşluqları (qeyri-sınan boşluq daxil) təkləşdirib kənarları kəsir. */
export const clean = (v: CellValue): string => (v === null || v === undefined ? '' : String(v)).replace(/[\s\u00a0]+/g, ' ').trim();

/** Qrup kodu: «Sİ25-03SB» → «Sİ25/03SB» (saytın qrup yazılışı). */
export const canonicalGroup = (v: string) => clean(v).replace(/\s+/g, '').replace(/-/g, '/');

/** Bazadakı `_ck_group_key` ilə eyni məntiq: hərf və - / fərqinə həssas olmayan qrup açarı. */
export const groupKey = (v: string) => normalize(canonicalGroup(v)).replace(/\s+/g, '');
/** Bazadakı `_ck_fold` ilə eyni məntiq: ad müqayisəsi/axtarışı üçün açar. */
export const nameKey = (v: string) => normalize(clean(v));

/** «Soyad Ad» açarı (ata adı olmadan): eyni ad-soyadlı tələbələri tapmaq üçün (bazadakı `_ck_person_key` ilə eyni). */
export const personKey = (v: string) => nameKey(v).split(' ').slice(0, 2).join(' ');

const escapeRe = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Faylda bəzən ata adının arxasına qrup kodu qarışır: «İbrahimli Rüfət Rabil/FTM23/02SB», «Hənifəyeva Salatın RəfailRəng25/02SB».
 * Bu hissə silinir ki, tələbə öz adı ilə tapılsın və eyni tələbə iki yazılışla təkrarlanmasın.
 */
export function cleanStudentName(raw: string, grp: string): string {
  let n = clean(raw);
  const prefix = /^[^\d]+/.exec(clean(grp).replace(/\s+/g, ''))?.[0];
  if (prefix) n = n.replace(new RegExp(`\\s*/?\\s*${escapeRe(prefix)}\\d{2}\\s*[/-]\\s*\\d{2}\\p{L}*$`, 'iu'), '');
  n = n.replace(/\s*\/\s*\p{L}+\d{2}\s*[/-]\s*\d{2}\p{L}*$/u, '');
  return clean(n);
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Excel tarix seriya nömrəsi → YYYY-MM-DD (1900 sistemi; 1899-12-30 bazası). */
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

/** «20.11.2026», «20/11/2026», «2026-11-20» → YYYY-MM-DD. Tanınmayan mətn üçün null. */
export function parseDateText(s: string): string | null {
  let m = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/.exec(s);
  if (m) return validIso(Number(m[3]), Number(m[2]), Number(m[1]));
  m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
  return m ? validIso(Number(m[1]), Number(m[2]), Number(m[3])) : null;
}

/** «09:25-09:40» (və 9.25 – 9.40) → { start: '09:25', end: '09:40' }. */
export function parseTimeRange(s: string): { start: string; end: string } | null {
  const m = /^(\d{1,2})[:.](\d{2})\s*[-–—]\s*(\d{1,2})[:.](\d{2})$/.exec(s);
  if (!m) return null;
  const [h1, m1, h2, m2] = [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])];
  if (h1 > 23 || h2 > 23 || m1 > 59 || m2 > 59) return null;
  return { start: `${pad(h1)}:${pad(m1)}`, end: `${pad(h2)}:${pad(m2)}` };
}

const minutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));

/** «Sabunçu II növbə» → 2, «Sabunçu I növbə» → 1, tapılmasa null. */
export function shiftFromSheetName(name: string): 1 | 2 | null {
  if (/(^|[^A-Za-zƏəİıŞşÇçĞğÖöÜü])II([^A-Za-zƏəİıŞşÇçĞğÖöÜü]|$)/.test(name)) return 2;
  if (/(^|[^A-Za-zƏəİıŞşÇçĞğÖöÜü])I([^A-Za-zƏəİıŞşÇçĞğÖöÜü]|$)/.test(name)) return 1;
  return null;
}

type Col = 'name' | 'subject' | 'group' | 'date' | 'time' | 'note';
const HEADER_WORDS: [Col, string][] = [['name', 'telebe'], ['subject', 'fenn'], ['group', 'qrup'], ['date', 'tarix'], ['time', 'saat'], ['note', 'qeyd']];

/** Başlıq sətrini tapır: ilk 15 sətirdə tələbə + fənn + qrup + tarix sütunları olan sətir. */
function findHeader(sheet: Sheet): { row: number; cols: Record<Col, number | undefined> } | null {
  for (let r = 1; r <= Math.min(sheet.maxRow, HEADER_SCAN_ROWS); r++) {
    const cols: Partial<Record<Col, number>> = {};
    for (let c = 1; c <= sheet.maxCol; c++) {
      const text = normalize(clean(sheet.cell(r, c)));
      if (!text) continue;
      for (const [key, word] of HEADER_WORDS) if (cols[key] === undefined && text.includes(word)) { cols[key] = c; break; }
    }
    if (cols.name && cols.subject && cols.group && cols.date) return { row: r, cols: cols as Record<Col, number | undefined> };
  }
  return null;
}

const dateLabel = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}`;

// ---------------------------------------------------------------------------
// Əsas funksiya
// ---------------------------------------------------------------------------
export interface ImportOptions {
  /** Saytın qeydiyyat siyahısındakı qrup kodları (məs. «Sİ25/01SB»): olmayan qruplar haqqında qeyd verilir. */
  knownGroups?: string[];
}

export function importColloquium(wb: Workbook, opts: ImportOptions = {}): ColloquiumImportResult {
  const issues: Issue[] = [];
  const rows: ColloquiumRow[] = [];
  const sheetsUsed: string[] = [];
  const seen = new Set<string>();
  let duplicates = 0;
  let missingTime = 0;
  let cleanedNames = 0;
  let cleanedExample = '';

  for (const sheet of wb.sheets) {
    const header = findHeader(sheet);
    if (!header) {
      issues.push({ level: 'note', message: `«${sheet.name}» vərəqi buraxıldı: başlıq sətri (Tələbə, Fənn, Qrup, Tarix) tapılmadı.` });
      continue;
    }
    sheetsUsed.push(sheet.name);
    const { cols } = header;
    const shift = shiftFromSheetName(sheet.name);
    if (!cols.time) issues.push({ level: 'warning', message: `«${sheet.name}» vərəqində «Saat» sütunu yoxdur: saatlar boş qalacaq.` });

    for (let r = header.row + 1; r <= sheet.maxRow; r++) {
      const rawName = clean(sheet.cell(r, cols.name!));
      const subject = clean(sheet.cell(r, cols.subject!));
      const grpRaw = clean(sheet.cell(r, cols.group!));
      const dateCell = sheet.cell(r, cols.date!);
      const where = `${sheet.name}, sətir ${r}`;

      if (!rawName && !subject && !grpRaw && clean(dateCell) === '') continue; // tam boş sətir
      const name = rawName ? cleanStudentName(rawName, grpRaw) : '';
      if (name && name !== rawName) { cleanedNames++; if (!cleanedExample) cleanedExample = `«${rawName}» → «${name}»`; }
      if (!name || !subject || !grpRaw) {
        issues.push({ level: 'warning', message: `Sətir buraxıldı: ${!name ? 'tələbənin adı' : !subject ? 'fənn' : 'qrup'} boşdur.`, where });
        continue;
      }
      if (name.length < 3 || name.length > 200 || subject.length > 300 || grpRaw.length > 30) {
        issues.push({ level: 'warning', message: 'Sətir buraxıldı: ad, fənn və ya qrup uzunluğu düzgün deyil.', where });
        continue;
      }
      if (!name.includes(' ')) issues.push({ level: 'warning', message: `«${name}»: yalnız bir söz var (soyad və ad birlikdə olmalıdır). Tələbə özünü tapa bilməyə bilər.`, where });

      const grp = canonicalGroup(grpRaw);
      const format = clean(cols.note ? sheet.cell(r, cols.note) : null).slice(0, 120) || null;

      let status: ColloquiumStatus;
      let examDate: string | null = null;
      let message: string | null = null;
      if (typeof dateCell === 'number') {
        examDate = serialToIso(dateCell);
        if (examDate) status = 'scheduled';
        else { status = 'pending'; issues.push({ level: 'warning', message: `Tarix tanınmadı (${dateCell}): «tarix təyin olunmayıb» kimi saxlanıldı.`, where }); }
      } else {
        const text = clean(dateCell);
        if (!text) status = 'pending';
        else {
          const parsed = parseDateText(text);
          if (parsed) { status = 'scheduled'; examDate = parsed; }
          else { status = 'teacher'; message = text.slice(0, MAX_TEXT); }
        }
      }

      let start: string | null = null;
      let end: string | null = null;
      if (status === 'scheduled') {
        const timeText = cols.time ? clean(sheet.cell(r, cols.time)) : '';
        if (!timeText) missingTime++;
        else {
          const t = parseTimeRange(timeText);
          if (!t) { issues.push({ level: 'warning', message: `Saat tanınmadı: «${timeText}» (gözlənilən forma 09:25-09:40).`, where }); }
          else if (minutes(t.start) >= minutes(t.end)) { issues.push({ level: 'warning', message: `Saatın başlanğıcı bitməsindən sonradır: «${timeText}».`, where }); }
          else { start = t.start; end = t.end; }
        }
      }

      const dedupe = `${nameKey(name)}|${groupKey(grp)}|${nameKey(subject)}|${examDate ?? status}|${start ?? ''}`;
      if (seen.has(dedupe)) { duplicates++; continue; }
      seen.add(dedupe);

      rows.push({ name, grp, subject, shift, status, exam_date: examDate, start_time: start, end_time: end, format, message });
    }
  }

  if (sheetsUsed.length === 0) issues.push({ level: 'error', message: 'Faylda kollokvium cədvəli tapılmadı. Başlıq sətri «Tələbənin soyadı, adı…», «Fənnin adı», «Qrup», «Tarix» sütunlarını ehtiva etməlidir.' });
  else if (rows.length === 0) issues.push({ level: 'error', message: 'Faylda heç bir kollokvium sətri tapılmadı.' });
  if (rows.length > MAX_ROWS) issues.push({ level: 'error', message: `Sətir sayı çoxdur (${rows.length}). Ən çox ${MAX_ROWS} sətir yüklənə bilər.` });

  if (cleanedNames) issues.push({ level: 'note', message: `${cleanedNames} sətirdə tələbə adının sonuna qarışmış qrup kodu silindi (məs. ${cleanedExample}).` });
  if (duplicates) issues.push({ level: 'note', message: `${duplicates} təkrar sətir (eyni tələbə, fənn, tarix və saat) bir dəfə sayıldı.` });
  if (missingTime) issues.push({ level: 'warning', message: `${missingTime} sətirdə tarix var, amma saat yoxdur. Tələbə yalnız tarixi görəcək.` });

  // Tələbə + qrup üzrə qruplaşdırma: toqquşmalar və eyni fəndən fərqli tarixlər
  const byStudent = new Map<string, ColloquiumRow[]>();
  for (const row of rows) {
    const k = `${groupKey(row.grp)}|${nameKey(row.name)}`;
    const list = byStudent.get(k);
    if (list) list.push(row); else byStudent.set(k, [row]);
  }
  let collisions = 0;
  let splitSubjects = 0;
  const COLLISION_LIMIT = 40;
  for (const list of byStudent.values()) {
    const dated = list.filter((x) => x.status === 'scheduled' && x.start_time && x.end_time)
      .sort((a, b) => (a.exam_date! + a.start_time!).localeCompare(b.exam_date! + b.start_time!));
    for (let i = 1; i < dated.length; i++) {
      const prev = dated[i - 1]; const cur = dated[i];
      if (prev.exam_date === cur.exam_date && minutes(cur.start_time!) < minutes(prev.end_time!)) {
        collisions++;
        if (collisions <= COLLISION_LIMIT) issues.push({
          level: 'warning',
          message: `${cur.name} (${cur.grp}): ${dateLabel(cur.exam_date!)} tarixində iki kollokvium üst-üstə düşür: «${prev.subject}» ${prev.start_time}–${prev.end_time} və «${cur.subject}» ${cur.start_time}–${cur.end_time}.`,
        });
      }
    }
    const subjDates = new Map<string, Set<string>>();
    for (const x of list) {
      if (x.status !== 'scheduled') continue;
      const s = subjDates.get(nameKey(x.subject)) ?? new Set<string>();
      s.add(x.exam_date!); subjDates.set(nameKey(x.subject), s);
    }
    for (const s of subjDates.values()) if (s.size > 1) splitSubjects++;
  }
  if (collisions > COLLISION_LIMIT) issues.push({ level: 'warning', message: `Daha ${collisions - COLLISION_LIMIT} üst-üstə düşmə göstərilmədi (cəmi ${collisions}).` });
  if (splitSubjects) issues.push({ level: 'warning', message: `${splitSubjects} halda eyni tələbənin eyni fənni üçün bir neçə fərqli tarix var. Faylı yoxlayın.` });

  // Eyni qrupda eyni soyad+ad, fərqli ata adı: bunlar ayrı tələbədir, sistem onları ata adı ilə ayırır.
  const byPerson = new Map<string, Map<string, string>>();
  for (const row of rows) {
    const k = `${groupKey(row.grp)}|${personKey(row.name)}`;
    const m = byPerson.get(k) ?? new Map<string, string>();
    if (!m.has(nameKey(row.name))) m.set(nameKey(row.name), row.name);
    byPerson.set(k, m);
  }
  const sameNameGroups = [...byPerson.values()].filter((m) => m.size > 1);
  const SAME_LIMIT = 15;
  for (const m of sameNameGroups.slice(0, SAME_LIMIT)) {
    const names = [...m.values()];
    const grp = rows.find((x) => nameKey(x.name) === nameKey(names[0]))!.grp;
    issues.push({ level: 'note', message: `${grp}: eyni soyad və adlı ${names.length} tələbə var (${names.join('; ')}). Hər biri öz ata adı ilə ayrıca saxlanılır; tələbə özünü ata adı ilə seçəcək.` });
  }
  if (sameNameGroups.length > SAME_LIMIT) issues.push({ level: 'note', message: `Eyni ad-soyadlı daha ${sameNameGroups.length - SAME_LIMIT} qrup göstərilmədi (cəmi ${sameNameGroups.length}).` });

  // Qrup üzrə icmal
  const groups = new Map<string, { group: string; students: Set<string>; subjects: Set<string>; dates: Set<string> }>();
  for (const row of rows) {
    const k = groupKey(row.grp);
    const g = groups.get(k) ?? { group: row.grp, students: new Set<string>(), subjects: new Set<string>(), dates: new Set<string>() };
    g.students.add(nameKey(row.name)); g.subjects.add(nameKey(row.subject));
    if (row.exam_date) g.dates.add(row.exam_date);
    groups.set(k, g);
  }
  const perGroup: GroupSummary[] = [...groups.values()]
    .map((g) => ({ group: g.group, students: g.students.size, subjects: g.subjects.size, dates: [...g.dates].sort() }))
    .sort((a, b) => a.group.localeCompare(b.group, 'az'));

  // Dərs cədvəlindəki qruplarla müqayisə (məlumat üçün). Kollokvium profildəki qrupdan asılı deyil: tələbə özünü qrup+ad ilə tapır.
  if (opts.knownGroups) {
    const known = new Set(opts.knownGroups.map(groupKey));
    const unknown = [...groups.entries()].filter(([k]) => !known.has(k)).map(([, g]) => g.group).sort((a, b) => a.localeCompare(b, 'az'));
    const matched = groups.size - unknown.length;
    if (groups.size > 0) issues.push({
      level: 'note',
      message: `${matched} / ${groups.size} qrup dərs cədvəlindəki qruplarla üst-üstə düşür. Digər qruplar da tam işləyir: tələbələr profildə qrup seçməsə belə Kollokvium səhifəsində qrupu və adı ilə özünü tapır.`,
      where: unknown.length ? `Dərs cədvəlində olmayan qruplar: ${unknown.slice(0, 40).join(', ')}${unknown.length > 40 ? ` və daha ${unknown.length - 40}` : ''}` : undefined,
    });
  }

  const dates = rows.map((r) => r.exam_date).filter((d): d is string => !!d).sort();
  return {
    rows,
    issues,
    stats: {
      sheets: sheetsUsed,
      rows: rows.length,
      students: byStudent.size,
      groups: groups.size,
      scheduled: rows.filter((r) => r.status === 'scheduled').length,
      teacher: rows.filter((r) => r.status === 'teacher').length,
      pending: rows.filter((r) => r.status === 'pending').length,
      sameName: sameNameGroups.length,
      firstDate: dates[0] ?? null,
      lastDate: dates[dates.length - 1] ?? null,
    },
    perGroup,
  };
}

// ---------------------------------------------------------------------------
// Göstəriş köməkçiləri (tələbə və admin səhifələri)
// ---------------------------------------------------------------------------
const MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avqust', 'sentyabr', 'oktyabr', 'noyabr', 'dekabr'];
const WEEKDAYS = ['bazar', 'bazar ertəsi', 'çərşənbə axşamı', 'çərşənbə', 'cümə axşamı', 'cümə', 'şənbə'];

/** «2026-11-20» → «20 noyabr 2026» */
export function dayLabel(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}
/** «2026-11-20» → «cümə» (UTC-də hesablanır: saat qurşağı tarixi sürüşdürmür) */
export function weekdayLabel(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
}
/** Yerli (cihaz) tarixi YYYY-MM-DD kimi */
export const todayIso = (now = new Date()) => `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;

/** İki YYYY-MM-DD arasında gün fərqi (b - a), UTC-də hesablanır. */
export function daysBetween(a: string, b: string): number {
  const t = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return Date.UTC(y, m - 1, d); };
  return Math.round((t(b) - t(a)) / 86400000);
}
/** «Bu gün» / «Sabah» / «3 gün qalıb» / null (keçib). */
export function countdownLabel(iso: string, today: string): string | null {
  const n = daysBetween(today, iso);
  if (n < 0) return null;
  if (n === 0) return 'Bu gün';
  if (n === 1) return 'Sabah';
  return `${n} gün qalıb`;
}

// ---------------------------------------------------------------------------
// Təqvimə əlavə (iCalendar): yalnız tarixi və saatı olan kollokviumlar
// ---------------------------------------------------------------------------
const icsText = (t: string) => t.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
/** RFC 5545: sətir ən çox 75 bayt; davamı boşluqla başlayır (Azərbaycan hərfləri 2 baytdır, ona görə bayta görə kəsilir). */
function foldIcs(line: string): string {
  const enc = new TextEncoder();
  const out: string[] = [];
  let cur = '';
  let bytes = 0;
  for (const ch of line) {
    const b = enc.encode(ch).length;
    if (bytes + b > (out.length ? 74 : 75)) { out.push(cur); cur = ''; bytes = 0; }
    cur += ch; bytes += b;
  }
  out.push(cur);
  return out.join('\r\n ');
}
export interface IcsItem { subject: string; date?: string; start?: string; end?: string; format?: string }
export function buildIcs(items: IcsItem[], studentName: string, stamp = new Date()): string | null {
  const dated = items.filter((i) => i.date && i.start && i.end);
  if (!dated.length) return null;
  const z = `${stamp.getUTCFullYear()}${pad(stamp.getUTCMonth() + 1)}${pad(stamp.getUTCDate())}T${pad(stamp.getUTCHours())}${pad(stamp.getUTCMinutes())}${pad(stamp.getUTCSeconds())}Z`;
  const local = (d: string, t: string) => `${d.replace(/-/g, '')}T${t.replace(':', '')}00`;
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//ADPK Sosial Is//Kollokvium//AZ', 'CALSCALE:GREGORIAN'];
  dated.forEach((i, idx) => {
    lines.push('BEGIN:VEVENT',
      `UID:ck-${i.date}-${(i.start ?? '').replace(':', '')}-${idx}@sosial-is`,
      `DTSTAMP:${z}`,
      `DTSTART:${local(i.date!, i.start!)}`,
      `DTEND:${local(i.date!, i.end!)}`,
      `SUMMARY:${icsText(`Kollokvium: ${i.subject}`)}`,
      `DESCRIPTION:${icsText([studentName, i.format].filter(Boolean).join(' · '))}`,
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Kollokvium', 'TRIGGER:-PT1H', 'END:VALARM',
      'END:VEVENT');
  });
  lines.push('END:VCALENDAR');
  return lines.map(foldIcs).join('\r\n') + '\r\n';
}
