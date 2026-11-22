/**
 * Excel (.xlsx) dərs cədvəlini oxuyur, yoxlayır və saytın cədvəl formatına çevirir.
 *
 * İki format dəstəklənir (scripts/import-timetable.py ilə eyni qaydalar):
 *  1) «Hamısı» vərəqi: hər sətir bir dərs (Qrup | Gün | Dərs № | Başlama | Bitmə | Həftə | Yarımqrup | Fənn | Növ | Müəllim | Otaq).
 *  2) «ÜMUMİ» vərəqi: şöbənin geniş cədvəli (sətir = qrup və dərs yeri, sütunlar = I–V gün × Fənn/Müəllim/otaq).
 *
 * Python skriptindən fərqi: ilk xətada dayanmır, BÜTÜN problemləri toplayıb admin üçün siyahı kimi qaytarır.
 * Heç nə uydurulmur: boş xanalar boş qalır; yalnız src/data/timetable-fixes.json-dakı aşkar yazılış səhvləri
 * düzəldilir və hər düzəliş “qeyd” kimi göstərilir.
 *
 * Səviyyələr:
 *  - error   : cədvəl dərc oluna bilməz (məlumat oxunmur və ya saytı pozur);
 *  - warning : ehtimal olunan səhv (toqquşma, təkrar…); admin baxıb təsdiqləməlidir;
 *  - note    : məlumat xarakterli (avtomatik düzəliş, oxşar adlar…).
 */
import type { CellValue, Sheet, Workbook } from './xlsx';
import type { Group, Lesson, LessonKind, LessonWeek, TimetableData } from '@/data/timetable';
import fixes from '@/data/timetable-fixes.json';

export type IssueLevel = 'error' | 'warning' | 'note';
export interface Issue {
  level: IssueLevel;
  /** Maşın üçün sabit açar (testlər və filtr üçün). */
  code: string;
  message: string;
  /** İnsan üçün yer göstəricisi: vərəq/sətir/xana və ya qrup. */
  where?: string;
}

export interface ImportOptions {
  academicYear: string;
  semester: string;
  source: string;
  /** Bazadakı ixtisas kodları. Verilərsə, qrupun ixtisası bu siyahıda olmalıdır. */
  knownSpecialties?: string[];
  /** Hazırda dərc olunmuş cədvəl: müqayisə, ixtisas sırası və “oxşar ad” sakitləşdirməsi üçün. */
  previous?: TimetableData | null;
}

export interface TimetableChange {
  group: string; day: number; lesson: number; week: LessonWeek; subgroup: 1 | 2 | null;
  before: Lesson; after: Lesson; fields: string[];
}
export interface TimetableDiff {
  addedGroups: string[];
  removedGroups: string[];
  shiftChanged: string[];
  added: number;
  removed: number;
  changed: number;
  unchanged: number;
  byGroup: { group: string; added: number; removed: number; changed: number }[];
  changes: TimetableChange[];
}

export interface ImportResult {
  /** Yalnız xəta olmayanda doludur. */
  data: TimetableData | null;
  issues: Issue[];
  format: 'tabular' | 'grid' | null;
  sheetName: string | null;
  diff: TimetableDiff | null;
}

// ---------------------------------------------------------------------------
// Sabitlər (scripts/import-timetable.py ilə eyni)
// ---------------------------------------------------------------------------
export const TABULAR_SHEET = 'Hamısı';
export const GRID_SHEET = 'ÜMUMİ';
export const COLUMNS = ['Qrup', 'Gün', 'Dərs №', 'Başlama', 'Bitmə', 'Həftə', 'Yarımqrup', 'Fənn', 'Növ', 'Müəllim', 'Otaq'] as const;
export const DAY_NAMES = ['Bazar ertəsi', 'Çərşənbə axşamı', 'Çərşənbə', 'Cümə axşamı', 'Cümə'] as const;
export const WEEK_LABELS: Record<LessonWeek, string> = { all: 'Hər həftə', upper: 'Üst həftə', lower: 'Alt həftə' };
export const SUBGROUP_LABELS = ['Hamısı', '1-ci', '2-ci'] as const;
export const KIND_LABELS: LessonKind[] = ['Mühazirə', 'Seminar', 'Praktika'];

/** Rəsmi zəng cədvəli: (dərs №, başlama, bitmə) → növbə. */
const SLOTS = new Map<string, 1 | 2>([
  ['1|09:00|10:20', 1], ['2|10:30|11:50', 1], ['3|12:00|13:20', 1], ['4|13:30|14:50', 1],
  ['1|13:30|14:50', 2], ['2|15:00|16:20', 2], ['3|16:30|17:50', 2],
]);
const GROUP_RE = /^(\p{L}{2,12})(\d{2})\/(\d{2})SB$/u;
const DEFAULT_SPECIALTY_ORDER = ['KŞATS', 'KŞŞİ', 'Sİ'];
const ROMAN: Record<string, number> = { I: 1, II: 2, III: 3, IV: 4 };
const FIRST_DAY_COL = 6;
const GRID_SCAN_ROWS = 40;
const WEEK_ORDER: Record<LessonWeek, number> = { all: 0, upper: 1, lower: 2 };
const EXCEL_ERROR_RE = /^#(REF!|N\/A|VALUE!|NAME\?|DIV\/0!|NULL!|NUM!|SPILL!|CALC!)$/;
const WORD_EDGE = '(?<![\\p{L}\\p{N}_])';
const WORD_END = '(?![\\p{L}\\p{N}_])';
const WEEK_MARK_SPLIT = new RegExp(`${WORD_EDGE}(ÜST|ALT)${WORD_END}`, 'gu');
const WEEK_MARK_TEST = new RegExp(`${WORD_EDGE}(ÜST|ALT)${WORD_END}`, 'u');
const WEEK_MARK_LOOSE = new RegExp(`${WORD_EDGE}(üst|alt)${WORD_END}`, 'iu');

const SUBJECT_FIXES = fixes.subjects as Record<string, string>;
const TEACHER_FIXES = fixes.teachers as Record<string, string>;

// ---------------------------------------------------------------------------
// Mətn köməkçiləri
// ---------------------------------------------------------------------------
const FOLD_MAP: Record<string, string> = { ə: 'e', Ə: 'e', ç: 'c', Ç: 'c', ş: 's', Ş: 's', ğ: 'g', Ğ: 'g', ı: 'i', İ: 'i', ö: 'o', Ö: 'o', ü: 'u', Ü: 'u' };
/** Azərbaycan hərflərini ASCII-yə yaxınlaşdırır və kiçildir: “Sİ”, “SI”, “si” eyni sayılır. */
export const fold = (s: string) => s.normalize('NFC').replace(/[əƏçÇşŞğĞıİöÖüÜ]/g, (c) => FOLD_MAP[c]).toLowerCase();

/** Python `text()` ilə eyni: NFC, ardıcıl boşluqlar bir boşluğa, kənar boşluqlar silinir; boşdursa null. */
export function text(v: CellValue | undefined): string | null {
  if (v === null || v === undefined) return null;
  const s = String(v).normalize('NFC').replace(/\s+/g, ' ').trim();
  return s || null;
}

const isPending = (subject: string) => {
  const parts = subject.split('/').map((p) => p.trim());
  return parts.filter(Boolean).every((p) => /^X+$/i.test(p)) && parts.some(Boolean);
};

function levenshtein(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (cur[j] < rowMin) rowMin = cur[j];
    }
    if (rowMin > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}

const preview = (items: string[], limit = 6) => (items.length > limit ? `${items.slice(0, limit).join(', ')} (+${items.length - limit})` : items.join(', '));
const lessonLabel = (l: Pick<Lesson, 'group' | 'day' | 'lesson'>) => `${l.group}, gün ${l.day}, dərs ${l.lesson}`;

// ---------------------------------------------------------------------------
// Kontekst: problemlərin yığılması
// ---------------------------------------------------------------------------
class Ctx {
  issues: Issue[] = [];
  private appliedFixes = new Map<string, number>();
  add(level: IssueLevel, code: string, message: string, where?: string) { this.issues.push({ level, code, message, where }); }
  error(code: string, message: string, where?: string) { this.add('error', code, message, where); }
  warn(code: string, message: string, where?: string) { this.add('warning', code, message, where); }
  note(code: string, message: string, where?: string) { this.add('note', code, message, where); }
  get hasErrors() { return this.issues.some((i) => i.level === 'error'); }

  /** Xananın mətni; Excel xəta dəyəri (#REF! və s.) varsa xəta kimi bildirilir və null qaytarılır. */
  cellText(sheet: Sheet, row: number, col: number, where: string): string | null {
    const v = sheet.cell(row, col);
    if (typeof v === 'string' && EXCEL_ERROR_RE.test(v.trim())) {
      this.error('excel-error', `Xanada Excel xətası var: ${v.trim()}. Düsturu düzəldin.`, where);
      return null;
    }
    return text(v);
  }

  fix(value: string | null, table: Record<string, string>): string | null {
    if (value !== null && Object.prototype.hasOwnProperty.call(table, value)) {
      const to = table[value];
      const key = `${value}\u0000${to}`;
      this.appliedFixes.set(key, (this.appliedFixes.get(key) ?? 0) + 1);
      return to;
    }
    return value;
  }
  flushFixes() {
    for (const [key, n] of [...this.appliedFixes].sort()) {
      const [from, to] = key.split('\u0000');
      this.note('auto-fix', `Avtomatik düzəliş: «${from}» → «${to}» (${n}×)`);
    }
  }
}

// ---------------------------------------------------------------------------
// Tabular format («Hamısı»)
// ---------------------------------------------------------------------------
const DAY_LOOKUP = new Map<string, number>([
  ...DAY_NAMES.map((n, i) => [fold(n), i + 1] as [string, number]),
  ...['1', '2', '3', '4', '5'].map((d) => [d, Number(d)] as [string, number]),
  ...['i gun', 'ii gun', 'iii gun', 'iv gun', 'v gun'].map((d, i) => [d, i + 1] as [string, number]),
]);
const WEEK_LOOKUP = new Map<string, LessonWeek>([['her hefte', 'all'], ['ust hefte', 'upper'], ['alt hefte', 'lower']]);
const SUBGROUP_LOOKUP = new Map<string, 1 | 2 | null>([['hamisi', null], ['1-ci', 1], ['2-ci', 2], ['1', 1], ['2', 2]]);
const KIND_LOOKUP = new Map<string, LessonKind>(KIND_LABELS.map((k) => [fold(k), k]));

function parseTime(raw: CellValue): string | null {
  if (typeof raw === 'number') {
    if (raw < 0 || raw >= 1) return null;
    const mins = Math.round(raw * 1440);
    return `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
  }
  const m = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(text(raw) ?? '');
  return m ? `${m[1].padStart(2, '0')}:${m[2]}` : null;
}

function parseTabular(sheet: Sheet, ctx: Ctx): Lesson[] {
  const headerWhere = `«${sheet.name}» vərəqi, 1-ci sətir`;
  const mismatched = COLUMNS.flatMap((expected, i) => {
    const found = text(sheet.cell(1, i + 1));
    return found !== null && fold(found) === fold(expected) ? [] : [`${i + 1}-ci sütun: tapıldı «${found ?? 'boş'}», gözlənən «${expected}»`];
  });
  if (mismatched.length) {
    ctx.error('bad-header', `Başlıq sətri gözlənilənlə üst-üstə düşmür. ${mismatched.join('; ')}. Sütunları köçürməyin: sıra ${COLUMNS.join(' | ')} olmalıdır.`, headerWhere);
    return [];
  }

  const lessons: Lesson[] = [];
  const unknownGroups = new Map<string, number[]>();
  for (let r = 2; r <= sheet.maxRow; r++) {
    if (!sheet.rows.has(r)) continue;
    const where = `«${sheet.name}» sətir ${r}`;
    const t = (c: number) => ctx.cellText(sheet, r, c, where);
    const group = t(1), dayT = t(2), weekT = t(6), subT = t(7), subject = t(8), kindT = t(9), teacher = t(10), room = t(11);

    // Bir sətrin bütün problemləri BİR xəta kimi bildirilir (admin hər sətri bir dəfə açıb düzəldir).
    const problems: string[] = [];
    const bad = (_code: string, msg: string) => { problems.push(msg); };
    let groupOk = true;

    if (!group || !GROUP_RE.test(group)) {
      const k = group ?? '(boş)';
      unknownGroups.set(k, [...(unknownGroups.get(k) ?? []), r]);
      groupOk = false;
    }
    const day = dayT ? DAY_LOOKUP.get(fold(dayT)) : undefined;
    if (!day) bad('bad-day', `Gün tanınmadı: «${dayT ?? 'boş'}». Gözlənilən: ${DAY_NAMES.join(', ')}.`);
    const week = weekT ? WEEK_LOOKUP.get(fold(weekT)) : undefined;
    if (!week) bad('bad-week', `Həftə tanınmadı: «${weekT ?? 'boş'}». Gözlənilən: Hər həftə, Üst həftə, Alt həftə.`);
    const subgroup = subT ? SUBGROUP_LOOKUP.get(fold(subT)) : undefined;
    if (subgroup === undefined) bad('bad-subgroup', `Yarımqrup tanınmadı: «${subT ?? 'boş'}». Gözlənilən: Hamısı, 1-ci, 2-ci.`);
    let kind: LessonKind | null = null;
    if (kindT) {
      const k = KIND_LOOKUP.get(fold(kindT));
      if (!k) bad('bad-kind', `Dərs növü tanınmadı: «${kindT}». Gözlənilən: ${KIND_LABELS.join(', ')} (və ya boş).`);
      else kind = k;
    }
    if (!subject) bad('empty-subject', 'Fənn boşdur.');

    const noT = text(sheet.cell(r, 3));
    const lessonNo = noT && /^\d+$/.test(noT) ? Number(noT) : null;
    if (lessonNo === null) bad('bad-lesson-no', `Dərs № rəqəm deyil: «${noT ?? 'boş'}».`);
    const start = parseTime(sheet.cell(r, 4));
    const end = parseTime(sheet.cell(r, 5));
    if (!start) bad('bad-time', `Başlama saatı tanınmadı: «${text(sheet.cell(r, 4)) ?? 'boş'}» (məs. 09:00).`);
    if (!end) bad('bad-time', `Bitmə saatı tanınmadı: «${text(sheet.cell(r, 5)) ?? 'boş'}» (məs. 10:20).`);
    if (lessonNo !== null && start && end && !SLOTS.has(`${lessonNo}|${start}|${end}`)) {
      bad('bad-slot', `Dərs ${lessonNo} üçün ${start}–${end} rəsmi zəng cədvəlində yoxdur.`);
    }
    if (problems.length) ctx.error('bad-row', problems.join(' '), where);
    if (!groupOk || problems.length || !group || !day || !week || subgroup === undefined || !subject || lessonNo === null || !start || !end) continue;
    lessons.push({ group, day, lesson: lessonNo, start, end, week, subgroup, subject, kind, teacher, room, pending: isPending(subject) });
  }
  for (const [k, rows] of unknownGroups) {
    ctx.error('bad-group', `Qrup kodu tanınmadı: «${k}». Gözlənilən format: Sİ25/01SB (ixtisas + il + nömrə + SB). Sətir: ${preview(rows.map(String), 8)}.`, `«${sheet.name}» vərəqi`);
  }
  return lessons;
}

// ---------------------------------------------------------------------------
// Geniş format («ÜMUMİ»)
// ---------------------------------------------------------------------------
function weekSegments(raw: string, ctx: Ctx, where: string): [LessonWeek, string][] | null {
  const s = raw.normalize('NFC').trim();
  if (!WEEK_MARK_TEST.test(s)) {
    if (WEEK_MARK_LOOSE.test(s)) {
      ctx.warn('week-mark-case', `«${s}» xanasında “üst/alt” sözü var, amma yalnız BÖYÜK hərflə yazılmış ÜST / ALT üst/alt həftə kimi tanınır. Bu xana “hər həftə” kimi oxundu.`, where);
    }
    return [['all', s]];
  }
  const parts = s.split(WEEK_MARK_SPLIT);
  if (parts[0].trim()) { ctx.error('week-text-before', `ÜST/ALT işarəsindən əvvəl mətn var: «${s}».`, where); return null; }
  const out: [LessonWeek, string][] = [];
  for (let i = 1; i < parts.length; i += 2) out.push([parts[i] === 'ÜST' ? 'upper' : 'lower', (parts[i + 1] ?? '').trim()]);
  if (new Set(out.map(([w]) => w)).size !== out.length) { ctx.error('week-twice', `Eyni həftə iki dəfə yazılıb: «${s}».`, where); return null; }
  return out;
}

function splitTeachers(body: string, ctx: Ctx, where: string): string[] | null {
  let parts = body.trim().split(/\s{2,}|\s*\n\s*/).filter(Boolean);
  if (parts.length === 1) {
    const toks = parts[0].split(/\s+/);
    if (toks.length === 4) {
      parts = [toks.slice(0, 2).join(' '), toks.slice(2).join(' ')];
      ctx.warn('teacher-split-guess', `«${body.trim()}» 4 sözdən ibarətdir və iki müəllim (1-ci və 2-ci yarımqrup) kimi bölündü: «${parts[0]}» / «${parts[1]}». Əgər bu bir nəfərdirsə, xanada adı tək yazın.`, where);
    }
  }
  const names = parts.map((p) => text(p)).filter((p): p is string => p !== null);
  if (names.length > 2) { ctx.error('too-many-teachers', `İkidən çox müəllim adı yazılıb: «${body.trim()}».`, where); return null; }
  return names;
}

const cleanRoom = (value: string | null, ctx: Ctx) => {
  if (value && value.includes('\\')) {
    const to = value.replace(/\\/g, '');
    ctx.note('room-fix', `Otaq «${value}» → «${to}» (əks çəp xətt silindi)`);
    return to;
  }
  return value;
};

function parseGrid(sheet: Sheet, ctx: Ctx): Lesson[] {
  let first = 0;
  for (let r = 1; r <= Math.min(sheet.maxRow, GRID_SCAN_ROWS); r++) {
    const g = text(sheet.cell(r, 2));
    if (g && GROUP_RE.test(g)) { first = r; break; }
  }
  if (!first) {
    ctx.error('grid-empty', `«${sheet.name}» vərəqində qrup sətirləri tapılmadı. B sütunundan başlayaraq hər sətirdə qrup kodu (məs. Sİ25/01SB) olmalıdır.`, `«${sheet.name}» vərəqi`);
    return [];
  }
  if (first !== 10) ctx.note('grid-first-row', `Qrup sətirləri ${first}-ci sətirdən başlayır (adətən 10-cu). Sütun düzülüşü (B=qrup, D=dərs №, E=saat, F–T=I–V gün) dəyişməyibsə problem yoxdur.`, `«${sheet.name}» vərəqi`);

  let lastValid = first;
  for (let r = first; r <= sheet.maxRow; r++) {
    const g = text(sheet.cell(r, 2));
    if (g && GROUP_RE.test(g)) lastValid = r;
  }
  const trailing: number[] = [];
  const lessons: Lesson[] = [];

  for (let r = first; r <= sheet.maxRow; r++) {
    const where0 = `«${sheet.name}» sətir ${r}`;
    const rowHasData = [...(sheet.rows.get(r)?.keys() ?? [])].length > 0;
    if (!rowHasData) continue;
    const group = ctx.cellText(sheet, r, 2, where0);
    if (r > lastValid) { if (group) trailing.push(r); continue; }
    if (!group) {
      ctx.warn('grid-no-group', 'Sətirdə məlumat var, amma B sütununda qrup kodu yoxdur; sətir atlandı.', where0);
      continue;
    }
    if (!GROUP_RE.test(group)) {
      ctx.error('bad-group', `Qrup kodu tanınmadı: «${group}». Gözlənilən format: Sİ25/01SB.`, where0);
      continue;
    }
    const where = `«${sheet.name}» sətir ${r} (${group})`;
    const noT = text(sheet.cell(r, 4));
    const lessonNo = noT ? ROMAN[noT] : undefined;
    const tm = /(\d{1,2}):(\d{2})\D+(\d{1,2}):(\d{2})/.exec(text(sheet.cell(r, 5)) ?? '');
    if (!lessonNo || !tm) {
      ctx.error('bad-lesson-no', `Dərs № (D sütunu: I, II, III, IV) və ya saat (E sütunu, məs. 09:00-10:20) tanınmadı: «${noT ?? 'boş'}» / «${text(sheet.cell(r, 5)) ?? 'boş'}».`, where);
      continue;
    }
    const start = `${tm[1].padStart(2, '0')}:${tm[2]}`;
    const end = `${tm[3].padStart(2, '0')}:${tm[4]}`;
    if (!SLOTS.has(`${lessonNo}|${start}|${end}`)) {
      ctx.error('bad-slot', `Dərs ${lessonNo} üçün ${start}–${end} rəsmi zəng cədvəlində yoxdur.`, where);
      continue;
    }

    for (let day = 1; day <= 5; day++) {
      const c = FIRST_DAY_COL + (day - 1) * 3;
      const cell = `${where}, gün ${day}`;
      const subjRaw = ctx.cellText(sheet, r, c, cell);
      const teachRaw = ctx.cellText(sheet, r, c + 1, cell);
      const roomRaw = ctx.cellText(sheet, r, c + 2, cell);
      if (subjRaw === null) {
        if (teachRaw || roomRaw) ctx.error('grid-orphan', `Fənn boşdur, amma müəllim/otaq yazılıb: «${teachRaw ?? ''}» / «${roomRaw ?? ''}».`, cell);
        continue;
      }
      if (teachRaw === null) { ctx.error('grid-no-teacher', `Müəllim boşdur: «${subjRaw}».`, cell); continue; }
      // Çoxlu boşluq iki müəllimi ayırır, buna görə müəllim xanası text() ilə yığışdırılmamış xam dəyərdən oxunur.
      const teachBody = String(sheet.cell(r, c + 1) ?? '');
      const subj = weekSegments(String(sheet.cell(r, c) ?? ''), ctx, cell);
      const teachSegs = weekSegments(teachBody, ctx, cell);
      if (!subj || !teachSegs) continue;
      let teach = new Map<LessonWeek, string>(teachSegs);
      if (teach.size === 1 && teach.has('all') && subj.length === 1 && subj[0][0] !== 'all') {
        ctx.note('grid-week-one-cell', `Yalnız fənn xanasında ${subj[0][0] === 'upper' ? 'ÜST' : 'ALT'} yazılıb; müəllim (${teach.get('all')}) həmin həftəyə aid sayıldı.`, cell);
        teach = new Map([[subj[0][0], teach.get('all') as string]]);
      }
      const subjWeeks = new Set(subj.map(([w]) => w));
      if (subjWeeks.size !== teach.size || [...subjWeeks].some((w) => !teach.has(w))) {
        ctx.error('grid-week-mismatch', `Fənn və müəllim xanalarında ÜST/ALT uyğun deyil: «${subjRaw}» / «${teachRaw}».`, cell);
        continue;
      }
      const room = cleanRoom(roomRaw, ctx);
      for (const [week, subjectRaw] of subj) {
        const subject = ctx.fix(text(subjectRaw), SUBJECT_FIXES);
        if (!subject) { ctx.error('empty-subject', `ÜST/ALT işarəsindən sonra fənn adı yoxdur: «${subjRaw}».`, cell); continue; }
        const names = splitTeachers(teach.get(week) as string, ctx, cell);
        if (!names || names.length === 0) { if (names) ctx.error('grid-no-teacher', `Müəllim boşdur: «${subjRaw}».`, cell); continue; }
        names.map((n) => ctx.fix(n, TEACHER_FIXES) as string).forEach((name, i, all) => {
          lessons.push({
            group, day, lesson: lessonNo, start, end, week, subgroup: all.length === 2 ? ((i + 1) as 1 | 2) : null,
            subject, kind: null, teacher: name, room, pending: isPending(subject),
          });
        });
      }
    }
  }
  if (trailing.length) {
    ctx.note('grid-trailing', `Son qrup sətirindən sonrakı mətn nəzərə alınmadı (sətir ${preview(trailing.map(String), 6)}).`, `«${sheet.name}» vərəqi`);
  }
  return lessons;
}

// ---------------------------------------------------------------------------
// Məzmun yoxlamaları
// ---------------------------------------------------------------------------
const slotKey = (l: Lesson) => `${l.group}|${l.day}|${l.lesson}|${l.week}|${l.subgroup ?? 0}`;
const weeksOverlap = (a: Lesson, b: Lesson) => a.week === b.week || a.week === 'all' || b.week === 'all';
const subgroupsOverlap = (a: Lesson, b: Lesson) => a.subgroup === b.subgroup || a.subgroup === null || b.subgroup === null;
const describe = (l: Lesson) => `${l.subject}${l.kind ? ` (${l.kind})` : ''}${l.teacher ? `, ${l.teacher}` : ''}${l.room ? `, otaq ${l.room}` : ''}`;
const variantText = (l: Lesson) => [l.week !== 'all' ? WEEK_LABELS[l.week] : null, l.subgroup ? `${l.subgroup}-ci yarımqrup` : null].filter(Boolean).join(' · ') || 'hər həftə, bütün qrup';

function checkLessons(lessons: Lesson[], ctx: Ctx, opts: ImportOptions) {
  // 1) Növbə: bir qrupun dərsləri yalnız bir növbənin saatlarında olmalıdır.
  const shifts = new Map<string, Map<number, Lesson[]>>();
  for (const l of lessons) {
    const shift = SLOTS.get(`${l.lesson}|${l.start}|${l.end}`) as number;
    const byShift = shifts.get(l.group) ?? new Map<number, Lesson[]>();
    byShift.set(shift, [...(byShift.get(shift) ?? []), l]);
    shifts.set(l.group, byShift);
  }
  for (const [group, byShift] of shifts) {
    if (byShift.size > 1) {
      const detail = [...byShift].map(([s, ls]) => `${s === 1 ? 'I' : 'II'} növbə: ${preview([...new Set(ls.map((l) => `gün ${l.day} dərs ${l.lesson}`))], 4)}`).join('; ');
      ctx.error('mixed-shift', `Qrup həm I, həm II növbənin dərs saatlarına malikdir (${detail}). Dərs № və saat uyğun olmalıdır.`, group);
    }
  }

  // 2) Qrupun ixtisası bazada olmalıdır (profiles/groups xarici açarı bunu tələb edir).
  const known = opts.knownSpecialties ?? [];
  if (known.length) {
    const knownFold = new Map(known.map((k) => [fold(k), k]));
    const seen = new Set<string>();
    for (const l of lessons) {
      if (seen.has(l.group)) continue;
      seen.add(l.group);
      const prefix = (GROUP_RE.exec(l.group) as RegExpExecArray)[1];
      if (!known.includes(prefix)) {
        const hint = knownFold.get(fold(prefix));
        ctx.error('unknown-specialty', `Qrup «${l.group}»: ixtisas kodu «${prefix}» bazada yoxdur.${hint ? ` Bəlkə «${hint}» nəzərdə tutulub (Azərbaycan hərfləri: Ə, İ, Ş…)?` : ` Mövcud ixtisaslar: ${known.join(', ')}. Yeni ixtisas əvvəlcə SQL ilə əlavə olunmalıdır.`}`, l.group);
      }
    }
  }

  // 3) Eyni yerdə təkrar dərs və üst-üstə düşən variantlar (eyni qrup).
  const byKey = new Map<string, Lesson[]>();
  for (const l of lessons) byKey.set(slotKey(l), [...(byKey.get(slotKey(l)) ?? []), l]);
  for (const items of byKey.values()) {
    if (items.length > 1) ctx.warn('duplicate-slot', `${lessonLabel(items[0])}: eyni yerdə ${items.length} dərs yazılıb (${variantText(items[0])}): ${items.map(describe).join(' | ')}`, items[0].group);
  }
  const bySlot = new Map<string, Lesson[]>();
  for (const l of lessons) bySlot.set(`${l.group}|${l.day}|${l.lesson}`, [...(bySlot.get(`${l.group}|${l.day}|${l.lesson}`) ?? []), l]);
  for (const items of bySlot.values()) {
    for (let i = 0; i < items.length; i++) {
      for (let j = i + 1; j < items.length; j++) {
        const a = items[i], b = items[j];
        if (slotKey(a) === slotKey(b) || !weeksOverlap(a, b) || !subgroupsOverlap(a, b)) continue;
        ctx.warn('overlap-variants', `${lessonLabel(a)}: üst-üstə düşən dərslər: [${variantText(a)}] ${describe(a)} ↔ [${variantText(b)}] ${describe(b)}`, a.group);
      }
    }
  }

  // 4) Müəllim / otaq toqquşması (fərqli qruplar, eyni vaxt). Eyni fənn+müəllim+növ birgə mühazirə sayılır.
  const slots = new Map<string, Lesson[]>();
  for (const l of lessons) slots.set(`${l.day}|${l.lesson}|${l.start}`, [...(slots.get(`${l.day}|${l.lesson}|${l.start}`) ?? []), l]);
  const clashes = new Set<string>();
  for (const items of slots.values()) {
    for (let i = 0; i < items.length; i++) {
      for (let j = i + 1; j < items.length; j++) {
        const a = items[i], b = items[j];
        if (a.group === b.group || !weeksOverlap(a, b)) continue;
        const same = a.subject === b.subject && a.teacher === b.teacher && a.kind === b.kind;
        if (same) continue;
        const [g1, g2] = [a.group, b.group].sort();
        if (a.teacher && a.teacher === b.teacher) clashes.add(`teacher|${a.teacher}|${a.day}|${a.lesson}|${g1}|${g2}`);
        if (a.room && a.room === b.room && a.room.toUpperCase() !== 'OZ') clashes.add(`room|${a.room}|${a.day}|${a.lesson}|${g1}|${g2}`);
      }
    }
  }
  for (const c of [...clashes].sort()) {
    const [kind, who, day, no, g1, g2] = c.split('|');
    ctx.warn(kind === 'teacher' ? 'teacher-clash' : 'room-clash',
      `${kind === 'teacher' ? 'Müəllim toqquşması' : 'Otaq toqquşması'}: ${kind === 'teacher' ? who : `otaq ${who}`}, gün ${day}, dərs ${no}: ${g1} və ${g2} eyni vaxtda.`, `${g1} · ${g2}`);
  }

  // 5) Boş müəllim / otaq / “XXX”
  const noTeacher = lessons.filter((l) => !l.teacher && !l.pending);
  if (noTeacher.length) ctx.warn('no-teacher', `${noTeacher.length} dərsdə müəllim göstərilməyib: ${preview(noTeacher.map(lessonLabel), 5)}.`);
  const noRoom = lessons.filter((l) => !l.room && !l.pending);
  if (noRoom.length) ctx.note('no-room', `${noRoom.length} dərsdə otaq göstərilməyib: ${preview(noRoom.map(lessonLabel), 5)}.`);
  const pending = lessons.filter((l) => l.pending);
  if (pending.length) ctx.note('pending', `${pending.length} dərs “XXX” (hələ təyin olunmayıb) kimi saxlandı; saytda “Fənn hələ təyin olunmayıb” göstəriləcək.`);

  // 6) Oxşar adlar: eyni şəxsin müxtəlif yazılışı ola bilər. Əvvəlki cədvəldə artıq olan cütlər təkrar bildirilmir.
  const prev = opts.previous;
  const prevTeachers = new Set((prev?.lessons ?? []).map((l) => l.teacher).filter(Boolean) as string[]);
  const prevSubjects = new Set((prev?.lessons ?? []).map((l) => l.subject));
  const similar = (names: string[], prevSet: Set<string>, kind: string, tight: boolean) => {
    const uniq = [...new Set(names)].sort();
    for (let i = 0; i < uniq.length; i++) {
      for (let j = i + 1; j < uniq.length; j++) {
        const a = uniq[i], b = uniq[j];
        if (prevSet.has(a) && prevSet.has(b)) continue;
        const fa = fold(a), fb = fold(b);
        const close = fa === fb || (Math.min(fa.length, fb.length) >= 8 && levenshtein(fa, fb, tight ? 2 : 3) <= (tight ? 2 : 3) && fa[0] === fb[0]);
        if (close) ctx.note('similar-name', `Oxşar ${kind}: «${a}» və «${b}» eyni ola bilər. Fərqli yazılış səhvdirsə, Excel-də eyni cür yazın.`);
      }
    }
  };
  similar(lessons.map((l) => l.teacher).filter((t): t is string => !!t), prevTeachers, 'müəllim adları', true);
  similar(lessons.map((l) => l.subject), prevSubjects, 'fənn adları', true);
}

// ---------------------------------------------------------------------------
// Cari cədvəllə müqayisə
// ---------------------------------------------------------------------------
const FIELD_LABELS: [keyof Lesson, string][] = [['subject', 'fənn'], ['kind', 'növ'], ['teacher', 'müəllim'], ['room', 'otaq'], ['start', 'başlama'], ['end', 'bitmə']];

export function diffTimetables(prev: TimetableData, next: TimetableData): TimetableDiff {
  const prevGroups = new Map(prev.groups.map((g) => [g.code, g]));
  const nextGroups = new Map(next.groups.map((g) => [g.code, g]));
  const index = (ls: Lesson[]) => {
    const m = new Map<string, Lesson[]>();
    for (const l of ls) m.set(slotKey(l), [...(m.get(slotKey(l)) ?? []), l]);
    return m;
  };
  const a = index(prev.lessons), b = index(next.lessons);
  const stats = new Map<string, { added: number; removed: number; changed: number }>();
  const bump = (g: string, k: 'added' | 'removed' | 'changed') => {
    const s = stats.get(g) ?? { added: 0, removed: 0, changed: 0 };
    s[k] += 1;
    stats.set(g, s);
  };
  const out: TimetableDiff = {
    addedGroups: [...nextGroups.keys()].filter((g) => !prevGroups.has(g)).sort(),
    removedGroups: [...prevGroups.keys()].filter((g) => !nextGroups.has(g)).sort(),
    shiftChanged: [...nextGroups.values()].filter((g) => prevGroups.has(g.code) && prevGroups.get(g.code)?.shift !== g.shift).map((g) => g.code).sort(),
    added: 0, removed: 0, changed: 0, unchanged: 0, byGroup: [], changes: [],
  };
  for (const key of new Set([...a.keys(), ...b.keys()])) {
    const pa = a.get(key) ?? [], nb = b.get(key) ?? [];
    for (let i = 0; i < Math.max(pa.length, nb.length); i++) {
      const before = pa[i], after = nb[i];
      if (!before && after) { out.added += 1; bump(after.group, 'added'); continue; }
      if (before && !after) { out.removed += 1; bump(before.group, 'removed'); continue; }
      const fields = FIELD_LABELS.filter(([k]) => before[k] !== after[k]).map(([, label]) => label);
      if (fields.length === 0) { out.unchanged += 1; continue; }
      out.changed += 1;
      bump(after.group, 'changed');
      out.changes.push({ group: after.group, day: after.day, lesson: after.lesson, week: after.week, subgroup: after.subgroup, before, after, fields });
    }
  }
  out.byGroup = [...stats].map(([group, s]) => ({ group, ...s })).sort((x, y) => x.group.localeCompare(y.group, 'az'));
  out.changes.sort((x, y) => x.group.localeCompare(y.group, 'az') || x.day - y.day || x.lesson - y.lesson);
  return out;
}

function compareIssues(prev: TimetableData, next: TimetableData, diff: TimetableDiff, ctx: Ctx) {
  if (diff.removedGroups.length) {
    ctx.warn('groups-removed', `Əvvəlki cədvəldə olan ${diff.removedGroups.length} qrup yenisində yoxdur: ${preview(diff.removedGroups, 8)}. Dərc edilsə, bu qruplar qeydiyyatda və profildə seçilə bilməyəcək (mövcud tələbə profilləri silinmir).`);
  }
  if (diff.shiftChanged.length) ctx.warn('shift-changed', `Növbəsi dəyişən qruplar: ${preview(diff.shiftChanged, 8)}.`);
  if (prev.lessons.length >= 20 && next.lessons.length < prev.lessons.length * 0.6) {
    ctx.warn('lessons-drop', `Dərs sayı kəskin azalıb: ${prev.lessons.length} → ${next.lessons.length}. Faylın tam olduğunu yoxlayın.`);
  }
  if (diff.addedGroups.length) ctx.note('groups-added', `Yeni qruplar: ${preview(diff.addedGroups, 8)}.`);
  if (prev.meta.academicYear !== next.meta.academicYear || prev.meta.semester !== next.meta.semester) {
    ctx.note('period-changed', `Tədris dövrü dəyişir: ${prev.meta.academicYear}, ${prev.meta.semester} → ${next.meta.academicYear}, ${next.meta.semester}.`);
  }
}

// ---------------------------------------------------------------------------
// Əsas giriş nöqtəsi
// ---------------------------------------------------------------------------
export function importTimetable(wb: Workbook, opts: ImportOptions): ImportResult {
  const ctx = new Ctx();
  const fail = (): ImportResult => ({ data: null, issues: sorted(ctx.issues), format: null, sheetName: null, diff: null });

  if (!/^\d{4}\/\d{4}$/.test(opts.academicYear.trim())) ctx.error('bad-year', `Tədris ili «${opts.academicYear}» düzgün deyil (məs. 2026/2027).`);
  if (!opts.semester.trim()) ctx.error('bad-semester', 'Semestr boşdur (məs. payız).');

  const tabular = wb.sheet(TABULAR_SHEET);
  const grid = wb.sheet(GRID_SHEET);
  if (!tabular && !grid) {
    ctx.error('no-sheet', `«${TABULAR_SHEET}» və ya «${GRID_SHEET}» vərəqi tapılmadı. Faylda olan vərəqlər: ${preview(wb.sheets.map((s) => `«${s.name}»`), 8)}. Cari cədvəli Excel kimi yükləyib onu redaktə edə bilərsiniz.`);
    return fail();
  }
  const format = tabular ? 'tabular' : 'grid';
  const sheet = (tabular ?? grid) as Sheet;
  if (tabular && grid) ctx.note('two-sheets', `Faylda həm «${TABULAR_SHEET}», həm «${GRID_SHEET}» vərəqi var; yalnız «${TABULAR_SHEET}» oxundu.`);

  const lessonsRaw = format === 'tabular' ? parseTabular(sheet, ctx) : parseGrid(sheet, ctx);
  ctx.flushFixes();
  if (!ctx.hasErrors && lessonsRaw.length === 0) ctx.error('no-lessons', `«${sheet.name}» vərəqində heç bir dərs tapılmadı.`);
  if (lessonsRaw.length) checkLessons(lessonsRaw, ctx, opts);
  if (ctx.hasErrors) return { data: null, issues: sorted(ctx.issues), format, sheetName: sheet.name, diff: null };

  // Qrup/ixtisas/növbə (Python ilə eyni sıralama)
  const shiftOf = new Map<string, number>();
  for (const l of lessonsRaw) shiftOf.set(l.group, SLOTS.get(`${l.lesson}|${l.start}|${l.end}`) as number);
  const prefixOf = (code: string) => (GROUP_RE.exec(code) as RegExpExecArray)[1];
  const present = new Set([...shiftOf.keys()].map(prefixOf));
  const preferred = opts.previous?.specialties.map((s) => s.code) ?? DEFAULT_SPECIALTY_ORDER;
  const order = [...preferred.filter((c) => present.has(c)), ...[...present].filter((c) => !preferred.includes(c)).sort()];
  const groups: Group[] = [...shiftOf].map(([code, shift]) => ({ code, specialty: prefixOf(code), shift }))
    .sort((a, b) => order.indexOf(a.specialty) - order.indexOf(b.specialty) || (a.code < b.code ? -1 : a.code > b.code ? 1 : 0));
  const lessons = [...lessonsRaw].sort((a, b) => (a.group < b.group ? -1 : a.group > b.group ? 1 : 0)
    || a.day - b.day || a.lesson - b.lesson || WEEK_ORDER[a.week] - WEEK_ORDER[b.week] || (a.subgroup ?? 0) - (b.subgroup ?? 0));
  const prevSpecialties = new Map((opts.previous?.specialties ?? []).map((s) => [s.code, s]));
  const data: TimetableData = {
    meta: { academicYear: opts.academicYear.trim(), semester: opts.semester.trim(), source: opts.source },
    specialties: order.map((code) => ({ ...prevSpecialties.get(code), code })),
    groups,
    lessons,
  };

  let diff: TimetableDiff | null = null;
  if (opts.previous) {
    diff = diffTimetables(opts.previous, data);
    compareIssues(opts.previous, data, diff, ctx);
  }
  return { data, issues: sorted(ctx.issues), format, sheetName: sheet.name, diff };
}

const LEVEL_ORDER: Record<IssueLevel, number> = { error: 0, warning: 1, note: 2 };
const sorted = (issues: Issue[]) => issues.map((issue, i) => ({ issue, i })).sort((a, b) => LEVEL_ORDER[a.issue.level] - LEVEL_ORDER[b.issue.level] || a.i - b.i).map((x) => x.issue);
